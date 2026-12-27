/**
 * The fields of the Try-it body form (components/api/bodyForm), one control
 * per schema kind, as Fern's explorer draws them:
 * - a scalar field is a row: name, help, type, constraints and "Required" on
 *   the left, the input on the right (text with a clear button, number, enum
 *   menu, true/false switch);
 * - an object lists its required properties and the ones that have a value;
 *   the rest wait behind "N more optional properties", a menu that adds one
 *   or all of them. An added property gets a remove button;
 * - a union is a segmented switch (three variants or fewer) or a menu, with
 *   the chosen variant's fields under it. Choosing a variant starts it over
 *   from its initial value. Null is a variant like any other, with no field;
 * - a list or a map gets "Add new item", each item with a remove button;
 * - anything else is edited as JSON.
 *
 * Every control is controlled: it gets its value and reports the new one. What
 * a value can't say (which of two variants it fits was picked, the rows of a
 * map while two share a key) is local state, dropped once the value changes
 * from outside.
 */
import React, {useEffect, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Lucide from '@site/src/components/fern/icons/lucide';
import SelectMenu from '@site/src/components/api/SelectMenu';
import {
  constraintLabels,
  initialValue,
  kindOf,
  mapValueSchema,
  canonical,
  pinnedValue,
  shownVariant,
  typeLabel,
  variantLabel,
  variantValue,
  variantsOf,
  type Choice,
  type Kind,
  type Schema,
} from './schema';

type ControlProps = {
  schema: Schema;
  value: unknown;
  onChange: (value: unknown) => void;
  label?: string;
  /** State for a union's pick, when the parent needs it too. */
  choice?: [Choice | null, (choice: Choice) => void];
};

const BLOCK_KINDS = new Set<Kind>(['union', 'object', 'map', 'array', 'any']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function IconButton({icon, label, onClick}: {icon: string; label: string; onClick: () => void}): ReactNode {
  return (
    <button type="button" className="sw-field__icon-button" aria-label={label} title={label} onClick={onClick}>
      <Lucide name={icon} />
    </button>
  );
}

function FieldMeta({schema, required}: {schema: Schema; required?: boolean}): ReactNode {
  return (
    <span className="sw-field__meta">
      <span className="sw-field__type">{typeLabel(schema)}</span>
      {constraintLabels(schema).map((c) => (
        <code key={c} className="sw-field__chip">
          {c}
        </code>
      ))}
      {schema.default !== undefined && (
        <span className="sw-field__default">
          Defaults to <code className="sw-field__chip">{typeof schema.default === 'string' ? schema.default : JSON.stringify(schema.default)}</code>
        </span>
      )}
      {required && <span className="sw-field__required">Required</span>}
    </span>
  );
}

export function FieldRow({
  name,
  schema,
  required,
  value,
  onChange,
  onRemove,
}: ControlProps & {name: string; required?: boolean; onRemove?: () => void}): ReactNode {
  const block = BLOCK_KINDS.has(kindOf(schema));
  return (
    <div className={clsx('sw-field', block && 'sw-field--block')}>
      <div className="sw-field__head">
        <div className="sw-field__label">
          <span className="sw-field__name">{name}</span>
          {schema.description && (
            <span className="sw-field__help" title={schema.description}>
              <Lucide name="circle-help" />
            </span>
          )}
          <FieldMeta schema={schema} required={required} />
        </div>
        {!block && (
          <div className="sw-field__control">
            <Control schema={schema} value={value} onChange={onChange} label={name} />
          </div>
        )}
        {onRemove && <IconButton icon="trash-2" label={`Remove ${name}`} onClick={onRemove} />}
      </div>
      {block && (
        <div className="sw-field__body">
          <Control schema={schema} value={value} onChange={onChange} label={name} />
        </div>
      )}
    </div>
  );
}

export function Control(props: ControlProps): ReactNode {
  switch (kindOf(props.schema)) {
    case 'union':
      return <UnionControl {...props} />;
    case 'object':
      return <ObjectFields {...props} />;
    case 'map':
      return <MapControl {...props} />;
    case 'array':
      return <ArrayControl {...props} />;
    case 'enum':
      return <EnumControl {...props} />;
    case 'boolean':
      return <BooleanControl {...props} />;
    case 'number':
    case 'integer':
      return <NumberControl {...props} />;
    case 'string':
      return <TextControl {...props} />;
    case 'null':
      return null;
    default:
      return <JsonControl {...props} />;
  }
}

function TextControl({value, onChange, label}: ControlProps): ReactNode {
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  return (
    <div className="sw-input">
      <input className="sw-input__field" aria-label={label} value={text} onChange={(e) => onChange(e.target.value)} />
      {text !== '' && <IconButton icon="x" label="Clear" onClick={() => onChange('')} />}
    </div>
  );
}

function NumberControl({schema, value, onChange, label}: ControlProps): ReactNode {
  const integer = kindOf(schema) === 'integer';
  const [text, setText] = useState(typeof value === 'number' ? String(value) : '');
  useEffect(() => {
    const current = text === '' ? undefined : Number(text);
    if (current !== value) setText(typeof value === 'number' ? String(value) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="sw-input">
      <input
        className="sw-input__field"
        type="number"
        aria-label={label}
        step={integer ? 1 : 'any'}
        min={schema.minimum}
        max={schema.maximum}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          if (next === '') onChange(undefined);
          else if (!Number.isNaN(Number(next))) onChange(integer ? Math.trunc(Number(next)) : Number(next));
        }}
      />
    </div>
  );
}

function EnumControl({schema, value, onChange, label}: ControlProps): ReactNode {
  const values: unknown[] = schema.enum;
  const index = values.findIndex((v) => v === value);
  const options = values.map((v, i) => ({value: String(i), label: String(v), text: String(v)}));
  if (index < 0) options.unshift({value: 'none', label: 'Select an enum...', text: 'none'});
  return (
    <SelectMenu
      className="sw-field__select"
      label={label ?? 'Value'}
      value={index < 0 ? 'none' : String(index)}
      onChange={(v) => v !== 'none' && onChange(values[Number(v)])}
      options={options}
    />
  );
}

function BooleanControl({value, onChange, label}: ControlProps): ReactNode {
  return (
    <div className="sw-segmented sw-segmented--compact" role="radiogroup" aria-label={label}>
      {[true, false].map((b) => (
        <button key={String(b)} type="button" role="radio" aria-checked={value === b} className="sw-segmented__option" onClick={() => onChange(b)}>
          {String(b)}
        </button>
      ))}
    </div>
  );
}

function JsonControl({value, onChange, label}: ControlProps): ReactNode {
  const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v, null, 2));
  const [text, setText] = useState(show(value));
  const [invalid, setInvalid] = useState(false);
  const last = useRef(value);
  useEffect(() => {
    if (canonical(value) !== canonical(last.current)) {
      setText(show(value));
      setInvalid(false);
    }
    last.current = value;
  }, [value]);
  return (
    <textarea
      className={clsx('sw-input__json', invalid && 'sw-input__json--invalid')}
      aria-label={label}
      aria-invalid={invalid}
      spellCheck={false}
      rows={Math.min(8, Math.max(2, text.split('\n').length))}
      value={text}
      placeholder="JSON"
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (next.trim() === '') {
          setInvalid(false);
          last.current = undefined;
          onChange(undefined);
          return;
        }
        try {
          const parsed = JSON.parse(next);
          setInvalid(false);
          last.current = parsed;
          onChange(parsed);
        } catch {
          setInvalid(true);
        }
      }}
    />
  );
}

