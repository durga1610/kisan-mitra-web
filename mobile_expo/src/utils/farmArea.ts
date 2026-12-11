import { FarmModel } from '../types/models';

export const AREA_EPSILON = 1e-6;

export function formatArea(value: number): string {
  const safe = Math.abs(value) <= AREA_EPSILON ? 0 : value;
  if (Math.abs(safe - Math.round(safe)) <= AREA_EPSILON) {
    return String(Math.round(safe));
  }
  return String(Number(safe.toFixed(2)));
}

export function getUsedLandArea(farm: FarmModel): number {
  return farm.plantedCrops.reduce((sum, c) => sum + (c.landArea ?? 0), 0);
}

export function getRemainingArea(farm: FarmModel, excludingCropName?: string): number {
  const excluded = excludingCropName?.trim().toLowerCase();
  const usedByOthers = farm.plantedCrops.reduce((sum, c) => {
    if (excluded && c.cropName.trim().toLowerCase() === excluded) {
      return sum;
    }
    return sum + (c.landArea ?? 0);
  }, 0);
  const remaining = farm.landArea - usedByOthers;
  return remaining <= AREA_EPSILON ? 0 : Math.max(0, remaining);
}

export function isLandFull(farm: FarmModel): boolean {
  return farm.landArea <= AREA_EPSILON || getRemainingArea(farm) <= AREA_EPSILON;
}

export function hasPlantedCrop(farm: FarmModel, cropName: string): boolean {
  const norm = cropName.trim().toLowerCase();
  if (!norm) return false;
  return (
    farm.plantedCrops.some((c) => c.cropName.trim().toLowerCase() === norm) ||
    farm.preferredCrops.some((p) => p.trim().toLowerCase() === norm)
  );
}

/** Validates crop area input against total and remaining field area. Returns null when valid. */
export function validateCropAreaInput(
  farm: FarmModel,
  rawInput: string,
  excludingCropName?: string,
): string | null {
  if (farm.landArea <= AREA_EPSILON) {
    return 'Field area is not configured. Please update field area first.';
  }

  const available = getRemainingArea(farm, excludingCropName);
  if (available <= AREA_EPSILON) {
    return `No field area remaining (${formatArea(getUsedLandArea(farm))} / ${formatArea(
      farm.landArea,
    )} Acres used). No other crops are allowed.`;
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return 'Please enter land area in Acres.';
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 'Please enter a valid area greater than 0 Acres.';
  }

  if (parsed > farm.landArea + AREA_EPSILON) {
    return `Invalid area: ${formatArea(parsed)} Acres exceeds field area (${formatArea(
      farm.landArea,
    )} Acres).`;
  }

  if (parsed > available + AREA_EPSILON) {
    const usedDisplay = excludingCropName
      ? formatArea(Math.max(0, farm.landArea - available))
      : formatArea(getUsedLandArea(farm));
    return `Invalid area: only ${formatArea(available)} Acres available out of ${formatArea(
      farm.landArea,
    )} Acres (${usedDisplay} Acres used).`;
  }

  return null;
}
