import AsyncStorage from '@react-native-async-storage/async-storage';
import { WeatherModel, ForecastModel } from '../types/models';
import { fetchWithTimeout } from './apiClient';

const CACHE_TTL_MS = 30 * 60 * 1000;
const _inMemoryWeatherCache = new Map<string, { data: WeatherModel; cachedAt: number }>();

export function inferSeason(month: number = new Date().getMonth() + 1): string {
  if (month >= 3 && month <= 5) return 'Zaid';
  if (month >= 6 && month <= 10) return 'Kharif';
  return 'Rabi';
}

function wmoToCondition(code: number): { condition: string; icon: string; description: string } {
  if (code === 0) return { condition: 'Clear', icon: '01d', description: 'clear sky' };
  if (code === 1 || code === 2) return { condition: 'Clouds', icon: '02d', description: 'partly cloudy' };
  if (code === 3) return { condition: 'Clouds', icon: '04d', description: 'overcast clouds' };
  if (code === 45 || code === 48) return { condition: 'Mist', icon: '50d', description: 'fog' };
  if (code >= 51 && code <= 57) return { condition: 'Drizzle', icon: '09d', description: 'light drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'Rain', icon: '10d', description: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'Snow', icon: '13d', description: 'snow' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'Thunderstorm', icon: '11d', description: 'thunderstorm' };
  }
  return { condition: 'Clouds', icon: '03d', description: 'scattered clouds' };
}

