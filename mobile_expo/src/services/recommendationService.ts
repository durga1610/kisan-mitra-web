import { ApiConfig } from '../config/apiConfig';
import {
  CropRecommendation,
  CustomCropAnalysis,
  FarmModel,
  FertilizerRecommendation,
  WeatherModel,
} from '../types/models';
import { authorizedFetch, GetTokenFn } from './apiClient';

function buildFarmPayload(farm: FarmModel) {
  return {
    id: farm.id,
    ownerId: farm.ownerId,
    name: farm.name,
    location: [farm.village, farm.district, farm.state].filter(Boolean).join(', '),
    district: farm.district,
    state: farm.state,
    soilType: farm.soilType,
    waterAvailability: farm.waterAvailability,
    landArea: farm.landArea,
    plantedCrops: farm.plantedCrops.map((c) => c.cropName),
  };
}

function getCropImageUrl(cropName: string): string {
  const c = cropName.toLowerCase();
  if (c.includes('tomato')) {
    return 'https://images.unsplash.com/photo-1595855759920-86582396756a?q=80&w=500&auto=format&fit=crop';
  }
  if (c.includes('rice') || c.includes('paddy') || c.includes('wheat')) {
    return 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?q=80&w=500&auto=format&fit=crop';
  }
  if (c.includes('chilli') || c.includes('chili')) {
    return 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?q=80&w=500&auto=format&fit=crop';
  }
  if (c.includes('mustard')) {
    return 'https://images.unsplash.com/photo-1615485925600-97237c4fc1ec?q=80&w=500&auto=format&fit=crop';
  }
  return 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?q=80&w=500&auto=format&fit=crop';
}

export async function fetchCropRecommendations(
  farm: FarmModel,
  weather: WeatherModel | null,
  availableMarketCrops: string[],
  getToken: GetTokenFn,
): Promise<CropRecommendation[]> {
  const resp = await authorizedFetch(
    `${ApiConfig.backendUrl}/api/v1/recommendations`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({
        farm: buildFarmPayload(farm),
        weather: {
          condition: weather?.condition ?? 'Clear',
          temperature: weather?.temperature ?? 28,
          season: weather?.season ?? 'Rabi',
          humidity: weather?.humidity ?? 60,
          rainChance: weather?.rainChance ?? 10,
        },
        availableMarketCrops,
        language: 'en',
      }),
    },
    45000,
  );

  if (!resp.ok) {
    throw new Error(`Recommendation server returned HTTP ${resp.status}`);
  }

  const list = await resp.json();
  if (!Array.isArray(list)) {
    throw new Error('Invalid recommendation response format');
  }

  return list.map((item: any) => {
    const cropName = String(item.cropName ?? 'Unknown Crop');
    const score = Number(item.suitabilityScore ?? 0);
    return {
      cropName,
      marketDemand: String(item.marketDemand ?? 'Medium'),
      demandScore: score,
      expectedProfit: String(item.expectedProfit ?? 'N/A'),
      suitableSoil: [farm.soilType],
      suitableRegions: [farm.state],
      growthPeriod: String(item.growthPeriod ?? 'N/A'),
      matchReason: String(item.matchReason ?? ''),
      suitabilityScore: score,
      isLocallyCultivated: availableMarketCrops.some((m) =>
        m.toLowerCase().includes(cropName.toLowerCase()),
      ),
      imageUrl: getCropImageUrl(cropName),
      source: item.source ? String(item.source) : undefined,
    };
  });
}

export async function fetchRecommendationReasoning(
  cropName: string,
  farm: FarmModel,
  weather: WeatherModel | null,
  marketTrend: string,
  getToken: GetTokenFn,
): Promise<string> {
  const resp = await authorizedFetch(
    `${ApiConfig.backendUrl}/api/v1/advisory/reasoning`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({
        cropName,
        farm: buildFarmPayload(farm),
        weather: {
          condition: weather?.condition ?? 'Clear',
          temperature: weather?.temperature ?? 28,
          season: weather?.season ?? 'Rabi',
        },
        marketTrend,
        language: 'en',
      }),
    },
    45000,
  );
  if (resp.ok) {
    const data = await resp.json();
    if (data?.text) return String(data.text);
  }
  return `${cropName} matches ${farm.soilType} and ${farm.waterAvailability} water conditions in ${farm.district || farm.state}.`;
}

