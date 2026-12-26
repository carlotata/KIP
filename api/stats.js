const REDIS_KEY = 'kip:downloads:unique';

module.exports = async function handler(_req, res) {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  let uniqueDownloads = 0;

  if (restUrl && restToken) {
    try {
      const r = await fetch(`${restUrl.replace(/\/$/, '')}/pfcount/${REDIS_KEY}`, {
        headers: {
          Authorization: `Bearer ${restToken}`,
        },
        signal: AbortSignal.timeout(2500),
      });
      if (r.ok) {
        const data = await r.json();
        const count = Number(data && data.result);
        if (Number.isFinite(count) && count >= 0) {
          uniqueDownloads = count;
        }
      }
    } catch {
      // Return 0 gracefully if Redis is unreachable
    }
  }

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ uniqueDownloads });
};
