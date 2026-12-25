const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch workspace packages & root node_modules without shifting Metro's projectRoot
config.projectRoot = projectRoot;
config.server = {
  ...config.server,
  unstable_serverRoot: projectRoot,
};
config.watchFolders = [
  path.resolve(monorepoRoot, 'packages'),
  path.resolve(monorepoRoot, 'node_modules'),
];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];
config.resolver.extraNodeModules = {
  '@kip/shared-types': path.resolve(monorepoRoot, 'packages/shared-types'),
  '@kip/validation': path.resolve(monorepoRoot, 'packages/validation'),
  '@kip/activity-core': path.resolve(monorepoRoot, 'packages/activity-core'),
  '@kip/routing-core': path.resolve(monorepoRoot, 'packages/routing-core'),
};
config.resolver.unstable_enableSymlinks = true;
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
