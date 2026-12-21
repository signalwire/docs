/**
 * Fern <Steps> and <Step title id>.
 *
 * Markup mirrors Fern's:
 *   <div class="fern-steps">
 *     <div class="fern-step" id="give-the-connector-a-public-url">
 *       <a class="fern-anchor" href="#…"><span class="fern-anchor-icon"><span>1</span></span></a>
 *       <h3>Give the connector a public URL</h3> …
 *     </div>
 *   </div>
 * Only <Step> children are numbered; other content placed directly inside <Steps> (callouts,
 * snippets) renders between steps unnumbered. Step ids: `id`, else the slug of the title.
 */
import React, {Children, cloneElement, isValidElement, type ReactNode} from 'react';
import clsx from 'clsx';
import InlineMarkdown from './utils/InlineMarkdown';
import {slugify} from './utils/slug';
import {useAnchor} from './utils/useAnchor';
import styles from './styles.module.css';

export interface StepProps {
  title?: string;
  id?: string;
  /** Set by <Steps>. */
  stepNumber?: number;
  className?: string;
  children?: ReactNode;
}

export function Step({title, id, stepNumber, className, children}: StepProps) {
  const anchor = id ?? (title ? slugify(title) : undefined);
  useAnchor(anchor);
  return (
    <div className={clsx('fern-step', styles.step, className)} id={anchor}>
      <a className={clsx('fern-anchor', styles.stepAnchor)} href={anchor ? `#${anchor}` : undefined} aria-label={stepNumber ? `Link to step ${stepNumber}` : undefined}>
        <span className={clsx('fern-anchor-icon', styles.stepNumber)}>
          <span>{stepNumber ?? ''}</span>
        </span>
      </a>
      {title ? (
        <h3 className={clsx('fern-step-title', styles.stepTitle)}>
          <InlineMarkdown text={title} />
        </h3>
      ) : null}
      <div className={clsx('fern-step-content', styles.stepContent)}>{children}</div>
    </div>
  );
}

export function Steps({className, children}: {className?: string; toc?: boolean; children?: ReactNode}) {
  let n = 0;
  const numbered = Children.map(children, (child) => {
    if (isValidElement<StepProps>(child) && child.type === Step) {
      n += 1;
      return cloneElement(child, {stepNumber: n});
    }
    return child;
  });
  return <div className={clsx('fern-steps', styles.steps, className)}>{numbered}</div>;
}
