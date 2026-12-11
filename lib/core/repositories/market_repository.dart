import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:flutter/foundation.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../config/api_config.dart';
import '../../features/market/data/models/market_price.dart';

class MarketRepository {
  static final MarketRepository _instance = MarketRepository._internal();
  factory MarketRepository() => _instance;
  MarketRepository._internal();

  bool isFallbackActive = false;
  DateTime? lastUpdated;

  static String normalizeCrop(String crop) {
    String c = crop.toLowerCase().trim();
    if (c.contains('cotten') || c.contains('cotton')) return 'Cotton';
    if (c.contains('tomato') || c.contains('tamato')) return 'Tomato';
    if (c.contains('potato') || c.contains('patato')) return 'Potato';
    if (c.contains('onion')) return 'Onion';
    if (c.contains('chilli') || c.contains('chili')) return 'Green Chilli';
    if (c.contains('wheat')) return 'Wheat';
    if (c.contains('paddy') || c.contains('rice')) return 'Paddy(Dhan)(Common)';
    if (c.contains('maize') || c.contains('corn')) return 'Maize';
    if (c.contains('mango')) return 'Mango';
    if (c.contains('apple')) return 'Apple';
    return crop.substring(0, 1).toUpperCase() + crop.substring(1).toLowerCase();
  }

  Future<List<MarketPrice>?> getMarketPrices({
    List<String>? preferredCrops,
    String? preferredState,
    String? preferredDistrict,
    double? lat,
    double? lon,
    bool forceRefresh = false,
    VoidCallback? onBackgroundFetchComplete,
  }) async {
    return _fetchLiveApiPrices(preferredCrops, preferredState, preferredDistrict, lat, lon);
  }