function UnionControl({schema, value, onChange, label, choice}: ControlProps): ReactNode {
  const variants = variantsOf(schema)!;
  const own = useState<Choice | null>(null);
  const [chosen, setChosen] = choice ?? own;
  const index = shownVariant(schema, value, chosen);
  const report = (i: number, next: unknown) => {
    setChosen({index: i, value: canonical(next)});
    onChange(next);
  };
  // A new variant starts from its initial value, keeping the scalar values
  // (a call `id`, `from`) of properties it shares with the old one.
  const pick = (i: number) => {
    const next = variantValue(variants[i]);
    if (isPlainObject(next) && isPlainObject(value)) {
      const props: Record<string, Schema> = variants[i].properties ?? {};
      for (const [key, v] of Object.entries(value)) {
        if (key in props && pinnedValue(props[key]) === undefined && v !== null && typeof v !== 'object') next[key] = v;
      }
    }
    report(i, next);
  };
  const labels = variants.map((v, i) => variantLabel(v, i, schema));
  const segmented = variants.length <= 3 && labels.every((l) => l.length <= 32);
  return (
    <div className="sw-union">
      {segmented ? (
        <div className="sw-segmented" role="radiogroup" aria-label={label}>
          {labels.map((l, i) => (
            <button key={l} type="button" role="radio" aria-checked={i === index} className="sw-segmented__option" onClick={() => i !== index && pick(i)}>
              {l}
            </button>
          ))}
        </div>
      ) : (
        <SelectMenu
          className="sw-field__select sw-union__select"
          label={label ?? 'Variant'}
          value={String(index)}
          onChange={(v) => Number(v) !== index && pick(Number(v))}
          options={labels.map((l, i) => ({value: String(i), label: l, text: l}))}
        />
      )}
      <div className={clsx('sw-union__body', BLOCK_KINDS.has(kindOf(variants[index])) && 'sw-union__body--nested')}>
        <Control key={index} schema={variants[index]} value={value} onChange={(next) => report(index, next)} label={label} />
      </div>
    </div>
  );
}

