import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../config/api_config.dart';
import '../../features/weather/data/models/weather_model.dart';
import '../services/location_service.dart';
import '../services/firestore_service.dart';

class _CachedWeatherEntry {
  final WeatherModel weather;
  final DateTime timestamp;
  _CachedWeatherEntry(this.weather, this.timestamp);
}

class WeatherRepository {
  static final WeatherRepository _instance = WeatherRepository._internal();
  factory WeatherRepository() => _instance;
  WeatherRepository._internal();

  final _firestoreService = FirestoreService();
  static final Map<String, _CachedWeatherEntry> _inMemoryCache = {};

  static WeatherModel? getLatestCachedWeather() {
    if (_inMemoryCache.isEmpty) return null;
    _CachedWeatherEntry? freshest;
    for (final entry in _inMemoryCache.values) {
      if (freshest == null || entry.timestamp.isAfter(freshest.timestamp)) {
        freshest = entry;
      }
    }
    return freshest?.weather;
  }

  Future<WeatherModel> getWeather(double lat, double lon, {String lang = 'en', String? farmName}) async {
    final String cacheKey = 'cached_weather_${lat.toStringAsFixed(2)}_${lon.toStringAsFixed(2)}';
    final String memKey = '${lat.toStringAsFixed(2)}_${lon.toStringAsFixed(2)}';

    // 1. Check in-memory cache
    if (_inMemoryCache.containsKey(memKey)) {
      final entry = _inMemoryCache[memKey]!;
      final age = DateTime.now().difference(entry.timestamp);
      if (age.inMinutes < 30) {
        debugPrint('[WeatherRepository] In-memory cache HIT. Returning cached weather.');
        return entry.weather;
      }
    }

    // 2. Check SharedPreferences cache
    SharedPreferences? prefs;
    String? cachedStr;
    try {
      prefs = await SharedPreferences.getInstance();
      cachedStr = prefs.getString(cacheKey);
      if (cachedStr != null) {
        final cachedObj = json.decode(cachedStr);
        final timestamp = cachedObj['timestamp'] as int;
        final data = cachedObj['data'] as Map<String, dynamic>;
        final age = DateTime.now().millisecondsSinceEpoch - timestamp;
        if (age < 30 * 60 * 1000) {
          debugPrint('[WeatherRepository] SharedPreferences cache HIT. Returning cached weather.');
          final weather = WeatherModel.fromJson(data);
          _inMemoryCache[memKey] = _CachedWeatherEntry(weather, DateTime.fromMillisecondsSinceEpoch(timestamp));
          return weather;
        }
      }
    } catch (e) {
      debugPrint('[WeatherRepository] SharedPreferences cache read error: $e');
    }

    // 3. Query Backend API
    try {
      debugPrint('[WeatherRepository] API request started via Backend Proxy');
      final token = await FirebaseAuth.instance.currentUser?.getIdToken();
      final url = '${ApiConfig.customAiBackendUrl}/api/v1/weather?lat=$lat&lon=$lon&lang=$lang';

      final response = await http.get(
        Uri.parse(url),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          if (token != null) 'Authorization': 'Bearer $token',
        },
      ).timeout(const Duration(seconds: 45));

      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        final weather = WeatherModel.fromJson(data);
        debugPrint('[WeatherRepository] Successfully fetched and parsed weather from backend.');

        // Cache to Firestore in background
        _firestoreService.addData(
          collectionPath: 'weather_reports',
          data: {
            'lat': lat,
            'lon': lon,
            'current_data': data,
            'timestamp': DateTime.now().toIso8601String(),
          },
        ).then((_) => null, onError: (e) {
          debugPrint('[WeatherRepository] Firestore audit cache error: $e');
        });

        // Cache locally to SharedPreferences
        if (prefs != null) {
          try {
            final cacheData = {
              'timestamp': DateTime.now().millisecondsSinceEpoch,
              'data': weather.toJson(),
            };
            await prefs.setString(cacheKey, json.encode(cacheData));
          } catch (e) {
            debugPrint('[WeatherRepository] SharedPreferences cache write error: $e');
          }
        }

        _inMemoryCache[memKey] = _CachedWeatherEntry(weather, DateTime.now());
        return weather;
      } else {
        throw Exception('Backend returned error status code: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('[WeatherRepository] Error querying backend weather: $e');

      // Direct real-data fallback via Open-Meteo (no API key required)
      try {
        final liveWeather = await _fetchOpenMeteoWeather(lat, lon, farmName: farmName);
        if (prefs != null) {
          try {
            final cacheData = {
              'timestamp': DateTime.now().millisecondsSinceEpoch,
              'data': liveWeather.toJson(),
            };
            await prefs.setString(cacheKey, json.encode(cacheData));
          } catch (_) {}
        }
        _inMemoryCache[memKey] = _CachedWeatherEntry(liveWeather, DateTime.now());
        return liveWeather;
      } catch (omErr) {
        debugPrint('[WeatherRepository] Open-Meteo fallback error: $omErr');
      }

      if (cachedStr != null) {
        try {
          final cachedObj = json.decode(cachedStr);
          final data = cachedObj['data'] as Map<String, dynamic>;
          debugPrint('[WeatherRepository] API request failed, falling back to SharedPreferences cache.');
          final weather = WeatherModel.fromJson(data);
          _inMemoryCache[memKey] = _CachedWeatherEntry(weather, DateTime.fromMillisecondsSinceEpoch(cachedObj['timestamp'] as int));
          return weather;
        } catch (ex) {
          debugPrint('[WeatherRepository] Failed SharedPreferences cache fallback: $ex');
        }
      }
      if (_inMemoryCache.containsKey(memKey)) {
        debugPrint('[WeatherRepository] Failed, falling back to expired in-memory cache.');
        return _inMemoryCache[memKey]!.weather;
      }
      final latest = getLatestCachedWeather();
      if (latest != null) {
        debugPrint('[WeatherRepository] Failed completely, falling back to latest cached weather.');
        return latest;
      }
      throw Exception('Weather service unavailable');
    }
  }

