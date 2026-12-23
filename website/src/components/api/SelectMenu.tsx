/**
 * A Fern-style select: a button showing the current choice and a listbox of
 * the others. The request example picker and the response example menu in
 * the API reference's right panel use it (theme/ApiExplorer).
 */
import React, {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';

export type SelectOption = {value: string; label: ReactNode; text?: string};

type Props = {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
  variant?: 'outlined' | 'minimal';
};

function Chevron(): ReactNode {
  return (
    <svg className="sw-select__chevron" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
    </svg>
  );
}

export default function SelectMenu({options, value, onChange, label, className, variant = 'outlined'}: Props): ReactNode {
  const [open, setOpen] = useState(false);
  const selected = Math.max(0, options.findIndex((o) => o.value === value));
  const [active, setActive] = useState(selected);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    setActive(selected);
    listRef.current?.focus({preventScroll: true});
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const item = listRef.current?.children[active] as HTMLElement | undefined;
    item?.scrollIntoView({block: 'nearest'});
  }, [open, active]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };
  const choose = (index: number) => {
    onChange(options[index].value);
    close();
  };

  const onListKeyDown = (event: React.KeyboardEvent) => {
    const last = options.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive((i) => Math.min(i + 1, last));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case 'Home':
        event.preventDefault();
        setActive(0);
        break;
      case 'End':
        event.preventDefault();
        setActive(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(active);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        break;
    }
  };

  const current = options[selected];
  return (
    <div ref={rootRef} className={clsx('sw-select', `sw-select--${variant}`, className)}>
      <button
        ref={buttonRef}
        type="button"
        className="sw-select__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${current?.text ?? current?.value ?? ''}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}>
        <span className="sw-select__value">{current?.label}</span>
        <Chevron />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          className="sw-select__list"
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onListKeyDown}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === selected}
              className={clsx('sw-select__option', index === active && 'sw-select__option--active')}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(index)}>
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
