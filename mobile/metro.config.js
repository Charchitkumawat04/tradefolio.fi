const { getDefaultConfig } = require('expo/metro-config')
const { withUniwindConfig } = require('uniwind/metro') // make sure this import exists
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Read-only use of the shared engine (packages/engine, ADR 0005 §3 rule lines). Its TypeScript source imports
// siblings with NodeNext-style '.js' specifiers; map those to the '.ts' files. The engine itself is not modified.
const engineRoot = path.resolve(__dirname, '../packages/engine')
config.watchFolders = [...(config.watchFolders ?? []), engineRoot]
const upstreamResolve = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (context.originModulePath.startsWith(engineRoot + path.sep) && moduleName.startsWith('.') && moduleName.endsWith('.js')) {
    return context.resolveRequest(context, moduleName.replace(/\.js$/, '.ts'), platform)
  }
  return (upstreamResolve ?? context.resolveRequest)(context, moduleName, platform)
}

// Apply uniwind modifications before exporting
const uniwindConfig = withUniwindConfig(config, {
  // relative path to your global.css file
  cssEntryFile: './src/global.css',
  // optional: path to typings
  dtsFile: './src/uniwind-types.d.ts',
})

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
uniwindConfig.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

module.exports = uniwindConfig
