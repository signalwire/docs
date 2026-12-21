/**
 * Signup attribution (port of `js: - path: js/signup-attribution.js,
 * strategy: afterInteractive` in fern/docs.yml).
 *
 * The script itself is not copied: fern/js/signup-attribution.js is a vendored
 * build shared with the marketing site ("do not edit it here"), so this module
 * loads that exact file. Its first statement sets window.SW_ATTR_CONFIG
 * (consent "termly", rollout "on"); the rest is the attribution build, which
 * adds `sw_attr` to signup and Log In links.
 *
 * Bundled, the file's UMD wrapper takes the CommonJS branch and does not boot
 * itself, so boot() is called here. Like Fern's afterInteractive strategy it
 * loads in its own chunk once the page has loaded, never during SSR.
 *
 * Client-side navigation: the script already re-decorates links through its
 * MutationObserver and popstate listener. onRouteDidUpdate also calls its
 * public refresh(), which is the same scheduled pass, so a route change is
 * never missed.
 */
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';
import type {ClientModule} from '@docusaurus/types';

interface AttributionApi {
  boot: (win: Window) => void;
}

declare global {
  interface Window {
    SignalWireAttribution?: {refresh?: () => void};
  }
}

function load(): void {
  import('../../../fern/js/signup-attribution.js')
    .then((mod: unknown) => {
      const api = ((mod as {default?: AttributionApi}).default ?? mod) as AttributionApi;
      api.boot(window);
    })
    .catch(() => {
      // Attribution must never break the page (same rule as the script itself).
    });
}

if (ExecutionEnvironment.canUseDOM) {
  if (document.readyState === 'complete') load();
  else window.addEventListener('load', load, {once: true});
}

const clientModule: ClientModule = {
  onRouteDidUpdate({location, previousLocation}) {
    if (previousLocation && location.pathname !== previousLocation.pathname) {
      try {
        window.SignalWireAttribution?.refresh?.();
      } catch {
        // ignore
      }
    }
  },
};

export default clientModule;
