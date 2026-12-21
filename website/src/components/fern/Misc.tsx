/**
 * Small Fern components: <Tooltip tip>, <Badge>, <Button>, the <Markdown src> fallback, and
 * FernImg for raw site-path images.
 */
import React, {useId, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {FernIcon} from './Icon';
import InlineMarkdown from './utils/InlineMarkdown';
import styles from './styles.module.css';

/**
 * <Tooltip tip="…">term</Tooltip>. The tip is inline Markdown (code and links render). Shows on
 * hover and keyboard focus; the tip text is in the HTML for screen readers and search.
 */
export function Tooltip({tip, content, children, className}: {tip?: string; content?: string; children?: ReactNode; className?: string}) {
  const id = useId();
  return (
    <span className={clsx('fern-tooltip', styles.tooltip, className)} tabIndex={0} aria-describedby={id}>
      <span className={clsx('fern-tooltip-trigger', styles.tooltipTrigger)}>{children}</span>
      <span role="tooltip" id={id} className={clsx('fern-tooltip-content', styles.tooltipContent)}>
        <InlineMarkdown text={tip ?? content} />
      </span>
    </span>
  );
}

export type BadgeIntent = 'note' | 'info' | 'success' | 'warning' | 'error' | 'tip' | 'launch' | 'check';

/** <Badge intent minimal outlined>: Fern's pill label. Unused in content today; provided for parity. */
export function Badge({
  intent = 'note',
  minimal,
  outlined,
  className,
  children,
}: {
  intent?: BadgeIntent | string;
  minimal?: boolean;
  outlined?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      className={clsx('fern-docs-badge', styles.badge, minimal && styles.badgeMinimal, outlined && styles.badgeOutlined, className)}
      data-intent={intent}>
      {children}
    </span>
  );
}

/** <Button href intent icon rightIcon>: a link styled as a button. Unused in content today. */
export function Button({
  href,
  intent = 'primary',
  icon,
  rightIcon,
  className,
  children,
}: {
  href?: string;
  intent?: string;
  icon?: string;
  rightIcon?: string;
  className?: string;
  children?: ReactNode;
}) {
  const body = (
    <span className="fern-button-content">
      {icon ? <FernIcon icon={icon} /> : null}
      <span className="fern-button-text">{children}</span>
      {rightIcon ? <FernIcon icon={rightIcon} /> : null}
    </span>
  );
  const cls = clsx('fern-button', styles.button, className);
  return href ? (
    <Link to={href} className={cls} data-intent={intent}>
      {body}
    </Link>
  ) : (
    <button type="button" className={cls} data-intent={intent}>
      {body}
    </button>
  );
}

/**
 * <Markdown src="/snippets/x.mdx" />. The remark plugin replaces every one of these with the
 * snippet's content at build time, so this only renders when that didn't happen (snippet file
 * missing, or the page bypassed the shared MDX pipeline). It renders nothing visible.
 */
export function Markdown({src, children}: {src?: string; children?: ReactNode}) {
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[fern] <Markdown src="${src}"> was not inlined at build time.`);
  }
  return children ? <>{children}</> : null;
}

/**
 * Raw `<img src="/assets/…">` written in MDX. Fern serves site paths from the domain root, while
 * this site lives under baseUrl, and MDX never routes literal JSX tags through MDXComponents.
 * remark-fern renames such `<img>` elements to this component, which resolves the path against
 * baseUrl and otherwise renders a plain `<img>`.
 */
export function FernImg({src, ...props}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const resolved = useBaseUrl(typeof src === 'string' ? src : '');
  // eslint-disable-next-line jsx-a11y/alt-text -- alt comes from the author's props
  return <img {...props} src={typeof src === 'string' ? resolved : src} />;
}
