/**
 * Fern <Frame caption background>: an image (or any content) in a card-style figure.
 *
 *   <figure class="fern-card fern-frame"><div class="fern-frame-content">…</div><figcaption>…</figcaption></figure>
 *
 * Images inside a Frame zoom on click, like Fern's (react-medium-image-zoom). Zoom opens a modal
 * <dialog class="fern-image-zoom" data-rmiz-modal-content> showing the same image; the
 * data-rmiz-modal-content attribute keeps fern/styles.css's zoomed-diagram rules working.
 * `ogImage` (used on some SignalWire frames) has no rendering effect in Fern and is ignored.
 */
import React, {useCallback, useRef, useState, type MouseEvent, type ReactNode} from 'react';
import clsx from 'clsx';
import InlineMarkdown from './utils/InlineMarkdown';
import styles from './styles.module.css';

export interface FrameProps {
  caption?: ReactNode;
  background?: 'subtle' | string;
  ogImage?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Frame({caption, background, className, children}: FrameProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState<{src: string; alt: string} | null>(null);

  const onClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName !== 'IMG' || target.closest('a')) return;
    const img = target as HTMLImageElement;
    setZoomed({src: img.currentSrc || img.src, alt: img.alt});
    dialog.current?.showModal();
  }, []);

  const close = () => {
    dialog.current?.close();
    setZoomed(null);
  };

  return (
    <figure className={clsx('fern-card', 'fern-frame', styles.frame, background === 'subtle' && styles.frameSubtle, className)}>
      <div className={clsx('fern-frame-content', styles.frameContent)} onClick={onClick}>
        {children}
      </div>
      {caption ? (
        <figcaption className={clsx('fern-frame-caption', styles.frameCaption)}>
          {/* Fern renders a string caption as Markdown (`code`, links). */}
          <InlineMarkdown text={caption} />
        </figcaption>
      ) : null}
      <dialog
        ref={dialog}
        className={clsx('fern-image-zoom', styles.zoomDialog)}
        data-rmiz-modal-content=""
        onClick={close}
        onClose={() => setZoomed(null)}
        aria-label="Zoomed image">
        {zoomed ? <img src={zoomed.src} alt={zoomed.alt} className={styles.zoomImage} /> : null}
      </dialog>
    </figure>
  );
}
