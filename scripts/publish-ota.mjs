import { createHash, randomUUID } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MOBILE_DIR = path.join(ROOT, 'apps', 'mobile');
const OTA_DIR = path.join(ROOT, 'apps', 'web', 'ota');
const BUNDLE_DIR = path.join(OTA_DIR, 'bundle');
const BASE_URL = (process.env.KIP_OTA_BASE_URL || 'https://kip-pathfinder.vercel.app').replace(/\/$/, '');

const pkg = JSON.parse(fs.readFileSync(path.join(MOBILE_DIR, 'package.json'), 'utf8'));
const runtimeVersion = pkg.version || '0.2.3';

fs.rmSync(BUNDLE_DIR, { recursive: true, force: true });
fs.mkdirSync(BUNDLE_DIR, { recursive: true });

console.log(`[KIP OTA] Exporting Android JS bundle for runtimeVersion ${runtimeVersion}...`);
execSync(`npx expo export --platform android --output-dir "${BUNDLE_DIR}"`, {
  cwd: MOBILE_DIR,
  stdio: 'inherit',
});

const metadataPath = path.join(BUNDLE_DIR, 'metadata.json');
const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
const androidMeta = metadata.fileMetadata?.android;
if (!androidMeta?.bundle) {
  throw new Error('Expo export did not produce an Android bundle in metadata.json');
}

function sha256Base64Url(filePath) {
  return createHash('sha256')
    .update(fs.readFileSync(filePath))
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

const bundleAbsPath = path.join(BUNDLE_DIR, androidMeta.bundle);
const bundleRelUrl = `${BASE_URL}/ota/bundle/${androidMeta.bundle.replace(/\\/g, '/')}`;

const assets = (androidMeta.assets || []).map((asset) => {
  const abs = path.join(BUNDLE_DIR, asset.path);
  return {
    hash: sha256Base64Url(abs),
    key: path.basename(asset.path),
    fileExtension: `.${asset.ext}`,
    contentType: asset.ext === 'png' ? 'image/png' : 'application/octet-stream',
    url: `${BASE_URL}/ota/bundle/${asset.path.replace(/\\/g, '/')}`,
  };
});

const manifest = {
  id: randomUUID(),
  createdAt: new Date().toISOString(),
  runtimeVersion,
  launchAsset: {
    hash: sha256Base64Url(bundleAbsPath),
    key: path.basename(androidMeta.bundle),
    contentType: 'application/javascript',
    url: bundleRelUrl,
  },
  assets,
  metadata: {},
  extra: {
    expoClient: {
      name: 'KIP',
      slug: 'kip-pathfinder',
      version: runtimeVersion,
    },
  },
};

fs.writeFileSync(path.join(OTA_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`[KIP OTA] Wrote apps/web/ota/manifest.json (${assets.length} assets). Push to deploy on Vercel!`);
