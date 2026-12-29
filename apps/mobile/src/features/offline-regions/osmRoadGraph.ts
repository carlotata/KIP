import type { BoundingBox, RoutingProfile } from '@kip/shared-types';
import type { GraphEdge, GraphNode, OfflineRoutingGraph } from '@kip/routing-core';
import { haversineMeters } from '../navigation/liveNavProgress';

interface OsmNodeElement {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
}

interface OsmWayElement {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: {
    highway?: string;
    name?: string;
    oneway?: string;
    foot?: string;
    bicycle?: string;
  };
}

export interface OverpassRoadResponse {
  elements?: Array<OsmNodeElement | OsmWayElement | { type: string }>;
}

export type RoutingGraphType = 'real_roads' | 'fallback_grid' | 'missing';

/** Real road graphs saved by the OSM road fetch. */
export const REAL_OSM_GRAPH_VERSION = 'osm-overpass-v1';

/**
 * Tells which kind of saved routing graph a pack has: real OpenStreetMap roads,
 * an old fallback grid from an earlier app version, or no graph.
 */
export function classifyRoutingGraph(graph: unknown): RoutingGraphType {
  if (!graph || typeof graph !== 'object') return 'missing';
  const g = graph as { format?: unknown; version?: unknown };
  if (g.format !== 'kip-graph-v1') return 'missing';
  if (g.version === REAL_OSM_GRAPH_VERSION) return 'real_roads';
  return 'fallback_grid';
}

/**
 * Tells if a pack can route on real roads. While the graph type is still
 * loading (undefined), trust the saved readiness flag.
 */
export function isPackRouteReady(
  navigationReady: boolean,
  graphType?: RoutingGraphType,
): boolean {
  if (graphType === undefined) return navigationReady;
  return navigationReady && graphType === 'real_roads';
}

