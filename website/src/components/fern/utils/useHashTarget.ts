import {useLocation} from '@docusaurus/router';
import useIsomorphicLayoutEffect from '@docusaurus/useIsomorphicLayoutEffect';

/**
 * For content that can be collapsed. Calls `reveal` with the URL hash and its element, on load and
 * on every navigation. `reveal` opens what hides the element, and returns what to scroll to.
 */
export function useHashTarget(reveal: (id: string, element: HTMLElement | null) => HTMLElement | null | undefined): void {
  const location = useLocation();
  useIsomorphicLayoutEffect(() => {
    if (!location.hash) return;
    const id = decodeURIComponent(location.hash.slice(1));
    const target = reveal(id, document.getElementById(id));
    if (target) requestAnimationFrame(() => target.scrollIntoView());
  }, [location]);
}
