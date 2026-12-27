/**
 * <Tabs groupId> / <Tab title language id icon>.
 *
 * Groups that share a `groupId` sync, and a Tab with a `language` syncs with every other group and
 * code block that offers the language. Inactive panels stay in the HTML (`hidden`), so search and
 * llms.txt index every tab.
 */
import React, {Children, isValidElement, type ReactElement, type ReactNode} from 'react';
import clsx from 'clsx';
import {FernIcon} from './Icon';
import InlineMarkdown from './utils/InlineMarkdown';
import {useTabs} from './utils/useTabs';
import styles from './styles.module.css';

export interface TabProps {
  title: string;
  language?: string;
  id?: string;
  icon?: string;
  className?: string;
  children?: ReactNode;
}

/** Rendered by <Tabs>; on its own it just shows its content. */
export function Tab({className, children}: TabProps) {
  return <div className={clsx('fern-tab-content', className)}>{children}</div>;
}

export interface TabsProps {
  groupId?: string;
  className?: string;
  children?: ReactNode;
}

export function Tabs({groupId, className, children}: TabsProps) {
  const tabs = Children.toArray(children).filter((c): c is ReactElement<TabProps> => isValidElement(c));
  const {tabProps, panelProps} = useTabs(
    tabs.map(({props: {title, language, id}}) => ({
      title,
      id,
      value: (groupId ? (language ?? title) : language)?.toLowerCase(),
    })),
    groupId ?? (tabs.some((t) => t.props.language) ? 'language' : null),
  );

  return (
    <div className={clsx('fern-tabs', styles.tabs, className)}>
      <div className={clsx('fern-tabs-list', styles.tabsList)} role="tablist">
        {tabs.map(({props: {title, icon}}, index) => (
          <button key={index} {...tabProps(index)} className={clsx('fern-tab', styles.tab)}>
            {icon ? <FernIcon icon={icon} className={styles.tabIcon} /> : null}
            <span className="fern-tab-title">
              <InlineMarkdown text={title} />
            </span>
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div key={index} {...panelProps(index)} className={clsx('fern-tab-panel', styles.tabPanel)}>
          {tab}
        </div>
      ))}
    </div>
  );
}
