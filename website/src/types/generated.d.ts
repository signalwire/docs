// The modules src/plugins/spec-data writes through actions.createData.
declare module '@generated/signalwire-spec-data/default/index' {
  const loaders: Record<string, () => Promise<{default: unknown}>>;
  export default loaders;
}

declare module '@generated/signalwire-changelog-sidebar/default/sidebar.json' {
  import type {PropSidebar} from '@docusaurus/plugin-content-docs';
  const sidebar: {name: string; items: PropSidebar};
  export default sidebar;
}
