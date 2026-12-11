import { MarketPrice } from '../types/models';

export function normalizeCropName(crop: string): string {
  const c = crop.toLowerCase().trim();
  if (c.includes('cotten') || c.includes('cotton')) return 'Cotton';
  if (c.includes('tomato') || c.includes('tamato')) return 'Tomato';
  if (c.includes('potato') || c.includes('patato')) return 'Potato';
  if (c.includes('onion')) return 'Onion';
  if (c.includes('chilli') || c.includes('chili')) return 'Green Chilli';
  if (c.includes('wheat')) return 'Wheat';
  if (c.includes('paddy') || c.includes('rice')) return 'Paddy(Dhan)(Common)';
  if (c.includes('maize') || c.includes('corn')) return 'Maize';
  if (c.includes('mango')) return 'Mango';
  if (c.includes('apple')) return 'Apple';
  if (!crop.trim()) return '';
  return crop.trim().charAt(0).toUpperCase() + crop.trim().slice(1).toLowerCase();
}

export function inferMarketCategory(
  cropName: string,
): 'Vegetables' | 'Grains' | 'Fruits' | 'Cash Crops' {
  const c = cropName.toLowerCase();
  if (
    ['wheat', 'rice', 'paddy', 'jowar', 'bajra', 'maize', 'corn', 'ragi', 'millet'].some((k) =>
      c.includes(k),
    )
  ) {
    return 'Grains';
  }
  if (
    [
      'onion',
      'tomato',
      'potato',
      'cabbage',
      'brinjal',
      'chilli',
      'chili',
      'beans',
      'gourd',
      'bhindi',
      'carrot',
      'peas',
      'cauliflower',
    ].some((k) => c.includes(k))
  ) {
    return 'Vegetables';
  }
  if (
    ['cotton', 'sugarcane', 'soya', 'turmeric', 'groundnut', 'mustard', 'sesame'].some((k) =>
      c.includes(k),
    )
  ) {
    return 'Cash Crops';
  }
  if (
    ['apple', 'banana', 'mango', 'orange', 'grape', 'papaya', 'guava', 'pomegranate'].some((k) =>
      c.includes(k),
    )
  ) {
    return 'Fruits';
  }
  return 'Vegetables';
}

export function inferCropIcon(cropName: string): string {
  const c = cropName.toLowerCase();
  if (c.includes('wheat')) return '🌾';
  if (c.includes('rice') || c.includes('paddy')) return '🍚';
  if (c.includes('onion')) return '🧅';
  if (c.includes('tomato')) return '🍅';
  if (c.includes('potato')) return '🥔';
  if (c.includes('cotton')) return '☁️';
  if (c.includes('apple')) return '🍎';
  if (c.includes('mango')) return '🥭';
  if (c.includes('banana')) return '🍌';
  if (c.includes('papaya')) return '🍈';
  if (c.includes('guava')) return '🍏';
  if (c.includes('chilli') || c.includes('chili')) return '🌶️';
  if (c.includes('brinjal')) return '🍆';
  if (c.includes('groundnut') || c.includes('peanut')) return '🥜';
  if (c.includes('maize') || c.includes('corn')) return '🌽';
  if (c.includes('sugarcane')) return '🎋';
  return '🌱';
}

function parseArrivalDate(raw: unknown): string {
  if (!raw || typeof raw !== 'string') return new Date().toISOString();
  const s = raw.trim();
  const ddmmyyyy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return new Date(Number(yyyy), Number(mm) - 1, Number(dd)).toISOString();
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString();
}

export function parseLiveMarketRecords(
  records: any[],
  opts?: {
    preferredState?: string;
    preferredDistrict?: string;
    preferredCrops?: string[];
  },
): MarketPrice[] {
  const seen = new Set<string>();
  const parsed: MarketPrice[] = [];

  records.forEach((record, index) => {
    if (!record || typeof record !== 'object') return;
    const commodity = String(record.commodity ?? record.Commodity ?? 'Unknown').trim();
    const market = String(record.market ?? record.Market ?? 'Unknown Market').trim();
    const district = String(record.district ?? record.District ?? '').trim();
    const state = String(record.state ?? record.State ?? '').trim();

    const dedupKey = `${commodity.toLowerCase()}|${market.toLowerCase()}|${district.toLowerCase()}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const modalRaw = Number(record.modal_price ?? record.Modal_Price ?? 0);
    const minPrice = Number(record.min_price ?? record.Min_Price ?? 0) || 0;
    const maxPrice = Number(record.max_price ?? record.Max_Price ?? 0) || 0;
    const modalPrice =
      modalRaw > 0 ? modalRaw : maxPrice > 0 ? maxPrice : minPrice > 0 ? minPrice : 0;
    if (modalPrice <= 0) return;

    const history = Array.isArray(record.historical_prices)
      ? record.historical_prices.map((v: any) => Number(v) || modalPrice)
      : [];

    parsed.push({
      id: String(record.id ?? `${dedupKey}|${index}`),
      marketName: market,
      location: `${district}${district && state ? ', ' : ''}${state}`,
      cropName: commodity,
      modalPrice,
      minPrice,
      maxPrice,
      trendPercentage: minPrice > 0 ? ((modalPrice - minPrice) / minPrice) * 10 : 0,
      distance: Number(record.distance ?? record.distance_km ?? 0) || 0,
      updatedTime: parseArrivalDate(record.arrival_date ?? record.Arrival_Date),
      category: inferMarketCategory(commodity),
      cropIcon: inferCropIcon(commodity),
      aiAdvice: String(
        record.ai_advice ?? 'Live AGMARKNET mandi pricing near your farm location.',
      ),
      bestTimeToSell: 'Consult Local APMC',
      weatherImpact: 'Neutral',
      historicalPrices: history,
      isBestPrice: false,
      isAiEstimate: false,
    });
  });

  const districtLow = (opts?.preferredDistrict ?? '').trim().toLowerCase();
  const stateLow = (opts?.preferredState ?? '').trim().toLowerCase();
  const cropNorms = new Set(
    (opts?.preferredCrops ?? []).map((c) => normalizeCropName(c).toLowerCase()).filter(Boolean),
  );

  parsed.sort((a, b) => {
    const score = (p: MarketPrice) => {
      const loc = p.location.toLowerCase();
      const c = normalizeCropName(p.cropName).toLowerCase();
      let s = 0;
      if (districtLow && loc.includes(districtLow)) s -= 100;
      if (stateLow && loc.includes(stateLow)) s -= 50;
      if (cropNorms.has(c)) s -= 25;
      return s;
    };
    const cmp = score(a) - score(b);
    return cmp !== 0 ? cmp : a.distance - b.distance;
  });

  const maxByCrop = new Map<string, number>();
  for (const p of parsed) {
    const prev = maxByCrop.get(p.cropName);
    if (prev === undefined || p.modalPrice > prev) {
      maxByCrop.set(p.cropName, p.modalPrice);
    }
  }

  return parsed.map((p) => ({
    ...p,
    isBestPrice: p.modalPrice === maxByCrop.get(p.cropName),
  }));
}
