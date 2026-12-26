/** The OpenAPI specs that `yarn gen:api` completes, for the guides and the Markdown exports. */
import fs from 'node:fs';
import path from 'node:path';
import {API_SPECS} from '../../../scripts/api-reference/lib/fern-nav.mjs';
import type {LoadedApi} from './types';

const SPECS_DIR = path.resolve(__dirname, '../../../api-docs/specs');

const names = Object.entries(API_SPECS).flatMap(([name, {kind}]) => (kind === 'openapi' ? [name] : []));

const fileOf = (name: string): string => path.join(SPECS_DIR, `${name}.json`);

export const specPaths = (): string[] => names.map(fileOf);

/** In Fern's order: a lookup without an `api` takes the first hit. */
export const loadApis = (): LoadedApi[] => names.map((name) => ({name, doc: JSON.parse(fs.readFileSync(fileOf(name), 'utf8'))}));
