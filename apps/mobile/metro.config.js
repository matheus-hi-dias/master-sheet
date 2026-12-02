const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

const nativeWindConfig = withNativeWind(config, { input: './global.css' });
const originalEnhanceMiddleware = nativeWindConfig.server?.enhanceMiddleware;

nativeWindConfig.server = {
  ...nativeWindConfig.server,
  enhanceMiddleware: (middleware, metroServer) => {
    const bundler = metroServer?.getBundler?.()?.getBundler?.();
    if (bundler?.getDependencyGraph) {
      bundler.getDependencyGraph().then((graph) => {
        const haste = graph?._haste;
        if (!haste || haste.__metro83ChangeShim) return;
        const originalEmit = haste.emit.bind(haste);
        haste.__metro83ChangeShim = true;
        haste.emit = (event, payload, ...rest) => {
          // Translate legacy css-interop change payloads into Metro 0.83 FileMap events.
          if (
            event === 'change' &&
            payload &&
            !payload.changes &&
            Array.isArray(payload.eventsQueue)
          ) {
            const modifiedFiles = new Map();
            for (const item of payload.eventsQueue) {
              if (!item?.filePath) continue;
              const canonicalPath = path.relative(workspaceRoot, item.filePath);
              modifiedFiles.set(canonicalPath, {
                modifiedTime: item.metadata?.modifiedTime ?? Date.now(),
                isSymlink: false,
              });
            }
            return originalEmit(
              'change',
              {
                changes: {
                  addedFiles: new Map(),
                  modifiedFiles,
                  removedFiles: new Map(),
                },
                rootDir: workspaceRoot,
              },
              ...rest,
            );
          }
          return originalEmit(event, payload, ...rest);
        };
      });
    }

    return originalEnhanceMiddleware
      ? originalEnhanceMiddleware(middleware, metroServer)
      : middleware;
  },
};

module.exports = nativeWindConfig;
