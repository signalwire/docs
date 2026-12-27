/**
 * The credentials a security scheme takes, for the Try-it drawer's fields and the samples'
 * placeholders. Names come from the spec's `x-fern-basic` / `x-fern-bearer`, else the theme's.
 */
export type Scheme = {
  key: string;
  type: string;
  scheme?: string;
  name?: string;
  'x-fern-basic'?: {username?: {name?: string}; password?: {name?: string}};
  'x-fern-bearer'?: {name?: string};
};
export type CredentialField = {scheme: string; key: string; label: string; secret: boolean};

export function credentialFields(a: Scheme): CredentialField[] {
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
