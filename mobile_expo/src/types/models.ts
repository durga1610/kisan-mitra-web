export interface PlantedCropModel {
  cropName: string;
  plantedDate: string; // ISO string
  landArea?: number | null;
}

export interface FarmModel {
  id: string;
  ownerId: string;
  name: string;
  state: string;
  district: string;
  village: string;
  soilType: string;
  landArea: number;
  waterAvailability: string;
  preferredCrops: string[];
  plantedCrops: PlantedCropModel[];
  updatedAt: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface UserModel {
  uid: string;
  name: string;
  phone: string;
  email?: string | null;
  location?: string | null;
  setupCompleted: boolean;
  profileImageUrl?: string | null;
  updatedAt: string;
  selectedFarmId?: string | null;
}

export interface ForecastModel {
  date: string; // ISO
  minTemp: number;
  maxTemp: number;
  condition: string;
  rainChance: number;
  humidity: number;
  windSpeed: number;
  icon: string;
  description: string;
}

export interface WeatherModel {
  temperature: number;
  humidity: number;
  windSpeed: number;
  rainChance: number;
  condition: string;
  icon: string;
  description: string;
  forecast: ForecastModel[];
  season: string;
  cityName: string;
}

export interface MarketPrice {
  id: string;
  marketName: string;
  location: string;
  cropName: string;
  modalPrice: number;
  minPrice: number;
  maxPrice: number;
  trendPercentage: number;
  distance: number;
  updatedTime: string;
  category: 'Vegetables' | 'Grains' | 'Fruits' | 'Cash Crops';
  cropIcon: string;
  aiAdvice: string;
  bestTimeToSell: string;
  weatherImpact: string;
  historicalPrices: number[];
  isBestPrice: boolean;
  isAiEstimate: boolean;
}

export interface CropRecommendation {
  cropName: string;
  marketDemand: string;
  demandScore: number;
  expectedProfit: string;
  suitableSoil: string[];
  suitableRegions: string[];
  growthPeriod: string;
  matchReason: string;
  suitabilityScore: number;
  isLocallyCultivated: boolean;
  imageUrl: string;
  source?: string;
}

export interface CustomCropAnalysis {
  cropName: string;
  score: number;
  warnings: string[];
  positives: string[];
  verdict: string;
}

export interface PlantingValidationResult {
  suitable: boolean;
  score: number;
  reasons: string[];
  alternatives: string[];
}

export interface FertilizerScheduleStep {
  day: string;
  stage: string;
  fertilizer: string;
  dosage: string;
  notes?: string;
}

export interface FertilizerRecommendation {
  crop: string;
  stage: string;
  age: number;
  recommendation: string;
  dosage: string;
  schedule: FertilizerScheduleStep[];
}

export interface ExpenseModel {
  seed: number;
  fertilizer: number;
  pesticide: number;
  irrigation: number;
  labor: number;
  machinery: number;
  transport: number;
  other: number;
}

export interface CropProfit {
  id: string;
  cropName: string;
  season: string;
  landArea: number;
  expenses: ExpenseModel;
  yieldAmount: number;
  pricePerQuintal: number;
  createdAt: string;
}
