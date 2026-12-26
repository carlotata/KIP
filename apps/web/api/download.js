import crypto from 'node:crypto';

const APK_REDIRECT_URL =
  'https://github.com/carlotata/KIP/releases/latest/download/KIP-Pathfinder.apk';
const REDIS_KEY = 'kip:downloads:unique';

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.length > 0) {
    return realIp.trim();
  }
  return 'unknown';
}

export default async function handler(req, res) {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const salt = process.env.DOWNLOAD_HASH_SALT || 'kip-pathfinder-v1';

  if (restUrl && restToken) {
    try {
      const ip = getClientIp(req);
      const ua = String(req.headers['user-agent'] || 'unknown').slice(0, 160);
      // One-way SHA-256 hash — raw IP and User-Agent are never stored
      const fingerprint = crypto
        .createHash('sha256')
        .update(`${ip}|${ua}|${salt}`)
        .digest('hex');

      await fetch(`${restUrl.replace(/\/$/, '')}/pfadd/${REDIS_KEY}/${fingerprint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${restToken}`,
        },
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Never block the APK download if analytics is temporarily unavailable
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, APK_REDIRECT_URL);
}
