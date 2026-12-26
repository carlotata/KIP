/**
 * 100% offline sunrise/sunset calculator using standard NOAA solar equations.
 * Requires only GPS latitude/longitude and local device clock — zero network calls.
 */

export interface DaylightInfo {
  sunriseDate: Date;
  sunsetDate: Date;
  isDaylight: boolean;
  label: string;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function computeSolarEventUtcMinutes(
  lat: number,
  lng: number,
  dayOfYear: number,
  isSunrise: boolean,
): number | null {
  const zenith = 90.833;
  const lngHour = lng / 15;
  const t = dayOfYear + ((isSunrise ? 6 : 18) - lngHour) / 24;

  const M = 0.9856 * t - 3.289;
  let L =
    M +
    1.916 * Math.sin(M * DEG2RAD) +
    0.02 * Math.sin(2 * M * DEG2RAD) +
    282.634;
  L = ((L % 360) + 360) % 360;

  let RA = RAD2DEG * Math.atan(0.91764 * Math.tan(L * DEG2RAD));
  RA = ((RA % 360) + 360) % 360;

  const lQuad = Math.floor(L / 90) * 90;
  const raQuad = Math.floor(RA / 90) * 90;
  RA = (RA + (lQuad - raQuad)) / 15;

  const sinDec = 0.39782 * Math.sin(L * DEG2RAD);
  const cosDec = Math.cos(Math.asin(sinDec));

  const cosH =
    (Math.cos(zenith * DEG2RAD) - sinDec * Math.sin(lat * DEG2RAD)) /
    (cosDec * Math.cos(lat * DEG2RAD));

  if (cosH > 1 || cosH < -1) return null; // Polar night / midnight sun

  let H = isSunrise
    ? 360 - RAD2DEG * Math.acos(cosH)
    : RAD2DEG * Math.acos(cosH);
  H = H / 15;

  const T = H + RA - 0.06571 * t - 6.622;
  let UT = T - lngHour;
  UT = ((UT % 24) + 24) % 24;
  return UT * 60;
}

export function getOfflineDaylightInfo(
  lat: number,
  lng: number,
  now: Date = new Date(),
): DaylightInfo | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor(
    (now.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000),
  );

  const sunriseMin = computeSolarEventUtcMinutes(lat, lng, dayOfYear, true);
  const sunsetMin = computeSolarEventUtcMinutes(lat, lng, dayOfYear, false);
  if (sunriseMin === null || sunsetMin === null) return null;

  const midnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const sunriseDate = new Date(midnightUtc + sunriseMin * 60_000);
  const sunsetDate = new Date(midnightUtc + sunsetMin * 60_000);

  // Normalize sunset if UTC rollover placed it before sunrise
  if (sunsetDate.getTime() < sunriseDate.getTime()) {
    sunsetDate.setTime(sunsetDate.getTime() + 24 * 60 * 60 * 1000);
  }

  const nowMs = now.getTime();
  const isDaylight =
    nowMs >= sunriseDate.getTime() && nowMs < sunsetDate.getTime();

  const fmtTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (isDaylight) {
    const minsLeft = Math.max(1, Math.round((sunsetDate.getTime() - nowMs) / 60_000));
    const hrs = Math.floor(minsLeft / 60);
    const rem = minsLeft % 60;
    const countdown = hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
    return {
      sunriseDate,
      sunsetDate,
      isDaylight: true,
      label: `Sunset in ${countdown}`,
    };
  }

  return {
    sunriseDate,
    sunsetDate,
    isDaylight: false,
    label: `Sunrise ${fmtTime(sunriseDate)}`,
  };
}
