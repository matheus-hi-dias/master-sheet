export type QueryParamValue =
  | string
  | number
  | boolean
  | readonly string[]
  | null
  | undefined;

/**
 * Builds an encoded query string, omitting empty, nullish, and empty-array values.
 */
export function buildQueryString(
  params: Record<string, QueryParamValue> = {},
): string {
  const searchParams = new URLSearchParams();

  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === undefined || rawValue === null) {
      continue;
    }

    if (Array.isArray(rawValue)) {
      const items = rawValue
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (items.length > 0) {
        searchParams.append(key, items.join(','));
      }
      continue;
    }

    if (typeof rawValue === 'string') {
      if (rawValue.length > 0) {
        searchParams.append(key, rawValue);
      }
      continue;
    }

    searchParams.append(key, String(rawValue));
  }

  return searchParams.toString();
}

export function withQuery(
  path: string,
  params?: Record<string, QueryParamValue>,
): string {
  if (!params) {
    return path;
  }

  const queryString = buildQueryString(params);
  if (!queryString) {
    return path;
  }

  return `${path}${path.includes('?') ? '&' : '?'}${queryString}`;
}
