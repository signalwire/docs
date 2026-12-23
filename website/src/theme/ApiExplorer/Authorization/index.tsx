/**
 * Ejected from docusaurus-theme-openapi-docs ApiExplorer/Authorization
 * (owner: api-reference; presentation only). The credentials stay in the
 * theme's auth slice, read and written with its own actions, so its request
 * builder, code snippets and session persistence see them unchanged.
 *
 * Arranged as Fern's explorer: a banner, "Enter your project_id and
 * api_token", red until the secret (password, token or key) is filled and
 * green after; it opens a card with one field per credential and Close and
 * Reset buttons. The card starts open while the secret is missing. Field
 * names come from the spec's `x-fern-basic` / `x-fern-bearer` names when it
 * has them, as in Fern; otherwise from the theme's generic ones. An operation
 * that accepts several schemes gets a picker of them at the top of the card.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import FormItem from '@theme/ApiExplorer/FormItem';
import FormTextInput from '@theme/ApiExplorer/FormTextInput';
import {setAuthData, setSelectedAuth} from '@theme/ApiExplorer/Authorization/slice';
import {useTypedDispatch, useTypedSelector} from '@theme/ApiItem/hooks';
import Lucide from '@site/src/components/fern/icons/lucide';

type Scheme = {
  key: string;
  type: string;
  scheme?: string;
  name?: string;
  'x-fern-basic'?: {username?: {name?: string}; password?: {name?: string}};
  'x-fern-bearer'?: {name?: string};
};
type Field = {scheme: string; key: string; label: string; secret: boolean};

function fieldsOf(a: Scheme): Field[] {
  const scheme = a.scheme?.toLowerCase();
  if (a.type === 'http' && scheme === 'basic') {
    const names = a['x-fern-basic'];
    return [
      {scheme: a.key, key: 'username', label: names?.username?.name ?? 'username', secret: false},
      {scheme: a.key, key: 'password', label: names?.password?.name ?? 'password', secret: true},
    ];
  }
  if ((a.type === 'http' && scheme === 'bearer') || a.type === 'oauth2') {
    return [{scheme: a.key, key: 'token', label: a['x-fern-bearer']?.name ?? 'token', secret: true}];
  }
  if (a.type === 'apiKey') return [{scheme: a.key, key: 'apiKey', label: a.name ?? a.key, secret: true}];
  return [];
}

function joinAnd(labels: string[]): string {
  if (labels.length < 2) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

export default function Authorization(): ReactNode {
  const data = useTypedSelector((state: any) => state.auth.data) as Record<string, Record<string, string | undefined>>;
  const options = useTypedSelector((state: any) => state.auth.options) as Record<string, Scheme[]>;
  const selected = useTypedSelector((state: any) => state.auth.selected) as string | undefined;
  const dispatch = useTypedDispatch();

  const fields = selected === undefined ? [] : (options[selected] ?? []).flatMap(fieldsOf);
  const value = (f: Field) => data[f.scheme]?.[f.key] ?? '';
  const ready = fields.some((f) => f.secret) && fields.filter((f) => f.secret).every((f) => value(f) !== '');
  const [open, setOpen] = useState(!ready);

  if (selected === undefined || fields.length === 0) return null;

  const set = (f: Field, v: string) => dispatch(setAuthData({scheme: f.scheme, key: f.key, value: v || undefined}));
  const optionKeys = Object.keys(options);
  const label = (key: string) => joinAnd((options[key] ?? []).flatMap(fieldsOf).map((f) => f.label));

  return (
    <div className="sw-auth">
      <button
        type="button"
        className={clsx('sw-auth__banner', ready ? 'sw-auth__banner--ready' : 'sw-auth__banner--missing')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Lucide name="key" className="sw-auth__icon" />
        <span className="sw-auth__title">Enter your {label(selected)}</span>
        <span className="sw-auth__edit">Edit</span>
      </button>
      {open && (
        <div className="sw-auth__card">
          {optionKeys.length > 1 && (
            <FormItem>
              <label className="openapi-explorer__form-item-label" htmlFor="sw-auth-scheme">
                Authentication
              </label>
              <select
                id="sw-auth-scheme"
                className="openapi-explorer__select-input sw-auth__scheme"
                value={selected}
                onChange={(e) => dispatch(setSelectedAuth(e.target.value))}>
                {optionKeys.map((key) => (
                  <option key={key} value={key}>
                    {label(key)}
                  </option>
                ))}
              </select>
            </FormItem>
          )}
          {fields.map((f) => (
            <FormItem key={`${f.scheme}-${f.key}`}>
              <FormTextInput label={f.label} password={f.secret} value={value(f)} onChange={(e) => set(f, e.target.value)} />
            </FormItem>
          ))}
          <div className="sw-auth__actions">
            <button type="button" className="sw-auth__button" onClick={() => setOpen(false)}>
              Close
            </button>
            <button type="button" className="sw-auth__button" onClick={() => fields.forEach((f) => set(f, ''))}>
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