export async function analyzeCustomCropSuitability(
  cropName: string,
  farm: FarmModel,
  getToken: GetTokenFn,
): Promise<CustomCropAnalysis> {
  const resp = await authorizedFetch(
    `${ApiConfig.backendUrl}/api/v1/crops/regional-suitability`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({
        farmId: farm.id || 'default',
        cropName,
        farm: buildFarmPayload(farm),
      }),
    },
    45000,
  );
  if (!resp.ok) {
    throw new Error(`Suitability server returned HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const reasons: string[] = Array.isArray(data?.reasons) ? data.reasons : [];
  const warnings = reasons.filter((r) =>
    /warning|block|suboptimal|hard block/i.test(r),
  );
  const positives = reasons.filter((r) =>
    /match|suitable|cultivated/i.test(r),
  );
  if (warnings.length === 0 && positives.length === 0) {
    positives.push('Crop evaluated against farm soil, water, and regional profile.');
  }
  const score = typeof data?.score === 'number' ? data.score : 75;
  const suitable = data?.suitable !== false;
  const verdict = suitable
    ? score >= 70
      ? 'Highly Recommended'
      : 'Feasible with Extra Care'
    : 'Not Recommended (High Risk)';

  return { cropName, score, warnings, positives, verdict };
}

export async function validateCropBeforePlanting(
  cropName: string,
  farm: FarmModel,
  getToken: GetTokenFn,
): Promise<{ suitable: boolean; warnings: string[] }> {
  try {
    const resp = await authorizedFetch(
      `${ApiConfig.backendUrl}/api/v1/crops/validate-before-planting`,
      getToken,
      {
        method: 'POST',
        body: JSON.stringify({
          farmId: farm.id || 'default',
          cropName,
          farm: buildFarmPayload(farm),
        }),
      },
      25000,
    );
    if (resp.ok) {
      const data = await resp.json();
      const reasons: string[] = Array.isArray(data?.reasons) ? data.reasons : [];
      return {
        suitable: data?.suitable !== false,
        warnings: reasons,
      };
    }
  } catch {
    // Allow planting if backend validation times out
  }
  return { suitable: true, warnings: [] };
}

export async function fetchFertilizerForCrop(
  farmId: string,
  cropName: string,
  plantedDate: string,
  getToken: GetTokenFn,
): Promise<FertilizerRecommendation> {
  const resp = await authorizedFetch(
    `${ApiConfig.backendUrl}/api/v1/fertilizer/recommend`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({
        farmId: farmId || 'default',
        cropId: cropName,
        plantedDate,
      }),
    },
    45000,
  );
  if (!resp.ok) {
    throw new Error(`Fertilizer API returned HTTP ${resp.status}`);
  }
  const data = await resp.json();
  let pestGuidelines: string | undefined;
  try {
    const pestResp = await authorizedFetch(
      `${ApiConfig.backendUrl}/api/v1/pest`,
      getToken,
      {
        method: 'POST',
        body: JSON.stringify({ cropId: cropName, farmId, language: 'en' }),
      },
      20000,
    );
    if (pestResp.ok) {
      const pData = await pestResp.json();
      pestGuidelines = pData?.pest_guidelines ? String(pData.pest_guidelines) : undefined;
    }
  } catch {
    // optional pest advice
  }

  const rawSchedule = Array.isArray(data?.schedule) ? data.schedule : [];
  const schedule =
    rawSchedule.length > 0
      ? rawSchedule.map((s: any) => ({
          day: String(s.day ?? 'Day 1'),
          fertilizer: String(s.fertilizer ?? data.recommendation ?? 'Urea'),
          dosage: String(s.dosage ?? data.dosage ?? '25 kg/acre'),
          notes: s.notes ? String(s.notes) : undefined,
        }))
      : [
          {
            day: 'Day 1',
            fertilizer: String(data?.recommendation ?? 'Urea'),
            dosage: String(data?.dosage ?? '25 kg/acre'),
          },
        ];

  return {
    crop: cropName,
    stage: String(data?.stage ?? 'Vegetative'),
    age: Number(data?.age ?? 0),
    recommendation: String(data?.recommendation ?? 'Urea'),
    dosage: String(data?.dosage ?? '25 kg/acre'),
    schedule,
    pestGuidelines,
  };
}
