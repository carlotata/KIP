import type { ActivityRecord } from '@kip/shared-types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a standards-compliant GPX 1.1 XML string from a recorded KIP activity
 * for export to Strava, Garmin, Komoot, or offline backup.
 */
export function buildActivityGpx(activity: ActivityRecord): string {
  const name = escapeXml(activity.title || `KIP ${activity.type}`);
  const startIso = new Date(activity.startedAt).toISOString();
  const endIso = new Date(activity.endedAt ?? activity.startedAt).toISOString();
  const points: Array<{ lat: number; lng: number; time: string }> = [];

  if (activity.routePolyline) {
    try {
      const parsed = JSON.parse(activity.routePolyline) as Array<{
        latitude?: number;
        longitude?: number;
        lat?: number;
        lng?: number;
      }>;
      if (Array.isArray(parsed)) {
        for (const p of parsed) {
          const lat = p.latitude ?? p.lat;
          const lng = p.longitude ?? p.lng;
          if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
            points.push({ lat, lng, time: startIso });
          }
        }
      }
    } catch {
      // Fall back to start/end coordinates below
    }
  }

  if (points.length === 0) {
    if (activity.startLat != null && activity.startLng != null) {
      points.push({ lat: activity.startLat, lng: activity.startLng, time: startIso });
    }
    if (activity.endLat != null && activity.endLng != null) {
      points.push({ lat: activity.endLat, lng: activity.endLng, time: endIso });
    }
  }

  const trkpts = points
    .map(
      (pt) =>
        `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}"><time>${pt.time}</time></trkpt>`,
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="KIP Pathfinder" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${name}</name><time>${startIso}</time></metadata>`,
    '  <trk>',
    `    <name>${name}</name>`,
    `    <type>${escapeXml(activity.type)}</type>`,
    '    <trkseg>',
    trkpts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
  ].join('\n');
}
