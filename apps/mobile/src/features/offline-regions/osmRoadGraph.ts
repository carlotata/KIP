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

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const MAX_GRAPH_NODES = 12_000;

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

      if (usedNodeIds.size >= MAX_GRAPH_NODES && (!usedNodeIds.has(fromId) || !usedNodeIds.has(toId))) {
        continue;
      }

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
 * Overpass API (zero server cost). Returns null on timeout/error so callers
 * can fall back to the deterministic local grid without blocking pack download.
 */
export async function fetchOsmRoadGraphForBbox(
  regionId: string,
  bbox: BoundingBox,
  timeoutMs = 15_000,
): Promise<OfflineRoutingGraph | null> {
  const latSpanKm = (bbox.maxLat - bbox.minLat) * 111;
  // For large areas (> 25km span), fetch arterial/connector roads so payload stays fast & compact
  const highwayFilter =
    latSpanKm > 25
      ? '^(motorway|trunk|primary|secondary|tertiary|unclassified)$'
      : '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|footway|path|cycleway|pedestrian)$';

  const query = `[out:json][timeout:12];way["highway"~"${highwayFilter}"](${bbox.minLat},${bbox.minLng},${bbox.maxLat},${bbox.maxLng});(._;>;);out body;`;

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
