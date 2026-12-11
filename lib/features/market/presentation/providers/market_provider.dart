import 'dart:async';
import 'package:flutter/material.dart';
import '../../data/models/market_price.dart';
import '../../../../core/repositories/market_repository.dart';

enum MarketSortBy { priceHigh, priceLow, distance, trend, state }

class MarketProvider extends ChangeNotifier {
  final MarketRepository _service = MarketRepository();
  
  List<MarketPrice> _allPrices = [];
  List<MarketPrice> _myCropPrices = [];
  List<MarketPrice> _otherPrices = [];
  
  bool _isLoading = false;
  bool _isServerDown = false;
  bool _isFallbackActive = false;
  DateTime? _lastUpdated;
  String _searchQuery = '';
  String _selectedCategory = 'All';
  MarketSortBy _sortBy = MarketSortBy.distance;
  
  List<String> _plantedCrops = [];
  String _farmState = '';
  String _farmDistrict = '';
  double? _farmLat;
  double? _farmLon;
  bool _hasFarmContext = false;
  Timer? _refreshTimer;

  List<MarketPrice> get myCropPrices => _myCropPrices;
  List<MarketPrice> get otherPrices => _otherPrices;
  bool get isLoading => _isLoading;
  bool get isServerDown => _isServerDown;
  bool get isFallbackActive => _isFallbackActive;
  DateTime? get lastUpdated => _lastUpdated;
  String get searchQuery => _searchQuery;
  String get selectedCategory => _selectedCategory;
  MarketSortBy get sortBy => _sortBy;
  bool get hasPlantedCrops => _plantedCrops.isNotEmpty;
  List<String> get plantedCrops => _plantedCrops;
  String get farmState => _farmState;
  String get farmDistrict => _farmDistrict;

  MarketProvider() {
    _startPeriodicRefresh();
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    super.dispose();
  }

  void updateFarmContext(
    List<String> plantedCrops,
    String farmState, {
    String farmDistrict = '',
    double? lat,
    double? lon,
  }) {
    debugPrint('Farm Context Updated! Crops: $plantedCrops, State: "$farmState", District: "$farmDistrict"');
    final changed = !_hasFarmContext ||
        _plantedCrops.join(',') != plantedCrops.join(',') ||
        _farmState != farmState ||
        _farmDistrict != farmDistrict ||
        _farmLat != lat ||
        _farmLon != lon;
    if (changed) {
      _hasFarmContext = true;
      _plantedCrops = plantedCrops;
      _farmState = farmState;
      _farmDistrict = farmDistrict;
      _farmLat = lat;
      _farmLon = lon;
      fetchPrices(forceRefresh: true);
    } else {
      _applyFilters();
      notifyListeners();
    }
  }

  void _startPeriodicRefresh() {
    _refreshTimer = Timer.periodic(const Duration(minutes: 30), (timer) {
      fetchPrices(forceRefresh: true);
    });
  }

  int _activeFetchId = 0;

  Future<void> fetchPrices({bool forceRefresh = true}) async {
    final currentFetchId = ++_activeFetchId;
    _isLoading = true;
    notifyListeners();

    try {
      final newPrices = await _service.getMarketPrices(
        preferredCrops: _plantedCrops,
        preferredState: _farmState,
        preferredDistrict: _farmDistrict,
        lat: _farmLat,
        lon: _farmLon,
        forceRefresh: true,
      );

      if (currentFetchId == _activeFetchId) {
        if (newPrices == null || newPrices.isEmpty) {
          _isServerDown = true;
          _isFallbackActive = false;
          _allPrices = [];
          _myCropPrices = [];
          _otherPrices = [];
        } else {
          _isServerDown = false;
          _isFallbackActive = false;
          _lastUpdated = _service.lastUpdated ?? DateTime.now();
          _allPrices = newPrices;
          _applyFilters();
        }
      }
    } catch (e) {
      debugPrint('Error fetching live market prices: $e');
      if (currentFetchId == _activeFetchId) {
        _isServerDown = true;
        _isFallbackActive = false;
        _allPrices = [];
        _myCropPrices = [];
        _otherPrices = [];
      }
    } finally {
      if (currentFetchId == _activeFetchId) {
        _isLoading = false;
        notifyListeners();
      }
    }
  }

  void setSearchQuery(String query) {
    _searchQuery = query;
    _applyFilters();
    notifyListeners();
  }

  void setCategory(String category) {
    _selectedCategory = category;
    _applyFilters();
    notifyListeners();
  }

  void setSortBy(MarketSortBy sortBy) {
    _sortBy = sortBy;
    _applyFilters();
    notifyListeners();
  }

  void _applyFilters() {
    List<MarketPrice> filtered = _allPrices.where((price) {
      final matchesSearch = price.cropName.toLowerCase().contains(_searchQuery.toLowerCase()) ||
          price.marketName.toLowerCase().contains(_searchQuery.toLowerCase());
      
      final matchesCategory = _selectedCategory == 'All' || 
          price.category.toLowerCase().contains(_selectedCategory.toLowerCase().replaceAll(' ', '_'));

      return matchesSearch && matchesCategory;
    }).toList();

    // Apply Sorting
    switch (_sortBy) {
      case MarketSortBy.priceHigh:
        filtered.sort((a, b) => b.modalPrice.compareTo(a.modalPrice));
        break;
      case MarketSortBy.priceLow:
        filtered.sort((a, b) => a.modalPrice.compareTo(b.modalPrice));
        break;
      case MarketSortBy.distance:
        filtered.sort((a, b) {
          final aInDist = _farmDistrict.isNotEmpty && a.location.toLowerCase().contains(_farmDistrict.toLowerCase());
          final bInDist = _farmDistrict.isNotEmpty && b.location.toLowerCase().contains(_farmDistrict.toLowerCase());
          if (aInDist && !bInDist) return -1;
          if (!aInDist && bInDist) return 1;
          final aInState = _farmState.isNotEmpty && a.location.toLowerCase().contains(_farmState.toLowerCase());
          final bInState = _farmState.isNotEmpty && b.location.toLowerCase().contains(_farmState.toLowerCase());
          if (aInState && !bInState) return -1;
          if (!aInState && bInState) return 1;
          final aDist = a.distance > 0 ? a.distance : 9999.0;
          final bDist = b.distance > 0 ? b.distance : 9999.0;
          return aDist.compareTo(bDist);
        });
        break;
      case MarketSortBy.trend:
        filtered.sort((a, b) => b.trendPercentage.compareTo(a.trendPercentage));
        break;
      case MarketSortBy.state:
        filtered.sort((a, b) {
           bool aInState = _farmState.isNotEmpty && a.location.toLowerCase().contains(_farmState.toLowerCase());
           bool bInState = _farmState.isNotEmpty && b.location.toLowerCase().contains(_farmState.toLowerCase());
           if (aInState && !bInState) return -1;
           if (!aInState && bInState) return 1;
           return a.location.compareTo(b.location);
        });
        break;
    }

    // Split into My Crops and Other Crops
    _myCropPrices = [];
    _otherPrices = [];
    
    for (var price in filtered) {
      // Check if price matches any planted crop
      bool isMyCrop = _plantedCrops.any((c) {
        String cLower = c.toLowerCase();
        String pLower = price.cropName.toLowerCase();
        return pLower.contains(cLower) || pLower.contains(MarketRepository.normalizeCrop(c).toLowerCase());
      });
      if (isMyCrop) {
        _myCropPrices.add(price);
      } else {
        _otherPrices.add(price);
      }
    }
  }
}
