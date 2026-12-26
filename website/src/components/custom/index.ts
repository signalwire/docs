// Barrel for the custom MDX components ported from fern/components. Fern pages import it as
// `import { VoiceWidget } from "@/components/index"`; src/plugins/webpack.ts aliases "@/components"
// to this folder, so that import resolves here unchanged. Each component imports its own
// styles.css (Fern loaded them through docs.yml `css:` because its bundler ignored CSS imports).
export * from "./voice-widget/index";
export * from "./skeleton/index";
export * from "./sigmond-card/index";
