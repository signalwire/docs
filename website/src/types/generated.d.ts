// The modules src/plugins/spec-data writes through actions.createData.
declare module '@generated/signalwire-spec-data/default/index' {
  const loaders: Record<string, () => Promise<{default: unknown}>>;
  export default loaders;
}
