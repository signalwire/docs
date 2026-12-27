/**
 * Fern <Card title icon href horizontal iconSize> and <CardGroup cols>. <Cards> is an alias that
 * two SWML pages use; Fern renders it like a CardGroup with the default column count.
 *
 * Markup mirrors Fern's (fern/brand-overrides.css targets `.fern-card` and `.fern-card.interactive`):
 *   <a class="fern-card interactive" href>
 *     <div class="fern-card-icon-row [horizontal]">
 *       <span class="card-icon">svg</span>
 *       <div class="fern-card-text"><div class="fern-card-title">…</div><div class="fern-card-body">…</div></div>
 *     </div>
 *   </a>
 * A card's body may contain Markdown links; inside a linked card they render as span[role=link]
 * (see utils/MdxLink.tsx), as on Fern.
 */
import React, {type CSSProperties, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {FernIcon} from './Icon';
import InlineMarkdown from './utils/InlineMarkdown';
import {InsideLinkContext} from './utils/MdxLink';
import styles from './styles.module.css';

export interface CardProps {
  title?: ReactNode;
  icon?: string | ReactNode;
  href?: string;
  horizontal?: boolean;
  /** Fern's 4px units; default 8 (32px). */
  iconSize?: number | string;
  iconPosition?: 'top' | 'left';
  color?: string;
  className?: string;
  children?: ReactNode;
}

export function Card({title, icon, href, horizontal, iconSize, iconPosition, color, className, children}: CardProps) {
  const size = `${Number(iconSize ?? 8) * 4}px`;
  const row = horizontal || iconPosition === 'left';
  const iconNode = icon ? (
    <span className={clsx('card-icon', styles.cardIcon)} style={{width: size, height: size, color}}>
      {typeof icon === 'string' ? <FernIcon icon={icon} style={{width: '100%', height: '100%'}} /> : icon}
    </span>
  ) : null;
  const inner = (
    <div
      className={clsx('fern-card-icon-row', styles.cardRow, row && styles.cardRowHorizontal)}
      style={{'--card-icon-size': size} as CSSProperties}>
      {iconNode}
      <div className={clsx('fern-card-text', styles.cardText)}>
        {title ? (
          <div className={clsx('fern-card-title', styles.cardTitle)}>
            <InlineMarkdown text={title} />
          </div>
        ) : null}
        {children ? <div className={clsx('fern-card-body', styles.cardBody)}>{children}</div> : null}
      </div>
    </div>
  );
  const classes = clsx('fern-card', styles.card, href && ['interactive', styles.cardInteractive], className);
  if (href) {
    return (
      <Link className={classes} to={href}>
        <InsideLinkContext.Provider value>{inner}</InsideLinkContext.Provider>
      </Link>
    );
  }
  return <div className={classes}>{inner}</div>;
}

export interface CardGroupProps {
  cols?: number | string;
  className?: string;
  children?: ReactNode;
}

export function CardGroup({cols = 2, className, children}: CardGroupProps) {
  const n = Math.max(1, Math.min(6, Number(cols) || 2));
  return (
    <div
      className={clsx('fern-card-group', styles.cardGroup, className)}
      data-cols={n}
      style={{'--fern-card-cols': n} as CSSProperties}>
      {children}
    </div>
  );
}

export function Cards(props: CardGroupProps) {
  return <CardGroup {...props} />;
}
