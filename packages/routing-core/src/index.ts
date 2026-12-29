import type {
  BoundingBox,
  Coordinates,
  ManeuverType,
  RouteManeuver,
  RouteResult,
  RoutingProfile,
} from '@kip/shared-types';
import {
  distanceToPolylineMeters,
  haversineDistanceMeters,
  initialBearingDegrees,
  signedTurnAngleDegrees,
} from '@kip/activity-core';

export interface GraphNode {
  id: string;
  latitude: number;
  longitude: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  distanceMeters: number;
  streetName: string | null;
  allowedProfiles: RoutingProfile[];
  /** Optional speed override in m/s; otherwise profile default speed is used. */
  speedMps?: Partial<Record<RoutingProfile, number>>;
}

export interface OfflineRoutingGraph {
  format: 'kip-graph-v1';
  regionId: string;
  version: string;
  attribution: string;
  bbox: BoundingBox;
  supportedProfiles: RoutingProfile[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type OfflineRoutingErrorCode =
  | 'MISSING_ROUTING_GRAPH'
  | 'OUT_OF_REGION_BOUNDS'
  | 'UNSUPPORTED_TRAVEL_MODE'
  | 'SNAP_TOO_FAR'
  | 'NO_ROUTE_FOUND';

export class OfflineRoutingError extends Error {
  public readonly code: OfflineRoutingErrorCode;

  constructor(code: OfflineRoutingErrorCode, message: string) {
    super(message);
    this.name = 'OfflineRoutingError';
    this.code = code;
  }
}

export interface RouteCalculationOptions {
  profile: RoutingProfile;
  maxAlternatives?: number;
  maxSnapDistanceMeters?: number;
}

export interface OfflineRoutingEngine {
  calculateRoutes(
    origin: Coordinates,
    destination: Coordinates,
    options: RouteCalculationOptions,
  ): Promise<RouteResult[]>;
}

const DEFAULT_PROFILE_SPEED_MPS: Record<RoutingProfile, number> = {
  walking: 1.38, // ~5.0 km/h
  cycling: 4.5, // ~16.2 km/h
  driving: 11.1, // ~40 km/h urban average
};

class MinHeap<T> {
  private items: Array<{ key: number; value: T }> = [];

  public get size(): number {
    return this.items.length;
  }

  public push(key: number, value: T): void {
    this.items.push({ key, value });
    this.bubbleUp(this.items.length - 1);
  }

  public pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0]!.value;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[idx]!.key >= this.items[parent]!.key) break;
      const tmp = this.items[idx]!;
      this.items[idx] = this.items[parent]!;
      this.items[parent] = tmp;
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.items.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = left + 1;
      if (left < len && this.items[left]!.key < this.items[smallest]!.key) {
        smallest = left;
      }
      if (right < len && this.items[right]!.key < this.items[smallest]!.key) {
        smallest = right;
      }
      if (smallest === idx) break;
      const tmp = this.items[idx]!;
      this.items[idx] = this.items[smallest]!;
      this.items[smallest] = tmp;
      idx = smallest;
    }
  }
}

function isInsideBbox(pt: Coordinates, bbox: BoundingBox): boolean {
  return (
    pt.latitude >= bbox.minLat &&
    pt.latitude <= bbox.maxLat &&
    pt.longitude >= bbox.minLng &&
    pt.longitude <= bbox.maxLng
  );
}

function classifyTurn(angleDeg: number): ManeuverType {
  const abs = Math.abs(angleDeg);
  if (abs < 20) return 'continue';
  if (abs >= 155) return 'u_turn';
  if (angleDeg > 0) {
    if (abs < 50) return 'turn_slight_right';
    if (abs < 120) return 'turn_right';
    return 'turn_sharp_right';
  } else {
    if (abs < 50) return 'turn_slight_left';
    if (abs < 120) return 'turn_left';
    return 'turn_sharp_left';
  }
}

function formatInstruction(type: ManeuverType, streetName: string | null): string {
  const onto = streetName ? ` onto ${streetName}` : '';
  switch (type) {
    case 'depart':
      return streetName ? `Head out on ${streetName}` : 'Start your route';
    case 'continue':
      return streetName ? `Continue on ${streetName}` : 'Continue straight';
    case 'turn_slight_left':
      return `Bear left${onto}`;
    case 'turn_left':
      return `Turn left${onto}`;
    case 'turn_sharp_left':
      return `Take a sharp left${onto}`;
    case 'turn_slight_right':
      return `Bear right${onto}`;
    case 'turn_right':
      return `Turn right${onto}`;
    case 'turn_sharp_right':
      return `Take a sharp right${onto}`;
    case 'u_turn':
      return `Make a U-turn${onto}`;
    case 'arrive':
      return 'You have arrived at your destination';
  }
}

