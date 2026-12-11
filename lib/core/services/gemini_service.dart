import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';
import '../config/api_config.dart';
import '../models/farm_model.dart';
import '../../features/weather/data/models/weather_model.dart';
import '../repositories/recommendation_repository.dart';

class GeminiService {
  final FarmModel? selectedFarm;
  final String languageCode;
  final WeatherModel? weather;

  GeminiService({this.selectedFarm, this.languageCode = 'en', this.weather});

  static Future<Map<String, String>> _getHeaders() async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Future<String> generateRecommendationReasoning({
    required String cropName,
    required FarmModel farm,
    required WeatherModel weather,
    required String marketTrend,
  }) async {
    return RecommendationRepository().getRecommendationReasoning(
      cropName: cropName,
      farm: farm,
      weather: weather,
      marketTrend: marketTrend,
      languageCode: languageCode,
    );
  }

  Future<String> generateDynamicRecommendations({
    required FarmModel farm,
    required WeatherModel weather,
    required List<String> availableMarketCrops,
  }) async {
    final recs = await RecommendationRepository().getRecommendations(
      farm: farm,
      weather: weather,
      languageCode: languageCode,
    );
    
    final jsonList = recs.map((r) => {
      'cropName': r.cropName,
      'marketDemand': r.marketDemand,
      'expectedProfit': r.expectedProfit,
      'growthPeriod': r.growthPeriod,
      'matchReason': r.matchReason,
      'suitabilityScore': r.suitabilityScore,
    }).toList();
    
    return jsonEncode(jsonList);
  }

  static Future<String?> checkCropSuitability(String cropName, FarmModel farm) async {
    try {
      final response = await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/advisory/suitability'),
        headers: await _getHeaders(),
        body: jsonEncode({
          'cropName': cropName,
          'farm': {
            'id': farm.id,
            'ownerId': farm.ownerId,
            'name': farm.name,
            'location': '${farm.village}, ${farm.district}, ${farm.state}',
            'soilType': farm.soilType,
            'waterAvailability': farm.waterAvailability,
            'landArea': farm.landArea,
            'plantedCrops': farm.plantedCrops.map((c) => c.cropName).toList(),
          },
        }),
      ).timeout(const Duration(seconds: 60));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['suitable'] == true) {
          return null;
        }
        return data['reason'];
      }
    } catch (e) {
      if (kDebugMode) print('Error in checkCropSuitability: $e');
    }
    return null;
  }

  static Future<Map<String, dynamic>?> validateCropSuitability(String cropName, String farmId, {FarmModel? farm}) async {
    try {
      final response = await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/crops/validate-before-planting'),
        headers: await _getHeaders(),
        body: jsonEncode({
          'farmId': farmId,
          'cropName': cropName,
          if (farm != null)
            'farm': {
              'id': farm.id,
              'ownerId': farm.ownerId,
              'name': farm.name,
              'location': '${farm.village}, ${farm.district}, ${farm.state}',
              'district': farm.district,
              'state': farm.state,
              'soilType': farm.soilType,
              'waterAvailability': farm.waterAvailability,
              'landArea': farm.landArea,
              'plantedCrops': farm.plantedCrops.map((c) => c.cropName).toList(),
            },
        }),
      ).timeout(const Duration(seconds: 60));

      if (response.statusCode == 200) {
        return jsonDecode(response.body) as Map<String, dynamic>;
      }
    } catch (e) {
      if (kDebugMode) print('Error in validateCropSuitability: $e');
    }
    return null;
  }

  static Future<void> logSuitabilityAudit(
    String farmId,
    String cropName,
    double score,
    String reasons,
    bool ignoredWarning,
  ) async {
    try {
      await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/crops/audit-log'),
        headers: await _getHeaders(),
        body: jsonEncode({
          'farmId': farmId,
          'cropName': cropName,
          'suitabilityScore': score,
          'reasons': reasons,
          'ignoredWarning': ignoredWarning,
        }),
      ).timeout(const Duration(seconds: 30));
    } catch (e) {
      if (kDebugMode) print('Error in logSuitabilityAudit: $e');
    }
  }
}