  Future<WeatherModel> _fetchOpenMeteoWeather(double lat, double lon, {String? farmName}) async {
    final uri = Uri.parse(
      'https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon'
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code'
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,'
      'relative_humidity_2m_mean,wind_speed_10m_max'
      '&wind_speed_unit=kmh&timezone=auto&forecast_days=7',
    );
    final resp = await http.get(uri).timeout(const Duration(seconds: 12));
    if (resp.statusCode != 200) {
      throw Exception('Open-Meteo returned status ${resp.statusCode}');
    }
    final om = json.decode(resp.body) as Map<String, dynamic>;
    final current = Map<String, dynamic>.from(om['current'] ?? {});
    final daily = Map<String, dynamic>.from(om['daily'] ?? {});

    final currCode = (current['weather_code'] as num?)?.toInt() ?? 0;
    final currMeta = _wmoToOwm(currCode);
    final currTemp = (current['temperature_2m'] as num?)?.toDouble() ?? 0.0;
    final currHum = (current['relative_humidity_2m'] as num?)?.toDouble() ?? 0.0;
    final currWind = (current['wind_speed_10m'] as num?)?.toDouble() ?? 0.0;

    final times = List<dynamic>.from(daily['time'] ?? []);
    final codes = List<dynamic>.from(daily['weather_code'] ?? []);
    final tMaxs = List<dynamic>.from(daily['temperature_2m_max'] ?? []);
    final tMins = List<dynamic>.from(daily['temperature_2m_min'] ?? []);
    final pops = List<dynamic>.from(daily['precipitation_probability_max'] ?? []);
    final hums = List<dynamic>.from(daily['relative_humidity_2m_mean'] ?? []);
    final winds = List<dynamic>.from(daily['wind_speed_10m_max'] ?? []);

    final List<Map<String, dynamic>> forecastList = [];
    for (int i = 0; i < times.length; i++) {
      final dateParsed = DateTime.tryParse(times[i].toString()) ?? DateTime.now().add(Duration(days: i));
      final dtSec = DateTime(dateParsed.year, dateParsed.month, dateParsed.day, 12).millisecondsSinceEpoch ~/ 1000;
      final dCode = (i < codes.length ? (codes[i] as num?)?.toInt() : null) ?? currCode;
      final dMeta = _wmoToOwm(dCode);
      final dMin = (i < tMins.length ? (tMins[i] as num?)?.toDouble() : null) ?? currTemp;
      final dMax = (i < tMaxs.length ? (tMaxs[i] as num?)?.toDouble() : null) ?? currTemp;
      final dPop = ((i < pops.length ? (pops[i] as num?)?.toDouble() : null) ?? 0.0) / 100.0;
      final dHum = (i < hums.length ? (hums[i] as num?)?.toDouble() : null) ?? currHum;
      final dWind = (i < winds.length ? (winds[i] as num?)?.toDouble() : null) ?? currWind;

      forecastList.add({
        'dt': dtSec,
        'main': {
          'temp': ((dMin + dMax) / 2.0),
          'temp_min': dMin,
          'temp_max': dMax,
          'humidity': dHum,
        },
        'wind': {'speed': dWind},
        'weather': [
          {'main': dMeta[0], 'icon': dMeta[1], 'description': dMeta[2]},
        ],
        'pop': dPop,
      });
    }

    final currPop = forecastList.isNotEmpty ? (forecastList.first['pop'] as num).toDouble() : 0.0;
    final currentPayload = {
      'main': {
        'temp': currTemp,
        'humidity': currHum,
        'temp_min': forecastList.isNotEmpty ? forecastList.first['main']['temp_min'] : currTemp,
        'temp_max': forecastList.isNotEmpty ? forecastList.first['main']['temp_max'] : currTemp,
      },
      'wind': {'speed': currWind},
      'weather': [
        {'main': currMeta[0], 'icon': currMeta[1], 'description': currMeta[2]},
      ],
      'pop': currPop,
      'name': (farmName != null && farmName.isNotEmpty)
          ? farmName
          : '${lat.toStringAsFixed(2)}, ${lon.toStringAsFixed(2)}',
    };

    return WeatherModel.fromJson(currentPayload, forecastList);
  }