function AddPropertyMenu({
  entries,
  onAdd,
}: {
  entries: [string, Schema][];
  onAdd: (keys: string[]) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const add = (keys: string[]) => {
    setOpen(false);
    onAdd(keys);
  };
  return (
    <div ref={rootRef} className="sw-add-props">
      <button type="button" className="sw-add-props__button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="sw-add-props__count">
          {entries.length} more optional {entries.length === 1 ? 'property' : 'properties'}
        </span>
        <span className="sw-add-props__names">{entries.map(([k]) => k).join(', ')}</span>
        <Lucide name="circle-plus" className="sw-add-props__icon" />
      </button>
      {open && (
        <div className="sw-add-props__menu" role="menu">
          {entries.map(([key, s]) => (
            <button key={key} type="button" role="menuitem" className="sw-add-props__item" title={s.description} onClick={() => add([key])}>
              <span className="sw-field__name">{key}</span>
              <FieldMeta schema={s} />
            </button>
          ))}
          {entries.length > 1 && (
            <button type="button" role="menuitem" className="sw-add-props__item sw-add-props__item--all" onClick={() => add(entries.map(([k]) => k))}>
              Add all optional properties
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ObjectFields({schema, value, onChange}: ControlProps): ReactNode {
  const obj = isPlainObject(value) ? value : {};
  const required = new Set<string>(schema.required ?? []);
  const props = Object.entries<Schema>(schema.properties ?? {}).filter(([, p]) => !p?.readOnly);
  const [added, setAdded] = useState<string[]>([]);
  const shown = (k: string) => required.has(k) || k in obj || added.includes(k);
  const visible = props
    .filter(([k, p]) => shown(k) && !(required.has(k) && pinnedValue(p) !== undefined))
    .sort(([a], [b]) => Number(required.has(b)) - Number(required.has(a)));
  const hidden = props.filter(([k]) => !shown(k));

  const set = (key: string, v: unknown) => {
    const next = {...obj};
    if (v === undefined) delete next[key];
    else next[key] = v;
    onChange(next);
  };
  const add = (keys: string[]) => {
    setAdded((a) => [...a, ...keys]);
    const next = {...obj};
    for (const key of keys) {
      const v = initialValue(schema.properties[key]);
      if (v !== undefined) next[key] = v;
    }
    onChange(next);
  };
  const remove = (key: string) => {
    setAdded((a) => a.filter((k) => k !== key));
    set(key, undefined);
  };

  return (
    <div className="sw-object">
      {visible.map(([key, s]) => (
        <FieldRow
          key={key}
          name={key}
          schema={s}
          required={required.has(key)}
          value={obj[key]}
          onChange={(v) => set(key, v)}
          onRemove={required.has(key) ? undefined : () => remove(key)}
        />
      ))}
      {hidden.length > 0 && <AddPropertyMenu entries={hidden} onAdd={add} />}
    </div>
  );
}

function ArrayControl({schema, value, onChange, label}: ControlProps): ReactNode {
  const items = Array.isArray(value) ? value : [];
  const itemSchema: Schema = schema.items ?? {};
  const fresh = () => {
    const v = initialValue(itemSchema);
    if (v !== undefined) return v;
    return kindOf(itemSchema) === 'enum' ? itemSchema.enum[0] : '';
  };
  return (
    <div className="sw-list">
      {items.map((item, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={i} className="sw-list__item">
          <div className="sw-list__control">
            <Control
              schema={itemSchema}
              value={item}
              label={`${label ?? 'Item'} ${i + 1}`}
              onChange={(v) => {
                const next = [...items];
                next[i] = v;
                onChange(next);
              }}
            />
          </div>
          <IconButton icon="trash-2" label={`Remove item ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      <button type="button" className="sw-list__add" onClick={() => onChange([...items, fresh()])}>
        <Lucide name="plus" />
        Add new item
      </button>
    </div>
  );
}

function MapControl({schema, value, onChange, label}: ControlProps): ReactNode {
  const valueSchema = mapValueSchema(schema);
  const [rows, setRows] = useState<[string, unknown][]>([]);
  const entries = canonical(Object.fromEntries(rows)) === canonical(value) ? rows : Object.entries(isPlainObject(value) ? value : {});
  const taken = (key: string) => entries.filter(([k]) => k === key).length;
  const rebuild = (pairs: [string, unknown][]) => {
    setRows(pairs);
    onChange(Object.fromEntries(pairs));
  };
  const freshKey = () => {
    let n = entries.length + 1;
    while (taken(`key${n}`)) n += 1;
    return `key${n}`;
  };
  return (
    <div className="sw-list">
      {entries.map(([key, v], i) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={i} className="sw-list__item sw-list__item--entry">
          <div className={clsx('sw-input sw-list__key', taken(key) > 1 && 'sw-input__json--invalid')}>
            <input
              className="sw-input__field"
              aria-label={`${label ?? 'Map'} key ${i + 1}`}
              aria-invalid={taken(key) > 1}
              value={key}
              onChange={(e) => rebuild(entries.map(([k, x], j) => (j === i ? [e.target.value, x] : [k, x])))}
            />
          </div>
          <div className="sw-list__control">
            <Control
              schema={valueSchema}
              value={v}
              label={key}
              onChange={(next) => rebuild(entries.map(([k, x], j) => (j === i ? [k, next] : [k, x])))}
            />
          </div>
          <IconButton icon="trash-2" label={`Remove ${key}`} onClick={() => rebuild(entries.filter((_, j) => j !== i))} />
        </div>
      ))}
      <button
        type="button"
        className="sw-list__add"
        onClick={() => rebuild([...entries, [freshKey(), initialValue(valueSchema) ?? '']])}>
        <Lucide name="plus" />
        Add new item
      </button>
    </div>
  );
}
