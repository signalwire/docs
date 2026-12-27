/**
 * Signup attribution: loads signup-attribution.js, a vendored build shared with the marketing site,
 * which adds `sw_attr` to signup and Log in links. Its first statement is this site's configuration.
 *
 * Bundled, the file's UMD wrapper takes the CommonJS branch and does not boot
 * itself, so boot() is called here. It loads in its own chunk once the page has
 * loaded, never during SSR.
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
  import('./signup-attribution.js')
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