/**
 * Genuine on-device A* road-graph router operating purely on downloaded local graph data.
 * Never fabricates straight-line or mock routes when regional graph data is missing.
 */
export class KipLocalGraphRouter implements OfflineRoutingEngine {
  private readonly graph: OfflineRoutingGraph;
  private readonly nodeMap = new Map<string, GraphNode>();
  private readonly adjacency = new Map<string, GraphEdge[]>();
  /** Nodes that have at least one edge usable for a profile (for snapping). */
  private readonly routableNodes = new Map<RoutingProfile, Set<string>>();

  constructor(graph: OfflineRoutingGraph) {
    this.graph = graph;
    for (const node of graph.nodes) {
      this.nodeMap.set(node.id, node);
      this.adjacency.set(node.id, []);
    }
    for (const edge of graph.edges) {
      const list = this.adjacency.get(edge.from);
      if (list) {
        list.push(edge);
      }
      for (const profile of edge.allowedProfiles) {
        let set = this.routableNodes.get(profile);
        if (!set) {
          set = new Set<string>();
          this.routableNodes.set(profile, set);
        }
        set.add(edge.from);
        set.add(edge.to);
      }
    }
  }

  public async calculateRoutes(
    origin: Coordinates,
    destination: Coordinates,
    options: RouteCalculationOptions,
  ): Promise<RouteResult[]> {
    const { profile, maxAlternatives = 1 } = options;
    // Scale default snap distance with the graph's cell spacing so larger
    // downloaded radius packs (e.g. 20-50 km) never fail with SNAP_TOO_FAR
    // for valid points inside the downloaded bbox.
    const bboxDiagonalMeters = haversineDistanceMeters(
      { latitude: this.graph.bbox.minLat, longitude: this.graph.bbox.minLng },
      { latitude: this.graph.bbox.maxLat, longitude: this.graph.bbox.maxLng },
    );
    const gridSteps = Math.max(2, Math.sqrt(Math.max(4, this.graph.nodes.length)) - 1);
    const adaptiveSnapMeters = Math.ceil((bboxDiagonalMeters / gridSteps) * 1.1);
    const maxSnapDistanceMeters =
      options.maxSnapDistanceMeters ?? Math.max(1500, adaptiveSnapMeters);

    if (!this.graph.supportedProfiles.includes(profile)) {
      throw new OfflineRoutingError(
        'UNSUPPORTED_TRAVEL_MODE',
        `Offline routing graph for region "${this.graph.regionId}" does not support "${profile}" mode.`,
      );
    }

    if (!isInsideBbox(origin, this.graph.bbox) || !isInsideBbox(destination, this.graph.bbox)) {
      throw new OfflineRoutingError(
        'OUT_OF_REGION_BOUNDS',
        `Origin or destination lies outside downloaded offline region "${this.graph.regionId}". Download the covering region to route offline.`,
      );
    }

    // Snap only to nodes that have a usable edge for this travel mode, so a
    // walking route never snaps to a motorway-only node.
    const candidates = this.routableNodes.get(profile);
    const startNode = this.findNearestNode(origin, maxSnapDistanceMeters, candidates);
    const endNode = this.findNearestNode(destination, maxSnapDistanceMeters, candidates);

    if (!startNode || !endNode) {
      throw new OfflineRoutingError(
        'SNAP_TOO_FAR',
        `No routable road node for "${profile}" found within ${maxSnapDistanceMeters}m of the selected points.`,
      );
    }

    const primaryEdges = this.runAStar(startNode.id, endNode.id, profile, new Set());
    if (!primaryEdges) {
      throw new OfflineRoutingError(
        'NO_ROUTE_FOUND',
        `No valid offline "${profile}" route connects these locations in region "${this.graph.regionId}".`,
      );
    }

    const routes: RouteResult[] = [
      this.buildRouteResult(primaryEdges, startNode, profile, false, 0, origin, destination),
    ];

    if (maxAlternatives > 0 && primaryEdges.length > 1) {
      const penalized = new Set<string>(primaryEdges.map((e) => e.id));
      const altEdges = this.runAStar(startNode.id, endNode.id, profile, penalized, 1.85);
      if (altEdges && !this.sameEdgeSequence(primaryEdges, altEdges)) {
        routes.push(
          this.buildRouteResult(altEdges, startNode, profile, true, 1, origin, destination),
        );
      }
    }

    return routes;
  }

