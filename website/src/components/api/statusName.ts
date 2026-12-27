/**
 * Fern's names for error statuses: the HTTP reason phrase with "Error"
 * appended ("Bad Request Error", "Unprocessable Entity Error"), never doubled
 * ("Internal Server Error"). The Errors list (theme/StatusCodes) and the
 * response example menu (theme/ApiExplorer/ResponsePreview) both use it.
 */
const REASONS: Record<string, string> = {
  '400': 'Bad Request',
  '401': 'Unauthorized',
  '402': 'Payment Required',
  '403': 'Forbidden',
  '404': 'Not Found',
  '405': 'Method Not Allowed',
  '409': 'Conflict',
  '410': 'Gone',
  '413': 'Content Too Large',
  '415': 'Unsupported Media Type',
  '422': 'Unprocessable Entity',
  '429': 'Too Many Requests',
  '500': 'Internal Server Error',
  '501': 'Not Implemented',
  '502': 'Bad Gateway',
  '503': 'Service Unavailable',
  '504': 'Gateway Timeout',
  '4XX': 'Client Error',
  '5XX': 'Server Error',
  DEFAULT: 'Error',
};

export function isErrorStatus(code: string): boolean {
  return !/^[123]/.test(code);
}

/** "Bad Request Error" for 400; undefined for a code with no known phrase. */
export function errorName(code: string): string | undefined {
  const reason = REASONS[code.toUpperCase()];
  if (!reason) return undefined;
  return /error$/i.test(reason) ? reason : `${reason} Error`;
}

/**
 * Fern's name for a success response with no named example: "Created" (201),
 * "Accepted" (202), "No Content" (204); for 200, "Retrieved" on GET,
 * "Updated" on PUT and PATCH, else "Successful".
 */
export function successName(code: string, method?: string): string {
  if (code === '201') return 'Created';
  if (code === '202') return 'Accepted';
  if (code === '204') return 'No Content';
  const m = method?.toLowerCase();
  if (m === 'get') return 'Retrieved';
  if (m === 'put' || m === 'patch') return 'Updated';
  return 'Successful';
}