  List<String> _wmoToOwm(int code) {
    if (code == 0) return const ['Clear', '01d', 'clear sky'];
    if (code == 1 || code == 2) return const ['Clouds', '02d', 'partly cloudy'];
    if (code == 3) return const ['Clouds', '04d', 'overcast clouds'];
    if (code == 45 || code == 48) return const ['Mist', '50d', 'fog'];
    if (code >= 51 && code <= 57) return const ['Drizzle', '09d', 'light drizzle'];
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return const ['Rain', '10d', 'rain'];
    if ((code >= 71 && code <= 77) || code == 85 || code == 86) return const ['Snow', '13d', 'snow'];
    if (code >= 95 && code <= 99) return const ['Thunderstorm', '11d', 'thunderstorm'];
    return const ['Clouds', '03d', 'scattered clouds'];
  }

  Future<WeatherModel> getWeatherForLocation(String village, String district, String state, {String lang = 'en', String? farmName}) async {
    final String locationKey = '$village|$district|$state';

    // 1. Check in-memory cache
    if (_inMemoryCache.containsKey(locationKey)) {
      final entry = _inMemoryCache[locationKey]!;
      final age = DateTime.now().difference(entry.timestamp);
      if (age.inMinutes < 30) {
        debugPrint('[WeatherRepository] In-memory cache HIT for location: $locationKey.');
        return entry.weather;
      }
    }

    try {
      debugPrint('[WeatherRepository] Resolving coordinates for location: $village, $district, $state');
      final locationService = LocationService();
      final coords = await locationService.getLatLngFromAddress(village, district, state);
      
      if (coords != null) {
        final lat = coords['latitude']!;
        final lon = coords['longitude']!;
        final weather = await getWeather(lat, lon, lang: lang, farmName: farmName);
        _inMemoryCache[locationKey] = _CachedWeatherEntry(weather, DateTime.now());
        return weather;
      } else {
        throw Exception('Could not resolve farm coordinates for $village, $district, $state');
      }
    } catch (e) {
      if (_inMemoryCache.containsKey(locationKey)) {
        debugPrint('[WeatherRepository] Exception occurred, using expired in-memory cache.');
        return _inMemoryCache[locationKey]!.weather;
      }
      rethrow;
    }
  }
}
