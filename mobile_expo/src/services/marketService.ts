import { ApiConfig } from '../config/apiConfig';
import { FarmModel, MarketPrice } from '../types/models';
import { authorizedFetch, fetchWithTimeout, GetTokenFn } from './apiClient';
import { normalizeCropName, parseLiveMarketRecords } from './marketParser';

const MOBILE_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

async function resolveLiveOgdConfig(
  getToken: GetTokenFn,
): Promise<{ apiKey: string; primaryUrl: string; secondaryUrl: string } | null> {
  if (ApiConfig.mandiApiKey) {
    return {
      apiKey: ApiConfig.mandiApiKey,
      primaryUrl: ApiConfig.mandiPrimaryUrl,
      secondaryUrl: ApiConfig.mandiSecondaryUrl,
    };
  }
  try {
    const resp = await authorizedFetch(
      `${ApiConfig.backendUrl}/api/v1/market/live-config`,
      getToken,
      { method: 'GET' },
      18000,
    );
    if (resp.ok) {
      const data = await resp.json();
      if (data?.apiKey) {
        return {
          apiKey: String(data.apiKey),
          primaryUrl: String(data.primaryUrl || ApiConfig.mandiPrimaryUrl),
          secondaryUrl: String(data.secondaryUrl || ApiConfig.mandiSecondaryUrl),
        };
      }
    }
  } catch {
    // ignore and let caller report live feed unavailability
  }
  return null;
}

async function queryOgdEndpoint(
  baseUrl: string,
  apiKey: string,
  params: Record<string, string>,
): Promise<any[]> {
  try {
    const search = new URLSearchParams({
      'api-key': apiKey,
      format: 'json',
      limit: '25',
      ...params,
    });
    const resp = await fetchWithTimeout(
      `${baseUrl}?${search.toString()}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': MOBILE_USER_AGENT,
        },
      },
      16000,
    );
    if (resp.ok) {
      const payload = await resp.json();
      if (Array.isArray(payload?.records)) {
        return payload.records;
      }
    }
  } catch {
    // continue with sibling queries
  }
  return [];
}

/**
 * Fetch strictly LIVE AGMARKNET market prices.
 * Tries backend proxy first; if Render is geo-blocked/waking, falls back to direct live data.gov.in queries.
 * Never returns cached or hardcoded fallback prices.
 */
export async function fetchLiveMarketPrices(
  farm: FarmModel | null,
  getToken: GetTokenFn,
): Promise<{ prices: MarketPrice[]; lastUpdated: string }> {
  const crops = farm?.plantedCrops.map((c) => c.cropName.trim()).filter(Boolean) ?? [];
  const state = farm?.state.trim() ?? '';
  const district = farm?.district.trim() ?? '';

  const qp = new URLSearchParams();
  if (state) qp.set('state', state);
  if (district) qp.set('district', district);
  if (crops.length > 0) qp.set('crops', crops.join(','));
  if (farm?.latitude != null && farm?.longitude != null) {
    qp.set('lat', String(farm.latitude));
    qp.set('lon', String(farm.longitude));
  }

  try {
    const resp = await authorizedFetch(
      `${ApiConfig.backendUrl}/api/v1/market/prices?${qp.toString()}`,
      getToken,
      { method: 'GET' },
      18000,
    );
    if (resp.ok) {
      const data = await resp.json();
      if (
        data?.isFallback !== true &&
        data?.source !== 'LOCAL_CACHE' &&
        Array.isArray(data?.records) &&
        data.records.length > 0
      ) {
        return {
          prices: parseLiveMarketRecords(data.records, {
            preferredState: state,
            preferredDistrict: district,
            preferredCrops: crops,
          }),
          lastUpdated: String(data.lastUpdated ?? new Date().toISOString()),
        };
      }
    }
  } catch {
    // Fall back to direct live OGD AGMARKNET queries from user's mobile connection
  }

  const cfg = await resolveLiveOgdConfig(getToken);
  if (!cfg) {
    throw new Error('Live AGMARKNET market prices are currently unavailable.');
  }

  const queries: Record<string, string>[] = [];
  if (district) {
    queries.push({
      'filters[district]': district,
      ...(state ? { 'filters[state.keyword]': state } : {}),
    });
  }
  if (state) {
    queries.push({ 'filters[state.keyword]': state });
  }
  for (const crop of crops.slice(0, 2)) {
    const norm = normalizeCropName(crop);
    if (norm) {
      queries.push({
        'filters[commodity]': norm,
        ...(state ? { 'filters[state.keyword]': state } : {}),
      });
    }
  }
  queries.push({});

  let combined: any[] = [];
  for (const baseUrl of [cfg.primaryUrl, cfg.secondaryUrl]) {
    const batches = await Promise.all(
      queries.map((q) => queryOgdEndpoint(baseUrl, cfg.apiKey, q)),
    );
    combined = batches.flat();
    if (combined.length > 0) break;
  }

  if (combined.length === 0) {
    throw new Error('Live AGMARKNET market feed returned 0 records.');
  }

  return {
    prices: parseLiveMarketRecords(combined, {
      preferredState: state,
      preferredDistrict: district,
      preferredCrops: crops,
    }),
    lastUpdated: new Date().toISOString(),
  };
}
