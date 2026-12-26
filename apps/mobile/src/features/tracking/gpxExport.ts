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
  const timeIso = new Date(activity.startedAt).toISOString();
  const points: Array<{ lat: number; lng: number }> = [];

  if (activity.startLat != null && activity.startLng != null) {
    points.push({ lat: activity.startLat, lng: activity.startLng });
  }
  if (activity.endLat != null && activity.endLng != null) {
    points.push({ lat: activity.endLat, lng: activity.endLng });
  }

  const trkpts = points
    .map(
      (pt) =>
        `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}"><time>${timeIso}</time></trkpt>`,
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="KIP Pathfinder" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${name}</name><time>${timeIso}</time></metadata>`,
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
