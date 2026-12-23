# website/generated

Everything in this folder except this README is build output of the migration scripts and is
gitignored. See `website/MIGRATION.md` for the schema of each file and which area owns it.

| File | Owner | Written by |
|---|---|---|
| `sidebars.js` | content | `yarn migrate:content` |
| `nav.json` | content | `yarn migrate:content` |
| `api-sidebars/<api-name>.json` | api-reference | `yarn gen:api` |
| `redirects.json` | redirects | `yarn gen:redirects` |