  Future<http.Response> _sendLiveMarketRequest(
    Uri uri, {
    required bool forceRefreshToken,
    required Duration timeout,
  }) async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken(forceRefreshToken);
    final headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
    return http.get(uri, headers: headers).timeout(timeout);
  }

  Future<List<MarketPrice>?> _fetchLiveApiPrices(
    List<String>? preferredCrops,
    String? preferredState,
    String? preferredDistrict,
    double? lat,
    double? lon,
  ) async {
    final msw = Stopwatch()..start();
    try {
      final Map<String, String> queryParams = {};
      if (preferredState != null && preferredState.trim().isNotEmpty) {
        queryParams['state'] = preferredState.trim();
      }
      if (preferredDistrict != null && preferredDistrict.trim().isNotEmpty) {
        queryParams['district'] = preferredDistrict.trim();
      }
      if (preferredCrops != null && preferredCrops.isNotEmpty) {
        final cleaned = preferredCrops.map((c) => c.trim()).where((c) => c.isNotEmpty).toList();
        if (cleaned.isNotEmpty) {
          queryParams['crops'] = cleaned.join(',');
        }
      }
      if (lat != null && lon != null) {
        queryParams['lat'] = lat.toString();
        queryParams['lon'] = lon.toString();
      }

      final uri = Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/market/prices').replace(queryParameters: queryParams);
      debugPrint('[PERF] [MarketRepository] Before live http.get(/api/v1/market/prices) | t=${msw.elapsedMilliseconds} ms');

      http.Response? response;
      for (int attempt = 0; attempt < 2; attempt++) {
        try {
          response = await _sendLiveMarketRequest(
            uri,
            forceRefreshToken: attempt > 0,
            timeout: Duration(seconds: attempt == 0 ? 55 : 35),
          );
          if (response.statusCode == 200) break;
          if (response.statusCode == 401 && FirebaseAuth.instance.currentUser != null && attempt == 0) {
            debugPrint('[MarketRepository] HTTP 401 on live market prices; refreshing Firebase token and retrying.');
            continue;
          }
          if ((response.statusCode == 502 || response.statusCode == 503 || response.statusCode == 504) && attempt == 0) {
            debugPrint('[MarketRepository] HTTP ${response.statusCode} on live market prices; retrying after wake-up delay.');
            await Future.delayed(const Duration(seconds: 2));
            continue;
          }
          break;
        } on TimeoutException catch (te) {
          debugPrint('[MarketRepository] Timeout on live market prices attempt ${attempt + 1}: $te');
          if (attempt == 1) rethrow;
        }
      }
      if (response == null) return null;
      debugPrint('[PERF] [MarketRepository] After live http.get(/api/v1/market/prices) | t=${msw.elapsedMilliseconds} ms | Status: ${response.statusCode}');

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['isFallback'] == true || data['source'] == 'LOCAL_CACHE') {
          return null;
        }
        isFallbackActive = false;

        final lastUpdatedStr = data['lastUpdated'];
        if (lastUpdatedStr != null) {
          lastUpdated = DateTime.tryParse(lastUpdatedStr);
        } else {
          lastUpdated = DateTime.now();
        }

        final List<dynamic> records = data['records'] ?? [];
        if (records.isEmpty) {
          return null;
        }
        final List<MarketPrice> fetchedPrices = records.map<MarketPrice>((record) {
          double modalPrice = double.tryParse(record['modal_price'].toString()) ?? 0.0;
          double minPrice = double.tryParse(record['min_price'].toString()) ?? 0.0;
          double maxPrice = double.tryParse(record['max_price'].toString()) ?? 0.0;

          final rawHistory = record['historical_prices'];
          final List<double> parsedHistory = rawHistory is List
              ? rawHistory.map((e) => double.tryParse(e.toString()) ?? modalPrice).toList()
              : const [];

          return MarketPrice(
            id: record['id']?.toString() ?? UniqueKey().toString(),
            marketName: record['market']?.toString() ?? 'Unknown Market',
            location: "${record['district'] ?? ''}, ${record['state'] ?? ''}",
            cropName: record['commodity']?.toString() ?? 'Unknown',
            modalPrice: modalPrice,
            minPrice: minPrice,
            maxPrice: maxPrice,
            trendPercentage: (modalPrice - minPrice) / (minPrice == 0 ? 1 : minPrice) * 10,
            distance: double.tryParse((record['distance'] ?? record['distance_km'] ?? 0).toString()) ?? 0.0,
            updatedTime: _parseArrivalDate(record['arrival_date']?.toString()) ?? DateTime.now(),
            category: _inferCategory(record['commodity']?.toString() ?? ''),
            cropIcon: _inferIcon(record['commodity']?.toString() ?? ''),
            aiAdvice: record['ai_advice']?.toString() ?? 'Live AGMARKNET mandi pricing near your farm location.',
            bestTimeToSell: 'Consult Local APMC',
            weatherImpact: 'Neutral',
            historicalPrices: parsedHistory,
            isAiEstimate: false,
          );
        }).toList();

        return _processBestPrices(fetchedPrices);
      } else {
        return null;
      }
    } catch (e) {
      if (kDebugMode) {
        print('[MarketRepository] Exception during live fetch: $e');
      }
      return null;
    }
  }

  DateTime? _parseArrivalDate(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final iso = DateTime.tryParse(raw.trim());
    if (iso != null) return iso;
    final parts = raw.trim().split('/');
    if (parts.length == 3) {
      final d = int.tryParse(parts[0]);
      final m = int.tryParse(parts[1]);
      final y = int.tryParse(parts[2]);
      if (d != null && m != null && y != null) {
        return DateTime(y, m, d);
      }
    }
    return null;
  }

  String _inferCategory(String cropName) {
    final c = cropName.toLowerCase();
    if (c.contains('wheat') || c.contains('rice') || c.contains('paddy') || c.contains('jowar') || c.contains('bajra') || c.contains('maize') || c.contains('corn') || c.contains('ragi') || c.contains('millet')) {
      return 'Grains';
    }
    if (c.contains('onion') || c.contains('tomato') || c.contains('potato') || c.contains('cabbage') || c.contains('brinjal') || c.contains('chilli') || c.contains('chili') || c.contains('beans') || c.contains('gourd') || c.contains('bhindi') || c.contains('carrot') || c.contains('peas') || c.contains('cauliflower')) {
      return 'Vegetables';
    }
    if (c.contains('cotton') || c.contains('sugarcane') || c.contains('soya') || c.contains('turmeric') || c.contains('groundnut') || c.contains('mustard') || c.contains('sesame')) {
      return 'Cash Crops';
    }
    if (c.contains('apple') || c.contains('banana') || c.contains('mango') || c.contains('orange') || c.contains('grape') || c.contains('papaya') || c.contains('guava') || c.contains('pomegranate')) {
      return 'Fruits';
    }
    return 'Vegetables';
  }

  String _inferIcon(String cropName) {
    final c = cropName.toLowerCase();
    if (c.contains('wheat')) return '🌾';
    if (c.contains('rice') || c.contains('paddy')) return '🍚';
    if (c.contains('onion')) return '🧅';
    if (c.contains('tomato')) return '🍅';
    if (c.contains('potato')) return '🥔';
    if (c.contains('cotton')) return '☁️';
    if (c.contains('apple')) return '🍎';
    if (c.contains('mango')) return '🥭';
    if (c.contains('banana')) return '🍌';
    if (c.contains('papaya')) return '🍈';
    if (c.contains('guava')) return '🍏';
    if (c.contains('chilli') || c.contains('chili')) return '🌶️';
    if (c.contains('brinjal')) return '🍆';
    if (c.contains('groundnut') || c.contains('peanut')) return '🥜';
    if (c.contains('maize') || c.contains('corn')) return '🌽';
    if (c.contains('sugarcane')) return '🎋';
    return '🌱';
  }

  List<MarketPrice> _processBestPrices(List<MarketPrice> prices) {
    final Map<String, double> maxPrices = {};
    for (var p in prices) {
      if (!maxPrices.containsKey(p.cropName) || p.modalPrice > maxPrices[p.cropName]!) {
        maxPrices[p.cropName] = p.modalPrice;
      }
    }

    return prices.map((p) {
      return p.copyWith(isBestPrice: p.modalPrice == maxPrices[p.cropName]);
    }).toList();
  }
}
