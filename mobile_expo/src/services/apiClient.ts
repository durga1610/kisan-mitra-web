export type GetTokenFn = (forceRefresh?: boolean) => Promise<string | null>;

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 20000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function authorizedFetch(
  url: string,
  getToken: GetTokenFn,
  options: RequestInit = {},
  timeoutMs = 25000,
): Promise<Response> {
  const buildHeaders = (token: string | null) => ({
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  const token = await getToken(false);
  let resp = await fetchWithTimeout(
    url,
    { ...options, headers: buildHeaders(token) },
    timeoutMs,
  );

  if (resp.status === 401) {
    const freshToken = await getToken(true);
    if (freshToken) {
      resp = await fetchWithTimeout(
        url,
        { ...options, headers: buildHeaders(freshToken) },
        timeoutMs,
      );
    }
  }

  return resp;
}
