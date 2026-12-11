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
            timeout: Duration(seconds: attempt == 0 ? 18 : 20),
          );
          if (response.statusCode == 200) break;
          if (response.statusCode == 401 && FirebaseAuth.instance.currentUser != null && attempt == 0) {
            debugPrint('[MarketRepository] HTTP 401 on live market prices; refreshing Firebase token and retrying.');
            continue;
          }
          break;
        } on TimeoutException catch (te) {
          debugPrint('[MarketRepository] Timeout on Render proxy (${attempt + 1}): $te');
          if (attempt == 0 && (ApiConfig.mandiApiKey.isEmpty || ApiConfig.mandiApiKey == 'YOUR_MANDI_API_KEY')) {
            continue;
          }
          break;
        }
      }
      if (response != null && response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['isFallback'] != true && data['source'] != 'LOCAL_CACHE') {
          isFallbackActive = false;
          final lastUpdatedStr = data['lastUpdated'];
          lastUpdated = lastUpdatedStr != null
              ? (DateTime.tryParse(lastUpdatedStr.toString()) ?? DateTime.now())
              : DateTime.now();

          final List<dynamic> records = data['records'] ?? [];
          if (records.isNotEmpty) {
            return parseLiveMarketRecords(
              records,
              preferredState: preferredState,
              preferredDistrict: preferredDistrict,
              preferredCrops: preferredCrops,
            );
          }
        }
      }

      // If Render proxy is unreachable or blocked from US datacenter IPs, query live OGD AGMARKNET API directly
      return await _fetchDirectLiveOgdPrices(
        preferredCrops: preferredCrops,
        preferredState: preferredState,
        preferredDistrict: preferredDistrict,
      );
    } catch (e) {
      if (kDebugMode) {
        print('[MarketRepository] Exception during live fetch: $e');
      }
      return await _fetchDirectLiveOgdPrices(
        preferredCrops: preferredCrops,
        preferredState: preferredState,
        preferredDistrict: preferredDistrict,
      );
    }
  }

  Future<String?> _resolveLiveOgdApiKey() async {
    if (ApiConfig.mandiApiKey.isNotEmpty &&
        ApiConfig.mandiApiKey != 'YOUR_MANDI_API_KEY') {
      return ApiConfig.mandiApiKey;
    }
    try {
      final configUri = Uri.parse('${ApiConfig.customAiBackendUrl}/api/v1/market/live-config');
      for (int attempt = 0; attempt < 2; attempt++) {
        final resp = await _sendLiveMarketRequest(
          configUri,
          forceRefreshToken: attempt > 0,
          timeout: const Duration(seconds: 20),
        );
        if (resp.statusCode == 200) {
          final body = jsonDecode(resp.body);
          final key = body['apiKey']?.toString().trim();
          if (key != null && key.isNotEmpty) return key;
        }
        if (resp.statusCode != 401 || FirebaseAuth.instance.currentUser == null) break;
      }
    } catch (e) {
      debugPrint('[MarketRepository] Failed to fetch live OGD config: $e');
    }
    return null;
  }

  Future<List<MarketPrice>?> _fetchDirectLiveOgdPrices({
    List<String>? preferredCrops,
    String? preferredState,
    String? preferredDistrict,
  }) async {
    try {
      final apiKey = await _resolveLiveOgdApiKey();
      if (apiKey == null || apiKey.isEmpty) return null;

      final headers = <String, String>{
        'Accept': 'application/json',
        if (!kIsWeb)
          'User-Agent':
              'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      };

      const secondaryUrl =
          'https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24';
      final List<Map<String, String>> queries = [];
      final stateTrim = preferredState?.trim() ?? '';
      final districtTrim = preferredDistrict?.trim() ?? '';
      if (districtTrim.isNotEmpty) {
        queries.add({
          'filters[district]': districtTrim,
          if (stateTrim.isNotEmpty) 'filters[state.keyword]': stateTrim,
        });
      }
      if (stateTrim.isNotEmpty) {
        queries.add({'filters[state.keyword]': stateTrim});
      }
      if (preferredCrops != null) {
        for (final crop in preferredCrops.take(2)) {
          final norm = normalizeCrop(crop);
          if (norm.isNotEmpty) {
            queries.add({
              'filters[commodity]': norm,
              if (stateTrim.isNotEmpty) 'filters[state.keyword]': stateTrim,
            });
          }
        }
      }
      queries.add({});

      Future<List<dynamic>> queryEndpoint(String baseUrl, Map<String, String> q) async {
        try {
          final uri = Uri.parse(baseUrl).replace(queryParameters: {
            'api-key': apiKey,
            'format': 'json',
            'limit': '25',
            ...q,
          });
          final resp = await http.get(uri, headers: headers).timeout(const Duration(seconds: 16));
          if (resp.statusCode == 200) {
            final data = jsonDecode(resp.body);
            final recs = data['records'];
            if (recs is List && recs.isNotEmpty) {
              return recs;
            }
          }
        } catch (e) {
          debugPrint('[MarketRepository] Direct OGD query failed ($baseUrl): $e');
        }
        return const [];
      }

      final List<dynamic> combined = [];
      for (final baseUrl in [ApiConfig.mandiApiBaseUrl, secondaryUrl]) {
        final batches = await Future.wait(queries.map((q) => queryEndpoint(baseUrl, q)));
        for (final batch in batches) {
          combined.addAll(batch);
        }
        if (combined.isNotEmpty) break;
      }

      if (combined.isEmpty) return null;
      isFallbackActive = false;
      lastUpdated = DateTime.now();
      return parseLiveMarketRecords(
        combined,
        preferredState: preferredState,
        preferredDistrict: preferredDistrict,
        preferredCrops: preferredCrops,
      );
    } catch (e) {
      debugPrint('[MarketRepository] Direct live OGD fallback failed: $e');
      return null;
    }
  }

  /// Parse, deduplicate, prioritize by farm location/crops, and mark best prices.
  @visibleForTesting
  List<MarketPrice> parseLiveMarketRecords(
    List<dynamic> records, {
    String? preferredState,
    String? preferredDistrict,
    List<String>? preferredCrops,
  }) {
    final Set<String> seen = {};
    final List<MarketPrice> fetchedPrices = [];
    for (final record in records) {
      if (record is! Map) continue;
      final commodity = (record['commodity'] ?? record['Commodity'])?.toString() ?? 'Unknown';
      final market = (record['market'] ?? record['Market'])?.toString() ?? 'Unknown Market';
      final district = (record['district'] ?? record['District'])?.toString() ?? '';
      final state = (record['state'] ?? record['State'])?.toString() ?? '';
      final dedupKey = '${commodity.toLowerCase()}|${market.toLowerCase()}|${district.toLowerCase()}';
      if (!seen.add(dedupKey)) continue;

      final double modalPrice = double.tryParse((record['modal_price'] ?? record['Modal_Price']).toString()) ?? 0.0;
      final double minPrice = double.tryParse((record['min_price'] ?? record['Min_Price']).toString()) ?? 0.0;
      final double maxPrice = double.tryParse((record['max_price'] ?? record['Max_Price']).toString()) ?? 0.0;
      if (modalPrice <= 0 && minPrice <= 0 && maxPrice <= 0) continue;

      final rawHistory = record['historical_prices'];
      final List<double> parsedHistory = rawHistory is List
          ? rawHistory.map((e) => double.tryParse(e.toString()) ?? modalPrice).toList()
          : const [];

      fetchedPrices.add(MarketPrice(
        id: record['id']?.toString() ?? UniqueKey().toString(),
        marketName: market,
        location: '$district, $state',
        cropName: commodity,
        modalPrice: modalPrice > 0 ? modalPrice : (maxPrice > 0 ? maxPrice : minPrice),
        minPrice: minPrice,
        maxPrice: maxPrice,
        trendPercentage: (modalPrice - minPrice) / (minPrice == 0 ? 1 : minPrice) * 10,
        distance: double.tryParse((record['distance'] ?? record['distance_km'] ?? 0).toString()) ?? 0.0,
        updatedTime: _parseArrivalDate((record['arrival_date'] ?? record['Arrival_Date'])?.toString()) ?? DateTime.now(),
        category: _inferCategory(commodity),
        cropIcon: _inferIcon(commodity),
        aiAdvice: record['ai_advice']?.toString() ?? 'Live AGMARKNET mandi pricing near your farm location.',
        bestTimeToSell: 'Consult Local APMC',
        weatherImpact: 'Neutral',
        historicalPrices: parsedHistory,
        isAiEstimate: false,
      ));
    }

    final districtLow = (preferredDistrict ?? '').trim().toLowerCase();
    final stateLow = (preferredState ?? '').trim().toLowerCase();
    final cropNorms = (preferredCrops ?? const <String>[])
        .map((c) => normalizeCrop(c).toLowerCase())
        .toSet();

    fetchedPrices.sort((a, b) {
      int score(MarketPrice p) {
        final loc = p.location.toLowerCase();
        final crop = normalizeCrop(p.cropName).toLowerCase();
        int s = 0;
        if (districtLow.isNotEmpty && loc.contains(districtLow)) s -= 100;
        if (stateLow.isNotEmpty && loc.contains(stateLow)) s -= 50;
        if (cropNorms.contains(crop)) s -= 25;
        return s;
      }

      final cmp = score(a).compareTo(score(b));
      if (cmp != 0) return cmp;
      return a.distance.compareTo(b.distance);
    });

    return _processBestPrices(fetchedPrices);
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