/** Short user-facing label for the Packs screen. */
export function describeRoutingGraphType(type: RoutingGraphType): string {
  switch (type) {
    case 'real_roads':
      return 'Real roads';
    case 'fallback_grid':
      return 'Rough estimates (fallback grid)';
    case 'missing':
      return 'No road data';
  }
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** Upper storage guard. Whole roads are dropped when full, never cut in half. */
const MAX_GRAPH_NODES = 60_000;

/**
 * Builds the Overpass query for the road graph. It always includes local roads
 * and footpaths, also for large areas, so walking and city routes are usable.
 */
export function buildOverpassRoadQuery(bbox: BoundingBox): string {
  const highwayFilter =
    '^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian|footway|path|cycleway|steps|track)$';
  return `[out:json][timeout:45];way["highway"~"${highwayFilter}"](${bbox.minLat},${bbox.minLng},${bbox.maxLat},${bbox.maxLng});(._;>;);out body;`;
}

function profilesForHighway(highway: string): RoutingProfile[] {
  switch (highway) {
    case 'motorway':
    case 'motorway_link':
    case 'trunk':
    case 'trunk_link':
      return ['driving'];
    case 'footway':
    case 'pedestrian':
    case 'steps':
      return ['walking'];
    case 'cycleway':
      return ['walking', 'cycling'];
    case 'path':
    case 'track':
      return ['walking', 'cycling'];
    default:
      return ['walking', 'cycling', 'driving'];
  }
}

/**
 * Parses an Overpass JSON response of OSM ways & nodes into KIP's
 * OfflineRoutingGraph (`kip-graph-v1`) for 100% offline road-snapped A* routing.
 */
export function parseOsmRoadGraph(
  regionId: string,
  bbox: BoundingBox,
  payload: OverpassRoadResponse,
  maxNodes = MAX_GRAPH_NODES,
): OfflineRoutingGraph | null {
  const elements = payload.elements;
  if (!Array.isArray(elements) || elements.length === 0) return null;

  const nodeCoords = new Map<number, { lat: number; lon: number }>();
  const ways: OsmWayElement[] = [];

  for (const el of elements) {
    if (el.type === 'node') {
      const n = el as OsmNodeElement;
      if (typeof n.id === 'number' && typeof n.lat === 'number' && typeof n.lon === 'number') {
        nodeCoords.set(n.id, { lat: n.lat, lon: n.lon });
      }
    } else if (el.type === 'way') {
      const w = el as OsmWayElement;
      if (Array.isArray(w.nodes) && w.nodes.length >= 2 && w.tags?.highway) {
        ways.push(w);
      }
    }
  }

  if (ways.length === 0 || nodeCoords.size < 2) return null;

  const usedNodeIds = new Set<number>();
  const edges: GraphEdge[] = [];
  let edgeSeq = 0;

  for (const way of ways) {
    // Drop the whole road when the node budget is full. A half-saved road
    // breaks the graph into pieces and causes broken or missing routes.
    const newNodes = new Set<number>();
    for (const nid of way.nodes) {
      if (nodeCoords.has(nid) && !usedNodeIds.has(nid)) newNodes.add(nid);
    }
    if (usedNodeIds.size + newNodes.size > maxNodes) continue;

    const highway = way.tags?.highway ?? 'unclassified';
    const profiles = profilesForHighway(highway);
    const streetName = way.tags?.name?.trim() || null;
    const onewayTag = way.tags?.oneway;
    const isReverseOneWay = onewayTag === '-1';
    const isForwardOneWay = onewayTag === 'yes' || highway === 'motorway';
    const canWalk = profiles.includes('walking');

    for (let i = 0; i < way.nodes.length - 1; i++) {
      const fromId = way.nodes[i];
      const toId = way.nodes[i + 1];
      if (fromId === undefined || toId === undefined || fromId === toId) continue;

      const a = nodeCoords.get(fromId);
      const b = nodeCoords.get(toId);
      if (!a || !b) continue;

      usedNodeIds.add(fromId);
      usedNodeIds.add(toId);

      const dist = Math.max(
        1,
        Math.round(
          haversineMeters(
            { latitude: a.lat, longitude: a.lon },
            { latitude: b.lat, longitude: b.lon },
          ),
        ),
      );

      // Forward direction (fromId -> toId)
      if (!isReverseOneWay) {
        edges.push({
          id: `e_${edgeSeq++}`,
          from: `n_${fromId}`,
          to: `n_${toId}`,
          distanceMeters: dist,
          streetName,
          allowedProfiles: profiles,
        });
      } else if (canWalk) {
        edges.push({
          id: `e_${edgeSeq++}`,
          from: `n_${fromId}`,
          to: `n_${toId}`,
          distanceMeters: dist,
          streetName,
          allowedProfiles: ['walking'],
        });
      }

      // Reverse direction (toId -> fromId)
      if (!isForwardOneWay) {
        edges.push({
          id: `e_${edgeSeq++}`,
          from: `n_${toId}`,
          to: `n_${fromId}`,
          distanceMeters: dist,
          streetName,
          allowedProfiles: profiles,
        });
      } else if (canWalk && highway !== 'motorway') {
        edges.push({
          id: `e_${edgeSeq++}`,
          from: `n_${toId}`,
          to: `n_${fromId}`,
          distanceMeters: dist,
          streetName,
          allowedProfiles: ['walking'],
        });
      }
    }
  }

  if (edges.length < 4 || usedNodeIds.size < 3) return null;

  const nodes: GraphNode[] = [];
  for (const id of usedNodeIds) {
    const c = nodeCoords.get(id);
    if (!c) continue;
    nodes.push({
      id: `n_${id}`,
      latitude: Number(c.lat.toFixed(6)),
      longitude: Number(c.lon.toFixed(6)),
    });
  }

  return {
    format: 'kip-graph-v1',
    regionId,
    version: 'osm-overpass-v1',
    attribution: '© OpenStreetMap contributors',
    bbox,
    supportedProfiles: ['walking', 'cycling', 'driving'],
    nodes,
    edges,
  };
}

/**
 * Fetches a real OpenStreetMap road network for the given bounding box from
 * Overpass API. Returns null on timeout/error. Callers must not replace it
 * with a fake grid.
 */
export async function fetchOsmRoadGraphForBbox(
  regionId: string,
  bbox: BoundingBox,
  timeoutMs = 50_000,
): Promise<OfflineRoutingGraph | null> {
  const query = buildOverpassRoadQuery(bbox);

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as OverpassRoadResponse;
      const graph = parseOsmRoadGraph(regionId, bbox, json);
      if (graph) return graph;
    } catch {
      // Try next mirror or fall back cleanly
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
