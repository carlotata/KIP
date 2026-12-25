import type { Coordinates } from '@kip/shared-types';

const EARTH_RADIUS_METERS = 6_371_008.8;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Great-circle distance in meters using the Haversine formula (WGS84 mean radius).
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const lat1 = a.latitude * DEG_TO_RAD;
  const lat2 = b.latitude * DEG_TO_RAD;
  const dLat = (b.latitude - a.latitude) * DEG_TO_RAD;
  const dLng = (b.longitude - a.longitude) * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Initial compass bearing from point a to point b in degrees [0, 360).
 */
export function initialBearingDegrees(a: Coordinates, b: Coordinates): number {
  const lat1 = a.latitude * DEG_TO_RAD;
  const lat2 = b.latitude * DEG_TO_RAD;
  const dLng = (b.longitude - a.longitude) * DEG_TO_RAD;

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const bearing = Math.atan2(y, x) * RAD_TO_DEG;
  return (bearing + 360) % 360;
}

/**
 * Signed turn angle in degrees (-180, 180] from incoming bearing to outgoing bearing.
 * Positive = right turn, negative = left turn.
 */
export function signedTurnAngleDegrees(fromBearing: number, toBearing: number): number {
  let diff = ((toBearing - fromBearing + 540) % 360) - 180;
  if (diff <= -180) diff += 360;
  return diff;
}

/**
 * Approximate shortest distance in meters from point `p` to line segment `v`–`w`
 * using equirectangular projection centered at `p` (highly accurate for local routing segments).
 */
export function pointToSegmentDistanceMeters(
  p: Coordinates,
  v: Coordinates,
  w: Coordinates,
): number {
  const cosLat = Math.cos(p.latitude * DEG_TO_RAD);
  const px = 0;
  const py = 0;
  const vx = (v.longitude - p.longitude) * DEG_TO_RAD * EARTH_RADIUS_METERS * cosLat;
  const vy = (v.latitude - p.latitude) * DEG_TO_RAD * EARTH_RADIUS_METERS;
  const wx = (w.longitude - p.longitude) * DEG_TO_RAD * EARTH_RADIUS_METERS * cosLat;
  const wy = (w.latitude - p.latitude) * DEG_TO_RAD * EARTH_RADIUS_METERS;

  const dx = wx - vx;
  const dy = wy - vy;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(px - vx, py - vy);
  }

  const t = Math.max(0, Math.min(1, ((px - vx) * dx + (py - vy) * dy) / lenSq));
  const projX = vx + t * dx;
  const projY = vy + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Minimum distance in meters from `point` to a polyline, plus the nearest segment index.
 */
export function distanceToPolylineMeters(
  point: Coordinates,
  polyline: Coordinates[],
): { distanceMeters: number; nearestSegmentIndex: number } {
  if (polyline.length === 0) {
    return { distanceMeters: Infinity, nearestSegmentIndex: -1 };
  }
  if (polyline.length === 1) {
    return {
      distanceMeters: haversineDistanceMeters(point, polyline[0]!),
      nearestSegmentIndex: 0,
    };
  }

  let bestDistance = Infinity;
  let bestIndex = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const d = pointToSegmentDistanceMeters(point, polyline[i]!, polyline[i + 1]!);
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = i;
    }
  }

  return { distanceMeters: bestDistance, nearestSegmentIndex: bestIndex };
}

/**
 * Encodes coordinates using Google Polyline Algorithm (precision 1e5) for compact local/sync storage.
 */
export function encodePolyline(points: Coordinates[]): string {
  let result = '';
  let prevLat = 0;
  let prevLng = 0;

  const encodeValue = (value: number): void => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    while (v >= 0x20) {
      result += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    result += String.fromCharCode(v + 63);
  };

  for (const pt of points) {
    const lat = Math.round(pt.latitude * 1e5);
    const lng = Math.round(pt.longitude * 1e5);
    encodeValue(lat - prevLat);
    encodeValue(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  return result;
}

export function decodePolyline(encoded: string): Coordinates[] {
  const points: Coordinates[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }

  return points;
}