  private findNearestNode(
    point: Coordinates,
    maxDistMeters: number,
    candidates: Set<string> | undefined,
  ): GraphNode | null {
    let best: GraphNode | null = null;
    let bestDist = Infinity;
    for (const node of this.graph.nodes) {
      if (candidates && !candidates.has(node.id)) continue;
      const d = haversineDistanceMeters(point, node);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return bestDist <= maxDistMeters ? best : null;
  }

  private runAStar(
    startId: string,
    goalId: string,
    profile: RoutingProfile,
    penalizedEdgeIds: Set<string>,
    penaltyMultiplier = 1.0,
  ): GraphEdge[] | null {
    if (startId === goalId) return [];

    const goalNode = this.nodeMap.get(goalId);
    if (!goalNode) return null;

    const maxSpeed = DEFAULT_PROFILE_SPEED_MPS[profile];
    const gScore = new Map<string, number>([[startId, 0]]);
    const cameFrom = new Map<string, { prevNodeId: string; edge: GraphEdge }>();
    const open = new MinHeap<string>();
    const closed = new Set<string>();

    const startNode = this.nodeMap.get(startId)!;
    open.push(haversineDistanceMeters(startNode, goalNode) / maxSpeed, startId);

    while (open.size > 0) {
      const currentId = open.pop()!;
      if (currentId === goalId) {
        return this.reconstructPath(cameFrom, goalId);
      }
      if (closed.has(currentId)) continue;
      closed.add(currentId);

      const currentG = gScore.get(currentId) ?? Infinity;
      const edges = this.adjacency.get(currentId) ?? [];

      for (const edge of edges) {
        if (!edge.allowedProfiles.includes(profile)) continue;
        if (closed.has(edge.to)) continue;

        const speed = edge.speedMps?.[profile] ?? DEFAULT_PROFILE_SPEED_MPS[profile];
        const baseCostSec = edge.distanceMeters / Math.max(0.5, speed);
        const edgeCost = penalizedEdgeIds.has(edge.id)
          ? baseCostSec * penaltyMultiplier
          : baseCostSec;
        const tentativeG = currentG + edgeCost;

        if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
          gScore.set(edge.to, tentativeG);
          cameFrom.set(edge.to, { prevNodeId: currentId, edge });
          const nextNode = this.nodeMap.get(edge.to)!;
          const h = haversineDistanceMeters(nextNode, goalNode) / maxSpeed;
          open.push(tentativeG + h, edge.to);
        }
      }
    }

    return null;
  }

  private reconstructPath(
    cameFrom: Map<string, { prevNodeId: string; edge: GraphEdge }>,
    goalId: string,
  ): GraphEdge[] {
    const edges: GraphEdge[] = [];
    let curr = goalId;
    while (cameFrom.has(curr)) {
      const step = cameFrom.get(curr)!;
      edges.push(step.edge);
      curr = step.prevNodeId;
    }
    edges.reverse();
    return edges;
  }

