import 'dart:math' as math;

class PlantedCropModel {
  final String cropName;
  final DateTime plantedDate;
  final double? landArea;

  PlantedCropModel({
    required this.cropName,
    required this.plantedDate,
    this.landArea,
  });

  Map<String, dynamic> toMap() {
    return {
      'cropName': cropName,
      'plantedDate': plantedDate.toIso8601String(),
      'landArea': landArea,
    };
  }

  factory PlantedCropModel.fromMap(Map<String, dynamic> map) {
    return PlantedCropModel(
      cropName: map['cropName'] ?? '',
      plantedDate: DateTime.parse(map['plantedDate'] ?? DateTime.now().toIso8601String()),
      landArea: (map['landArea'] as num?)?.toDouble(),
    );
  }
}

class FarmModel {
  final String? id;
  final String ownerId;
  final String name;
  final String state;
  final String district;
  final String village;
  final String soilType;
  final double landArea;
  final String waterAvailability; // e.g., 'Low', 'Medium', 'High'
  final List<String> preferredCrops;
  final List<PlantedCropModel> plantedCrops;
  final DateTime updatedAt;
  final double? latitude;
  final double? longitude;

  FarmModel({
    this.id,
    required this.ownerId,
    required this.name,
    required this.state,
    required this.district,
    required this.village,
    required this.soilType,
    required this.landArea,
    required this.waterAvailability,
    required this.preferredCrops,
    this.plantedCrops = const [],
    required this.updatedAt,
    this.latitude,
    this.longitude,
  });

  static const double areaEpsilon = 1e-6;

  /// Formats an acre value cleanly up to 2 decimal places without trailing zeros.
  static String formatArea(double value) {
    final safe = value.abs() <= areaEpsilon ? 0.0 : value;
    if ((safe - safe.roundToDouble()).abs() <= areaEpsilon) {
      return safe.round().toString();
    }
    return double.parse(safe.toStringAsFixed(2)).toString();
  }

  /// Total field area currently allocated across planted crops.
  double get usedLandArea =>
      plantedCrops.fold<double>(0.0, (sum, c) => sum + (c.landArea ?? 0.0));

  /// Remaining unallocated field area (clamped at 0).
  double get remainingLandArea => remainingAreaFor();

  /// Whether the entire field area has been allocated (or field area is unset).
  bool get isLandFull =>
      landArea <= areaEpsilon || remainingLandArea <= areaEpsilon;

  PlantedCropModel? getPlantedCrop(String cropName) {
    final normalized = cropName.trim().toLowerCase();
    for (final c in plantedCrops) {
      if (c.cropName.trim().toLowerCase() == normalized) {
        return c;
      }
    }
    return null;
  }

  bool hasPlantedCrop(String cropName) {
    final normalized = cropName.trim().toLowerCase();
    if (normalized.isEmpty) return false;
    return plantedCrops.any((c) => c.cropName.trim().toLowerCase() == normalized) ||
        preferredCrops.any((p) => p.trim().toLowerCase() == normalized);
  }

  /// Remaining area when optionally excluding an existing crop (e.g. when editing its area).
  double remainingAreaFor({String? excludingCropName}) {
    final normalizedExcluded = excludingCropName?.trim().toLowerCase();
    double usedByOthers = 0.0;
    for (final c in plantedCrops) {
      if (normalizedExcluded != null &&
          c.cropName.trim().toLowerCase() == normalizedExcluded) {
        continue;
      }
      usedByOthers += (c.landArea ?? 0.0);
    }
    final remaining = landArea - usedByOthers;
    return remaining <= areaEpsilon ? 0.0 : math.max(0.0, remaining);
  }

  /// Validates user-entered crop area against total and remaining field area.
  /// Returns an error message if invalid, or null when valid.
  String? validateCropAreaInput(String rawInput, {String? excludingCropName}) {
    if (landArea <= areaEpsilon) {
      return 'Field area is not configured. Please update field area first.';
    }

    final available = remainingAreaFor(excludingCropName: excludingCropName);
    if (available <= areaEpsilon) {
      return 'No field area remaining (${formatArea(usedLandArea)} / ${formatArea(landArea)} Acres used). No other crops are allowed.';
    }

    final trimmed = rawInput.trim();
    if (trimmed.isEmpty) {
      return 'Please enter land area in Acres.';
    }

    final parsed = double.tryParse(trimmed);
    if (parsed == null || parsed.isNaN || parsed.isInfinite || parsed <= 0) {
      return 'Please enter a valid area greater than 0 Acres.';
    }

    if (parsed > landArea + areaEpsilon) {
      return 'Invalid area: ${formatArea(parsed)} Acres exceeds field area (${formatArea(landArea)} Acres).';
    }

    if (parsed > available + areaEpsilon) {
      final usedDisplay = excludingCropName != null
          ? formatArea(math.max(0.0, landArea - available))
          : formatArea(usedLandArea);
      return 'Invalid area: only ${formatArea(available)} Acres available out of ${formatArea(landArea)} Acres ($usedDisplay Acres used).';
    }

    return null;
  }

  Map<String, dynamic> toMap() {
    return {
      'ownerId': ownerId,
      'name': name,
      'state': state,
      'district': district,
      'village': village,
      'soilType': soilType,
      'landArea': landArea,
      'waterAvailability': waterAvailability,
      'preferredCrops': preferredCrops,
      'plantedCrops': plantedCrops.map((c) => c.toMap()).toList(),
      'updatedAt': updatedAt.toIso8601String(),
      'latitude': latitude,
      'longitude': longitude,
    };
  }

  factory FarmModel.fromMap(Map<String, dynamic> map, {String? docId}) {
    final rawPlanted = map['plantedCrops'] as List?;
    final planted = rawPlanted != null
        ? rawPlanted.map((item) => PlantedCropModel.fromMap(Map<String, dynamic>.from(item))).toList()
        : <PlantedCropModel>[];

    final preferredCrops = List<String>.from(map['preferredCrops'] ?? []);

    // Auto-heal: Ensure all preferred crops exist in planted crops in-memory
    for (var preferredCrop in preferredCrops) {
      final exists = planted.any((c) => c.cropName.toLowerCase() == preferredCrop.toLowerCase());
      if (!exists) {
        planted.add(PlantedCropModel(
          cropName: preferredCrop,
          plantedDate: DateTime.now().subtract(const Duration(days: 1)), // default to yesterday
        ));
      }
    }

    return FarmModel(
      id: docId,
      ownerId: map['ownerId'] ?? '',
      name: map['name'] ?? 'My Field',
      state: map['state'] ?? '',
      district: map['district'] ?? '',
      village: map['village'] ?? '',
      soilType: map['soilType'] ?? '',
      landArea: (map['landArea'] ?? 0.0).toDouble(),
      waterAvailability: map['waterAvailability'] ?? 'Medium',
      preferredCrops: preferredCrops,
      plantedCrops: planted,
      updatedAt: DateTime.parse(map['updatedAt'] ?? DateTime.now().toIso8601String()),
      latitude: (map['latitude'] as num?)?.toDouble(),
      longitude: (map['longitude'] as num?)?.toDouble(),
    );
  }
}
