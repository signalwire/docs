/** Bundler settings Docusaurus has no option for. */
import path from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';

/**
 * `splitChunks` for the server: Docusaurus turns it off there, so every route chunk carries its
 * own copy of the modules it imports. An openapi-docs page imports about 2 MB of schema and
 * explorer components, which adds up to ~1 GB in build/__server for 405 pages. Sharing the modules
 * that two or more chunks use keeps it small.
 */
const sharedServerChunks = {
  splitChunks: {
    chunks: 'async',
    minChunks: 2,
    cacheGroups: {
      default: false,
      defaultVendors: false,
      shared: {chunks: 'async', minChunks: 2, priority: 10, reuseExistingChunk: true},
    },
  },
} as const;

export default function webpackPlugin({siteDir}: LoadContext): Plugin {
  return {
    name: 'signalwire-webpack',
    configureWebpack: (_config, isServer) => ({
      // Pages import custom components as `import {VoiceWidget} from "@/components/index"`.
      resolve: {alias: {'@/components': path.join(siteDir, 'src/components/custom')}},
      ...(isServer && {optimization: sharedServerChunks}),
    }),
  };
}