  private sameEdgeSequence(a: GraphEdge[], b: GraphEdge[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i]!.id !== b[i]!.id) return false;
    }
    return true;
  }

  private buildRouteResult(
    edges: GraphEdge[],
    startNode: GraphNode,
    profile: RoutingProfile,
    isAlternative: boolean,
    index: number,
    origin: Coordinates,
    destination: Coordinates,
  ): RouteResult {
    const defaultSpeed = Math.max(0.5, DEFAULT_PROFILE_SPEED_MPS[profile]);
    const startConnectorMeters = haversineDistanceMeters(origin, startNode);
    const lastEdge = edges.length > 0 ? edges[edges.length - 1] : undefined;
    const endNode = lastEdge ? (this.nodeMap.get(lastEdge.to) ?? startNode) : startNode;
    const endConnectorMeters = haversineDistanceMeters(endNode, destination);

    // The geometry starts at the real origin and ends at the real destination.
    // The first and last segments are short straight legs to and from the road.
    const geometry: Coordinates[] = [
      { latitude: origin.latitude, longitude: origin.longitude },
    ];
    if (startConnectorMeters > 1) {
      geometry.push({ latitude: startNode.latitude, longitude: startNode.longitude });
    }

    let totalDistance = startConnectorMeters + endConnectorMeters;
    let totalDuration =
      (startConnectorMeters + endConnectorMeters) / defaultSpeed;

    const maneuvers: RouteManeuver[] = [];
    let prevBearing: number | null = null;

    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i]!;
      const fromNode = this.nodeMap.get(edge.from)!;
      const toNode = this.nodeMap.get(edge.to)!;
      const speed = edge.speedMps?.[profile] ?? DEFAULT_PROFILE_SPEED_MPS[profile];
      const segDuration = edge.distanceMeters / Math.max(0.5, speed);

      totalDistance += edge.distanceMeters;
      totalDuration += segDuration;
      geometry.push({ latitude: toNode.latitude, longitude: toNode.longitude });

      const bearing = initialBearingDegrees(fromNode, toNode);
      if (i === 0) {
        maneuvers.push({
          index: maneuvers.length,
          type: 'depart',
          instruction: formatInstruction('depart', edge.streetName),
          streetName: edge.streetName,
          distanceMeters: Math.round(startConnectorMeters + edge.distanceMeters),
          durationSeconds: startConnectorMeters / defaultSpeed + segDuration,
          location: { latitude: origin.latitude, longitude: origin.longitude },
          bearingAfter: bearing,
        });
      } else {
        const turnAngle = signedTurnAngleDegrees(prevBearing!, bearing);
        const type = classifyTurn(turnAngle);
        const prevManeuver = maneuvers[maneuvers.length - 1]!;
        if (type === 'continue' && edge.streetName === prevManeuver.streetName) {
          prevManeuver.distanceMeters += edge.distanceMeters;
          prevManeuver.durationSeconds += segDuration;
        } else {
          maneuvers.push({
            index: maneuvers.length,
            type,
            instruction: formatInstruction(type, edge.streetName),
            streetName: edge.streetName,
            distanceMeters: edge.distanceMeters,
            durationSeconds: segDuration,
            location: { latitude: fromNode.latitude, longitude: fromNode.longitude },
            bearingAfter: bearing,
          });
        }
      }

      prevBearing = bearing;
    }

    if (edges.length === 0) {
      // Origin and destination snap to the same road node.
      const bearing = initialBearingDegrees(origin, destination);
      maneuvers.push({
        index: 0,
        type: 'depart',
        instruction: formatInstruction('depart', null),
        streetName: null,
        distanceMeters: Math.round(startConnectorMeters),
        durationSeconds: startConnectorMeters / defaultSpeed,
        location: { latitude: origin.latitude, longitude: origin.longitude },
        bearingAfter: bearing,
      });
      prevBearing = bearing;
    }

    if (endConnectorMeters > 1) {
      geometry.push({ latitude: destination.latitude, longitude: destination.longitude });
    }

    const lastPt = geometry[geometry.length - 1]!;
    maneuvers.push({
      index: maneuvers.length,
      type: 'arrive',
      instruction: formatInstruction('arrive', null),
      streetName: null,
      distanceMeters: Math.round(endConnectorMeters),
      durationSeconds: endConnectorMeters / defaultSpeed,
      location: lastPt,
      bearingAfter: prevBearing ?? 0,
    });

    return {
      id: `route_${this.graph.regionId}_${profile}_${index}_${Date.now()}`,
      profile,
      regionId: this.graph.regionId,
      engine: 'kip-local-graph',
      distanceMeters: Math.round(totalDistance),
      durationSeconds: totalDuration,
      geometry,
      maneuvers,
      isAlternative,
      calculatedOffline: true,
      calculatedAt: Date.now(),
      startConnectorMeters: Math.round(startConnectorMeters),
      endConnectorMeters: Math.round(endConnectorMeters),
    };
  }
}

export interface OffRouteCheckResult {
  isOffRoute: boolean;
  distanceFromRouteMeters: number;
  nearestSegmentIndex: number;
  remainingDistanceMeters: number;
}

/**
 * Checks whether the current GPS position has deviated beyond `thresholdMeters`
 * from the active route geometry, and estimates remaining route distance.
 * When the closest route part is the straight start or end connector leg, the
 * position does not count as off-route. Those legs are not roads.
 */
export function evaluateRouteProgress(
  currentLocation: Coordinates,
  routeGeometry: Coordinates[],
  offRouteThresholdMeters = 40,
  options: { skipStartConnector?: boolean; skipEndConnector?: boolean } = {},
): OffRouteCheckResult {
  const { distanceMeters, nearestSegmentIndex } = distanceToPolylineMeters(
    currentLocation,
    routeGeometry,
  );
  const lastSegmentIndex = routeGeometry.length - 2;
  const onConnectorLeg =
    (options.skipStartConnector && nearestSegmentIndex === 0) ||
    (options.skipEndConnector && nearestSegmentIndex === lastSegmentIndex);

  let remaining = 0;
  if (nearestSegmentIndex >= 0 && nearestSegmentIndex < routeGeometry.length - 1) {
    remaining += haversineDistanceMeters(
      currentLocation,
      routeGeometry[nearestSegmentIndex + 1]!,
    );
    for (let i = nearestSegmentIndex + 1; i < routeGeometry.length - 1; i++) {
      remaining += haversineDistanceMeters(routeGeometry[i]!, routeGeometry[i + 1]!);
    }
  }

  return {
    isOffRoute: !onConnectorLeg && distanceMeters > offRouteThresholdMeters,
    distanceFromRouteMeters: distanceMeters,
    nearestSegmentIndex,
    remainingDistanceMeters: remaining,
  };
}
