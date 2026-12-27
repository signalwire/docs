// Packages that ship no types for these entry points.
declare module 'react-dom' {
  export function createPortal(children: import('react').ReactNode, container: Element): import('react').ReactPortal;
}
declare module 'typesense-docsearch-react/modal' {
  export {DocSearchModal} from 'typesense-docsearch-react';
}
declare module 'typesense-docsearch-react/style';