export function getWeatherCacheKey(lat: number, lon: number): string {
  return `cached_weather_${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

export async function getFreshCachedWeather(lat: number, lon: number): Promise<WeatherModel | null> {
  const key = getWeatherCacheKey(lat, lon);
  const mem = _inMemoryWeatherCache.get(key);
  if (mem && Date.now() - mem.cachedAt < CACHE_TTL_MS) {
    return mem.data;
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as { cachedAt: number; data: WeatherModel };
      if (parsed?.data && Date.now() - Number(parsed.cachedAt ?? 0) < CACHE_TTL_MS) {
        _inMemoryWeatherCache.set(key, { data: parsed.data, cachedAt: parsed.cachedAt });
        return parsed.data;
      }
    }
  } catch {
    // ignore storage read errors
  }
  return null;
}

export async function saveCachedWeather(lat: number, lon: number, data: WeatherModel): Promise<void> {
  const key = getWeatherCacheKey(lat, lon);
  const cachedAt = Date.now();
  _inMemoryWeatherCache.set(key, { data, cachedAt });
  try {
    await AsyncStorage.setItem(key, JSON.stringify({ cachedAt, data }));
  } catch {
    // ignore storage write errors
  }
}

export function parseBackendWeather(payload: any, fallbackName = 'Unknown Location'): WeatherModel {
  const main = payload?.main ?? {};
  const wind = payload?.wind ?? {};
  const wx = payload?.weather?.[0] ?? {};
  const rawForecast = Array.isArray(payload?.forecast_list) ? payload.forecast_list : [];

  const grouped = new Map<string, any[]>();
  for (const item of rawForecast) {
    const dt = Number(item?.dt ?? 0);
    if (!dt) continue;
    const d = new Date(dt * 1000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    const bucket = grouped.get(key) ?? [];
    bucket.push(item);
    grouped.set(key, bucket);
  }

  const forecast: ForecastModel[] = [];
  for (const key of Array.from(grouped.keys()).sort()) {
    const items = grouped.get(key)!;
    const mid = items[Math.floor(items.length / 2)];
    let minT = 999;
    let maxT = -999;
    let sumHum = 0;
    let sumWind = 0;
    let maxPop = 0;
    for (const it of items) {
      const m = it.main ?? {};
      const tMin = Number(m.temp_min ?? m.temp ?? 0);
      const tMax = Number(m.temp_max ?? m.temp ?? 0);
      if (tMin < minT) minT = tMin;
      if (tMax > maxT) maxT = tMax;
      sumHum += Number(m.humidity ?? 0);
      sumWind += Number(it.wind?.speed ?? 0);
      const pop = Number(it.pop ?? 0);
      if (pop > maxPop) maxPop = pop;
    }
    const midWx = mid?.weather?.[0] ?? {};
    forecast.push({
      date: new Date(Number(mid.dt) * 1000).toISOString(),
      minTemp: minT,
      maxTemp: maxT,
      condition: String(midWx.main ?? 'Clear'),
      rainChance: maxPop * 100,
      humidity: sumHum / items.length,
      windSpeed: sumWind / items.length,
      icon: String(midWx.icon ?? '01d'),
      description: String(midWx.description ?? 'clear sky'),
    });
  }

  return {
    temperature: Number(main.temp ?? 0),
    humidity: Number(main.humidity ?? 0),
    windSpeed: Number(wind.speed ?? 0),
    rainChance: Number(payload?.pop ?? 0) * 100,
    condition: String(wx.main ?? 'Clear'),
    icon: String(wx.icon ?? '01d'),
    description: String(wx.description ?? 'clear sky'),
    forecast,
    season: inferSeason(),
    cityName: String(payload?.name || fallbackName),
  };
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lon: number,
  farmName?: string,
): Promise<WeatherModel> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,' +
    'relative_humidity_2m_mean,wind_speed_10m_max&wind_speed_unit=kmh&timezone=auto&forecast_days=7';

  const resp = await fetchWithTimeout(url, {}, 12000);
  if (!resp.ok) {
    throw new Error(`Open-Meteo returned HTTP ${resp.status}`);
  }
  const om = await resp.json();
  const current = om.current ?? {};
  const daily = om.daily ?? {};

  const currMeta = wmoToCondition(Number(current.weather_code ?? 0));
  const times: string[] = Array.isArray(daily.time) ? daily.time : [];
  const codes: number[] = Array.isArray(daily.weather_code) ? daily.weather_code : [];
  const tMaxs: number[] = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const tMins: number[] = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  const pops: number[] = Array.isArray(daily.precipitation_probability_max)
    ? daily.precipitation_probability_max
    : [];
  const hums: number[] = Array.isArray(daily.relative_humidity_2m_mean)
    ? daily.relative_humidity_2m_mean
    : [];
  const winds: number[] = Array.isArray(daily.wind_speed_10m_max) ? daily.wind_speed_10m_max : [];

  const currTemp = Number(current.temperature_2m ?? 0);
  const currHum = Number(current.relative_humidity_2m ?? 0);
  const currWind = Number(current.wind_speed_10m ?? 0);

  const forecast: ForecastModel[] = times.map((t, idx) => {
    const meta = wmoToCondition(Number(codes[idx] ?? current.weather_code ?? 0));
    return {
      date: new Date(`${t}T12:00:00`).toISOString(),
      minTemp: Number(tMins[idx] ?? currTemp),
      maxTemp: Number(tMaxs[idx] ?? currTemp),
      condition: meta.condition,
      rainChance: Number(pops[idx] ?? 0),
      humidity: Number(hums[idx] ?? currHum),
      windSpeed: Number(winds[idx] ?? currWind),
      icon: meta.icon,
      description: meta.description,
    };
  });

  return {
    temperature: currTemp,
    humidity: currHum,
    windSpeed: currWind,
    rainChance: forecast.length > 0 ? forecast[0].rainChance : 0,
    condition: currMeta.condition,
    icon: currMeta.icon,
    description: currMeta.description,
    forecast,
    season: inferSeason(),
    cityName: farmName?.trim() || 'Unknown Location',
  };
}

export async function geocodeLocationAddress(
  village: string,
  district: string,
  state: string,
): Promise<{ latitude: number; longitude: number } | null> {
  const queries = [
    [village, district, state, 'India'].filter(Boolean).join(', '),
    [district, state, 'India'].filter(Boolean).join(', '),
    [state, 'India'].filter(Boolean).join(', '),
  ];
  for (const q of queries) {
    if (!q.trim()) continue;
    try {
      const resp = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`,
        { headers: { 'User-Agent': 'KisanMitraApp/1.0' } },
        5000,
      );
      if (resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list) && list.length > 0) {
          const lat = Number(list[0].lat);
          const lon = Number(list[0].lon);
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            return { latitude: lat, longitude: lon };
          }
        }
      }
    } catch {
      // try next fallback query
    }
  }
  return null;
}

export async function reverseGeocodeNominatim(
  lat: number,
  lon: number,
): Promise<{ state: string; district: string; village: string }> {
  try {
    const resp = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=18&addressdetails=1`,
      { headers: { 'User-Agent': 'KisanMitraApp/1.0' } },
      5000,
    );
    if (resp.ok) {
      const data = await resp.json();
      const addr = data?.address ?? {};
      return {
        state: String(addr.state ?? ''),
        district: String(addr.state_district ?? addr.county ?? addr.city_district ?? addr.city ?? ''),
        village: String(addr.village ?? addr.suburb ?? addr.town ?? addr.city ?? ''),
      };
    }
  } catch {
    // caller falls back to Expo Location reverse geocode
  }
  return { state: '', district: '', village: '' };
}
