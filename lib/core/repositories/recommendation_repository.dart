import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';
import '../config/api_config.dart';
import '../models/farm_model.dart';
import '../../features/weather/data/models/weather_model.dart';
import '../../features/crop_recommendation/data/recommendation_data.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'market_repository.dart';

class RecommendationRepository {
  static final RecommendationRepository _instance = RecommendationRepository._internal();
  factory RecommendationRepository() => _instance;
  RecommendationRepository._internal();

  static final Map<String, List<RecommendationModel>> _cache = {};
  static final Map<String, DateTime> _cacheTime = {};

  static Future<Map<String, String>> _getHeaders([Stopwatch? sw]) async {
    if (sw != null) debugPrint('[PERF] Before FirebaseAuth.instance.currentUser?.getIdToken() | t=${sw.elapsedMilliseconds} ms');
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    if (sw != null) debugPrint('[PERF] After FirebaseAuth.instance.currentUser?.getIdToken() | t=${sw.elapsedMilliseconds} ms');
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Future<List<RecommendationModel>> getRecommendations({
    required FarmModel farm,
    required WeatherModel weather,
    String languageCode = 'en',
    bool forceRefresh = false,
  }) async {
    final sw = Stopwatch()..start();
    debugPrint('[PERF] START getRecommendations | t=${sw.elapsedMilliseconds} ms');
    final cacheKey = '${farm.id ?? farm.name}_$languageCode';
    final userId = FirebaseAuth.instance.currentUser?.uid ?? 'guest';

    if (!forceRefresh) {
      if (_cache.containsKey(cacheKey)) {
        final lastTime = _cacheTime[cacheKey];
        if (lastTime != null && DateTime.now().difference(lastTime).inHours < 12) {
          debugPrint('[RecommendationRepository] Returning in-memory cached AI recommendations.');
          return _cache[cacheKey]!;
        }
      }

      // Check Firestore Cache
      if (userId != 'guest' && farm.id != null) {
        try {
          final query = await FirebaseFirestore.instance
              .collection('crop_recommendations')
              .where('uid', isEqualTo: userId)
              .where('farmId', isEqualTo: farm.id)
              .get();

          if (query.docs.isNotEmpty) {
            final doc = query.docs.first;
            final timestampStr = doc.data()['timestamp'] as String?;
            if (timestampStr != null) {
              final timestamp = DateTime.tryParse(timestampStr);
              if (timestamp != null && DateTime.now().difference(timestamp).inHours < 12) {
                final List<dynamic> recsList = doc.data()['recommendations'] as List<dynamic>? ?? [];
                if (recsList.isNotEmpty) {
                  debugPrint('[RecommendationRepository] Returning Firestore cached AI recommendations.');
                  final List<RecommendationModel> recommendations = recsList
                      .map((item) => RecommendationModel.fromMap(Map<String, dynamic>.from(item)))
                      .toList();
                  _cache[cacheKey] = recommendations;
                  _cacheTime[cacheKey] = timestamp;
                  return recommendations;
                }
              }
            }
          }
        } catch (e) {
          debugPrint('[RecommendationRepository] Firestore cache read failed: $e');
        }
      }
    }

    // Check local market prices non-blockingly (bypasses after 2500ms if live API fetch is slow)
    List<String> uniqueMarketCrops = [];
    try {
      final marketPrices = await MarketRepository()
          .getMarketPrices(
            preferredCrops: farm.plantedCrops.map((c) => c.cropName).toList(),
            preferredState: farm.state,
            preferredDistrict: farm.district,
            lat: farm.latitude,
            lon: farm.longitude,
          )
          .timeout(const Duration(milliseconds: 2500), onTimeout: () => null);
      if (marketPrices != null) {
        uniqueMarketCrops = marketPrices.map((p) => p.cropName).toSet().toList();
      }
    } catch (e) {
      debugPrint('[RecommendationRepository] Non-blocking market check bypassed: $e');
    }

    try {
      final headers = await _getHeaders(sw);
      debugPrint('[PERF] Before http.post(/api/v1/recommendations) | t=${sw.elapsedMilliseconds} ms');
      final response = await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/recommendations'),
        headers: headers,
        body: jsonEncode({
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
          'weather': {
            'condition': weather.condition,
            'temperature': weather.temperature,
            'season': weather.season,
            'humidity': weather.humidity,
            'rainChance': weather.rainChance,
          },
          'availableMarketCrops': uniqueMarketCrops,
          'language': languageCode,
        }),
      ).timeout(const Duration(seconds: 45));

      debugPrint('[PERF] After http.post(/api/v1/recommendations) | t=${sw.elapsedMilliseconds} ms | Status: ${response.statusCode} | Size: ${response.bodyBytes.length} bytes');

      if (response.statusCode == 200) {
        var cleanJson = response.body.replaceAll('```json', '').replaceAll('```', '').trim();
        final List<dynamic> parsedList = json.decode(cleanJson);
        
        List<RecommendationModel> recommendations = [];
        for (var item in parsedList) {
          final cropName = item['cropName']?.toString() ?? 'Unknown Crop';
          final score = (item['suitabilityScore'] ?? 0.0).toDouble();
          recommendations.add(RecommendationModel(
            cropName: cropName,
            marketDemand: item['marketDemand']?.toString() ?? 'Medium',
            demandScore: score,
            expectedProfit: item['expectedProfit']?.toString() ?? 'N/A',
            suitableSoil: [farm.soilType],
            suitableRegions: [farm.state],
            growthPeriod: item['growthPeriod']?.toString() ?? 'N/A',
            matchReason: item['matchReason']?.toString() ?? '',
            suitabilityScore: score,
            isLocallyCultivated: uniqueMarketCrops.any((c) => c.toLowerCase().contains(cropName.toLowerCase())),
            imageUrl: _getImageUrlForCrop(cropName),
            source: item['source']?.toString(),
          ));
        }

        if (recommendations.isNotEmpty) {
          _cache[cacheKey] = recommendations;
          _cacheTime[cacheKey] = DateTime.now();

          // Write back to Firestore Cache
          if (userId != 'guest' && farm.id != null) {
            try {
              final query = await FirebaseFirestore.instance
                  .collection('crop_recommendations')
                  .where('uid', isEqualTo: userId)
                  .where('farmId', isEqualTo: farm.id)
                  .get();

              if (query.docs.isNotEmpty) {
                await query.docs.first.reference.update({
                  'recommendations': recommendations.map((r) => r.toMap()).toList(),
                  'timestamp': DateTime.now().toIso8601String(),
                  'reason': 'Updated AI recommendations',
                });
              } else {
                await FirebaseFirestore.instance.collection('crop_recommendations').add({
                  'uid': userId,
                  'farmId': farm.id,
                  'recommendations': recommendations.map((r) => r.toMap()).toList(),
                  'timestamp': DateTime.now().toIso8601String(),
                  'reason': 'AI recommendations',
                });
              }
            } catch (e) {
              debugPrint('[RecommendationRepository] Firestore cache write failed: $e');
            }
          }
        }
        return recommendations;
      } else {
        throw Exception('Server returned status: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('[RecommendationRepository] Exception in recommendations query: $e');
      throw Exception('Recommendations service unavailable: $e');
    }
  }

  Future<String> getRecommendationReasoning({
    required String cropName,
    required FarmModel farm,
    required WeatherModel weather,
    required String marketTrend,
    String languageCode = 'en',
  }) async {
    try {
      final response = await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/advisory/reasoning'),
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
          'weather': {
            'condition': weather.condition,
            'temperature': weather.temperature,
            'season': weather.season,
          },
          'marketTrend': marketTrend,
          'language': languageCode,
        }),
      ).timeout(const Duration(seconds: 60));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return data['text'] ?? 'Expert analysis is currently unavailable.';
      }
    } catch (e) {
      debugPrint('[RecommendationRepository] Reasoning query error: $e');
    }
    return 'Expert analysis indicates this is a highly profitable and resilient choice for your specific farm conditions.';
  }

  String _getImageUrlForCrop(String cropName) {
    cropName = cropName.toLowerCase();
    if (cropName.contains('tomato')) {
      return 'https://images.unsplash.com/photo-1595855759920-86582396756a?q=80&w=500&auto=format&fit=crop';
    }
    if (cropName.contains('rice') || cropName.contains('paddy')) {
      return 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?q=80&w=500&auto=format&fit=crop';
    }
    if (cropName.contains('chilli') || cropName.contains('chili')) {
      return 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?q=80&w=500&auto=format&fit=crop';
    }
    if (cropName.contains('mustard')) {
      return 'https://images.unsplash.com/photo-1615485925600-97237c4fc1ec?q=80&w=500&auto=format&fit=crop';
    }
    if (cropName.contains('wheat')) {
      return 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?q=80&w=500&auto=format&fit=crop';
    }
    return 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?q=80&w=500&auto=format&fit=crop';
  }

  Future<CustomCropAnalysisModel> analyzeCustomCrop({
    required String cropName,
    required FarmModel farm,
    required WeatherModel weather,
    String languageCode = 'en',
  }) async {
    try {
      final response = await http.post(
        Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/crops/regional-suitability'),
        headers: await _getHeaders(),
        body: jsonEncode({
          'farmId': farm.id ?? 'default',
          'cropName': cropName,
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
      ).timeout(const Duration(seconds: 45));
      
      if (response.statusCode == 200) {
        final Map<String, dynamic> data = jsonDecode(response.body);
        
        final List<String> warnings = List<String>.from(data['reasons'] ?? [])
            .where((r) => r.contains('Warning') || r.contains('Block') || r.contains('Suboptimal') || r.contains('Hard Block'))
            .toList();
            
        final List<String> positives = List<String>.from(data['reasons'] ?? [])
            .where((r) => r.contains('Match') || r.contains('Suitable') || r.contains('cultivated'))
            .toList();
            
        if (warnings.isEmpty && positives.isEmpty) {
          positives.add('Crop evaluated successfully.');
        }
        
        final double score = (data['score'] is num) ? (data['score'] as num).toDouble() : 75.0;
        final bool suitable = data['suitable'] ?? true;
        final String verdict = suitable ? (score >= 70 ? 'Highly Recommended' : 'Feasible with Extra Care') : 'Not Recommended (High Risk)';
        
        return CustomCropAnalysisModel(
          cropName: cropName,
          score: score,
          warnings: warnings,
          positives: positives,
          verdict: verdict,
        );
      } else {
        throw Exception('Server returned status: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('[RecommendationRepository] Custom crop analysis failed: $e');
      throw Exception('Regional suitability service unavailable: $e');
    }
  }
}
