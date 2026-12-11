import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  hasPlantedCrop,
  isLandFull,
  validateCropAreaInput,
} from '../utils/farmArea';
import {
  inferCropIcon,
  inferMarketCategory,
  normalizeCropName,
  parseLiveMarketRecords,
} from '../services/marketParser';
import {
  DISTRICTS_BY_STATE,
  INDIAN_STATES,
  POPULAR_CROPS,
  SOIL_TYPES,
  WATER_AVAILABILITY_OPTIONS,
} from '../data/indianFarmData';
import { SUPPORTED_LANGUAGES, translateText } from '../localization/translations';
import type { FarmModel } from '../types/models';

function makeFarm(overrides: Partial<FarmModel> = {}): FarmModel {
  return {
    id: 'farm-1',
    ownerId: 'user-1',
    name: 'Green Valley',
    state: 'Tamil Nadu',
    district: 'Tiruvallur',
    village: 'Gummidipoondi',
    soilType: 'Alluvial',
    landArea: 5,
    waterAvailability: 'Adequate',
    preferredCrops: [],
    plantedCrops: [],
    updatedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

test('farmArea allows planting multiple crops up to exact field area and rejects excess', () => {
  const emptyFarm = makeFarm({ landArea: 5 });
  assert.equal(getUsedLandArea(emptyFarm), 0);
  assert.equal(getRemainingArea(emptyFarm), 5);
  assert.equal(isLandFull(emptyFarm), false);
  assert.equal(validateCropAreaInput(emptyFarm, '5'), null);
  assert.match(validateCropAreaInput(emptyFarm, '5.5') ?? '', /exceeds field area/);

  const partialFarm = makeFarm({
    landArea: 5,
    plantedCrops: [{ cropName: 'Tomato', plantedDate: '2026-12-01', landArea: 3 }],
  });
  assert.equal(getUsedLandArea(partialFarm), 3);
  assert.equal(getRemainingArea(partialFarm), 2);
  assert.equal(validateCropAreaInput(partialFarm, '2'), null);
  assert.match(validateCropAreaInput(partialFarm, '2.5') ?? '', /only 2 Acres available/);
  assert.equal(validateCropAreaInput(partialFarm, '4', 'Tomato'), null);
  assert.equal(hasPlantedCrop(partialFarm, 'tomato'), true);

  const fullFarm = makeFarm({
    landArea: 5,
    plantedCrops: [
      { cropName: 'Tomato', plantedDate: '2026-12-01', landArea: 3 },
      { cropName: 'Onion', plantedDate: '2026-12-02', landArea: 2 },
    ],
  });
  assert.equal(isLandFull(fullFarm), true);
  assert.equal(getRemainingArea(fullFarm), 0);
  assert.match(validateCropAreaInput(fullFarm, '0.5') ?? '', /No other crops are allowed/);
  assert.equal(formatArea(3.0), '3');
  assert.equal(formatArea(2.25), '2.25');
});

test('marketParser deduplicates live AGMARKNET records, prioritizes farm location, and handles OGD TitleCase', () => {
  assert.equal(normalizeCropName('paddy'), 'Paddy(Dhan)(Common)');
  assert.equal(inferMarketCategory('Green Chilli'), 'Vegetables');
  assert.equal(inferMarketCategory('Wheat'), 'Grains');
  assert.equal(inferCropIcon('Onion'), '🧅');

  const parsed = parseLiveMarketRecords(
    [
      {
        commodity: 'Tomato',
        market: 'Far APMC',
        district: 'Pune',
        state: 'Maharashtra',
        min_price: '1200',
        max_price: '1600',
        modal_price: '1400',
        arrival_date: '11/12/2026',
      },
      {
        Commodity: 'Tomato',
        Market: 'Tiruvallur Mandi',
        District: 'Tiruvallur',
        State: 'Tamil Nadu',
        Min_Price: '2000',
        Max_Price: '2600',
        Modal_Price: '2400',
        Arrival_Date: '11/12/2026',
      },
      {
        Commodity: 'Tomato',
        Market: 'Tiruvallur Mandi',
        District: 'Tiruvallur',
        State: 'Tamil Nadu',
        Modal_Price: '2400',
      },
    ],
    {
      preferredState: 'Tamil Nadu',
      preferredDistrict: 'Tiruvallur',
      preferredCrops: ['Tomato'],
    },
  );

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].marketName, 'Tiruvallur Mandi');
  assert.equal(parsed[0].modalPrice, 2400);
  assert.equal(parsed[0].isBestPrice, true);
  assert.equal(parsed[0].isAiEstimate, false);
  assert.equal(parsed[1].isBestPrice, false);
});

test('indianFarmData and translations match web datasets cleanly', () => {
  assert.equal(INDIAN_STATES.length, 35);
  assert.equal(DISTRICTS_BY_STATE['Uttar Pradesh']?.length, 75);
  assert.equal(SOIL_TYPES.length, 8);
  assert.equal(POPULAR_CROPS.length, 18);
  assert.equal(WATER_AVAILABILITY_OPTIONS.length, 3);
  assert.equal(SUPPORTED_LANGUAGES.length, 17);
  assert.equal(translateText('en', 'Market Price'), 'Market Price');
});
