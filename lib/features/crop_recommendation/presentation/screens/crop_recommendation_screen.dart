import 'package:flutter/material.dart';
import 'package:kisan_mitra/core/localization/app_translations.dart';

import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:percent_indicator/linear_percent_indicator.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_dimensions.dart';
import '../../../../core/services/firestore_service.dart';
import '../../../../core/repositories/weather_repository.dart';
import '../../../../core/repositories/recommendation_repository.dart';
import '../../../../core/providers/auth_provider.dart';
import '../../../../core/providers/farm_provider.dart';
import '../../../../core/providers/language_provider.dart';
import '../../../../features/weather/data/models/weather_model.dart';
import '../../data/recommendation_data.dart';
import '../../../../core/models/user_model.dart';
import '../../../../core/models/farm_model.dart';
import '../../../../core/widgets/plant_crop_dialog.dart';

class CropRecommendationScreen extends StatefulWidget {
  const CropRecommendationScreen({super.key});

  @override
  State<CropRecommendationScreen> createState() => _CropRecommendationScreenState();
}

class _CropRecommendationScreenState extends State<CropRecommendationScreen> {
  final _firestoreService = FirestoreService();
  final _weatherRepository = WeatherRepository();
  final _recommendationRepository = RecommendationRepository();
  
  bool _isLoadingUser = true;
  bool _isLoadingRecommendations = false;
  String? _error;
  
  UserModel? _user;
  WeatherModel? _weather;
  List<RecommendationModel> _recommendations = [];
  String? _lastFetchedFarmId;

  @override
  void initState() {
    super.initState();
    _fetchUser();
  }

  Future<void> _fetchUser() async {
    setState(() {
      _isLoadingUser = true;
      _error = null;
    });

    try {
      final authProvider = Provider.of<AuthProvider>(context, listen: false);
      final user = authProvider.user;
      
      if (user == null) {
        throw Exception('User not authenticated');
      }

      final userDoc = await _firestoreService.getDocument('users/${user.uid}');
      if (!userDoc.exists) {
        throw Exception('Profile not found. Please complete setup.');
      }
      
      if (mounted) {
        setState(() {
          _user = UserModel.fromMap(userDoc.data() as Map<String, dynamic>);
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _isLoadingUser = false);
    }
  }

  Future<void> _fetchRecommendationsForFarm(FarmModel farm) async {
    if (_lastFetchedFarmId == farm.id) return;
    
    _lastFetchedFarmId = farm.id;
    setState(() {
      _isLoadingRecommendations = true;
      _error = null;
    });

    try {
      final lang = Provider.of<LanguageProvider>(context, listen: false).currentLanguage;
      if (farm.latitude != null && farm.longitude != null) {
        _weather = await _weatherRepository.getWeather(farm.latitude!, farm.longitude!, lang: lang, farmName: farm.name);
      } else {
        _weather = await _weatherRepository.getWeatherForLocation(farm.village, farm.district, farm.state, lang: lang, farmName: farm.name);
      }
      _recommendations = await _recommendationRepository.getRecommendations(farm: farm, weather: _weather!, languageCode: lang);
    } catch (e) {
      debugPrint('Recommendation error: $e');
      if (mounted) {
        setState(() {
          _error = e.toString().replaceAll('Exception:', '').trim();
        });
      }
    } finally {
      if (mounted) setState(() => _isLoadingRecommendations = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final farmProvider = context.watch<FarmProvider>();
    final farm = farmProvider.selectedFarm;

    if (farm != null && _lastFetchedFarmId != farm.id && !_isLoadingRecommendations) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _fetchRecommendationsForFarm(farm);
      });
    }

    final isPageLoading = _isLoadingUser || farmProvider.isLoading || _isLoadingRecommendations;

    if (isPageLoading) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const CircularProgressIndicator(color: AppColors.primary),
              const SizedBox(height: 16),
              Text(
                'Analyzing soil, weather & ML crop fit...',
                style: GoogleFonts.poppins(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.75),
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (_error != null || farm == null) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline_rounded, size: 64, color: AppColors.error),
                const SizedBox(height: 16),
                Text(
                  'Something went wrong',
                  style: GoogleFonts.poppins(fontSize: 18, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                Text(
                  _error ?? 'No fields found. Please add a field in your Profile.',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.poppins(color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7)),
                ),
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: () {
                    _lastFetchedFarmId = null;
                    _fetchUser();
                  },
                  style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary),
                  child: Text('Retry'.tr(context)),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      
      body: CustomScrollView(
        slivers: [
          _buildSliverAppBar(context),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(AppDimensions.paddingLG),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildConditionsHeader(farm),
                  const SizedBox(height: 32),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'AI Recommendations',
                        style: GoogleFonts.poppins(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                          color: Theme.of(context).colorScheme.onSurface,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: Theme.of(context).cardColor.withOpacity(0.1),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          children: [
                            Icon(Icons.auto_awesome, size: 14, color: Theme.of(context).colorScheme.onSurface),
                            const SizedBox(width: 4),
                            Text(
                              'Live AI',
                              style: GoogleFonts.poppins(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: Theme.of(context).colorScheme.onSurface,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  ListView.separated(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: _recommendations.length,
                    separatorBuilder: (context, index) => const SizedBox(height: 16),
                    itemBuilder: (context, index) {
                      return _CropRecommendationCard(
                        recommendation: _recommendations[index],
                        farm: farm,
                      ).animate().fadeIn(delay: (100 * index).ms).slideY(begin: 0.1, end: 0);
                    },
                  ),
                  const SizedBox(height: 40),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSliverAppBar(BuildContext context) {
    return SliverAppBar(
      expandedHeight: 120,
      floating: false,
      pinned: true,
      backgroundColor: AppColors.primary,
      elevation: 0,
      flexibleSpace: FlexibleSpaceBar(
        title: Text(
          'Crop Recommendations',
          style: GoogleFonts.poppins(
            fontWeight: FontWeight.w600,
            color: Theme.of(context).colorScheme.onSurface,
            fontSize: 18,
          ),
        ),
        background: Stack(
          children: [
            Container(decoration: const BoxDecoration(gradient: AppColors.primaryGradient)),
            Positioned(
              right: -20,
              top: -20,
              child: Icon(Icons.eco, size: 140, color: Theme.of(context).colorScheme.onSurface.withOpacity(0.1)),
            ),
          ],
        ),
      ),
      leading: IconButton(
        icon: const Icon(Icons.arrow_back_ios_new_rounded, color: Colors.white, size: 20),
        onPressed: () => Navigator.pop(context),
      ),
      actions: [
        IconButton(
          icon: const Icon(Icons.search_rounded, color: Colors.white),
          onPressed: () {
            final farm = Provider.of<FarmProvider>(context, listen: false).selectedFarm;
            if (farm != null && _weather != null) {
              showModalBottomSheet(
                context: context,
                isScrollControlled: true,
                backgroundColor: Colors.transparent,
                builder: (context) => _CustomCropAnalyzerSheet(farm: farm, weather: _weather!),
              );
            }
          },
        ),
      ],
    );
  }

  Widget _buildConditionsHeader(FarmModel farm) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(24),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.05),
            blurRadius: 15,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Your Farm Conditions',
            style: GoogleFonts.poppins(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: Theme.of(context).colorScheme.onSurface,
            ),
          ),
          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _buildConditionItem(
                Icons.wb_sunny_outlined, 
                _weather != null ? '${_weather!.temperature.toStringAsFixed(1)}°C' : '--°C', 
                _weather?.condition ?? 'Loading...', 
                AppColors.secondary
              ),
              _buildConditionItem(
                Icons.calendar_month_outlined, 
                _weather?.season ?? '--', 
                'Season', 
                AppColors.primary
              ),
              _buildConditionItem(
                Icons.layers_outlined, 
                farm.soilType.split(' ')[0], 
                'Soil Type', 
                AppColors.earth
              ),
            ],
          ),
          const SizedBox(height: 18),
          const Divider(height: 1),
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Field Area Usage',
                style: GoogleFonts.poppins(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: Theme.of(context).colorScheme.onSurface,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: farm.isLandFull
                      ? Colors.orange.withValues(alpha: 0.14)
                      : AppColors.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  farm.isLandFull
                      ? 'Field Full'
                      : '${FarmModel.formatArea(farm.remainingLandArea)} Ac Free',
                  style: GoogleFonts.poppins(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: farm.isLandFull ? Colors.orange[800] : AppColors.primary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          LinearPercentIndicator(
            lineHeight: 8.0,
            percent: farm.landArea > FarmModel.areaEpsilon
                ? (farm.usedLandArea / farm.landArea).clamp(0.0, 1.0)
                : 0.0,
            backgroundColor: AppColors.surfaceVariant,
            progressColor: farm.isLandFull ? Colors.orange : AppColors.primary,
            barRadius: const Radius.circular(8),
            padding: EdgeInsets.zero,
          ),
          const SizedBox(height: 6),
          Text(
            '${FarmModel.formatArea(farm.usedLandArea)} / ${FarmModel.formatArea(farm.landArea)} Acres allocated across ${farm.plantedCrops.length} crop(s)',
            style: GoogleFonts.poppins(
              fontSize: 11.5,
              color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildConditionItem(IconData icon, String value, String label, Color color) {
    return Column(
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: color.withOpacity(0.1),
            shape: BoxShape.circle,
          ),
          child: Icon(icon, color: color, size: 22),
        ),
        const SizedBox(height: 8),
        Text(
          value,
          style: GoogleFonts.poppins(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Theme.of(context).colorScheme.onSurface,
          ),
        ),
        Text(
          label,
          style: GoogleFonts.poppins(
            fontSize: 11,
            color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7),
          ),
        ),
      ],
    );
  }
}

class _CropRecommendationCard extends StatelessWidget {
  final RecommendationModel recommendation;
  final FarmModel farm;

  const _CropRecommendationCard({required this.recommendation, required this.farm});

  Future<void> _plantCrop(BuildContext context) async {
    await plantCropWithAreaPrompt(
      context,
      farm: farm,
      cropName: recommendation.cropName,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.06),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
            child: SizedBox(
              height: 140,
              width: double.infinity,
              child: CachedNetworkImage(
                imageUrl: recommendation.imageUrl,
                fit: BoxFit.cover,
                placeholder: (context, url) => Container(color: AppColors.surfaceVariant),
                errorWidget: (context, url, error) => const Icon(Icons.error),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  recommendation.cropName,
                                  style: GoogleFonts.poppins(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w700,
                                    color: Theme.of(context).colorScheme.onSurface,
                                  ),
                                ),
                              ),
                              if (recommendation.source != null && recommendation.source != 'LOCAL_ENGINE') ...[
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: recommendation.source == 'GEMINI_FALLBACK'
                                        ? Colors.blue.withValues(alpha: 0.15)
                                        : Colors.orange.withValues(alpha: 0.15),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        recommendation.source == 'GEMINI_FALLBACK'
                                            ? Icons.auto_awesome_rounded
                                            : Icons.alt_route_rounded,
                                        size: 10,
                                        color: recommendation.source == 'GEMINI_FALLBACK'
                                            ? Colors.blue[700]
                                            : Colors.orange[700],
                                      ),
                                      const SizedBox(width: 4),
                                      Text(
                                        recommendation.source == 'GEMINI_FALLBACK'
                                            ? 'Gemini'
                                            : 'Enhanced',
                                        style: GoogleFonts.poppins(
                                          fontSize: 9,
                                          fontWeight: FontWeight.bold,
                                          color: recommendation.source == 'GEMINI_FALLBACK'
                                              ? Colors.blue[700]
                                              : Colors.orange[700],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          ),
                          if (recommendation.isLocallyCultivated) ...[
                            const SizedBox(height: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: AppColors.primary.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(color: AppColors.primary.withValues(alpha: 0.25)),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(Icons.location_on_rounded, size: 12, color: AppColors.primary),
                                  const SizedBox(width: 4),
                                  Text(
                                    'Active in Regional Markets',
                                    style: GoogleFonts.poppins(fontSize: 10.5, fontWeight: FontWeight.w600, color: AppColors.primary),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        _buildDemandBadge(),
                        const SizedBox(height: 4),
                        Text(
                          '${(recommendation.suitabilityScore * 100).toInt()}% Match',
                          style: GoogleFonts.poppins(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Theme.of(context).colorScheme.onSurface,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    const Icon(Icons.payments_outlined, size: 16, color: AppColors.success),
                    const SizedBox(width: 8),
                    Text(
                      recommendation.expectedProfit,
                      style: GoogleFonts.poppins(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.success,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                _buildMarketDemandIndicator(context),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.info_outline_rounded, size: 18, color: Theme.of(context).colorScheme.onSurface),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          recommendation.matchReason,
                          style: GoogleFonts.poppins(
                            fontSize: 12,
                            color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7),
                            fontStyle: FontStyle.italic,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Builder(
                  builder: (context) {
                    final isAlreadyPlanted = farm.hasPlantedCrop(recommendation.cropName);
                    final existingCrop = farm.getPlantedCrop(recommendation.cropName);
                    final isFieldFull = !isAlreadyPlanted && farm.isLandFull;

                    final String buttonLabel;
                    final IconData buttonIcon;
                    final Color buttonBg;
                    if (isAlreadyPlanted) {
                      buttonIcon = Icons.check_circle_outline_rounded;
                      buttonLabel = existingCrop?.landArea != null
                          ? 'Planted (${FarmModel.formatArea(existingCrop!.landArea!)} Acres)'
                          : 'Already Planted';
                      buttonBg = AppColors.success;
                    } else if (isFieldFull) {
                      buttonIcon = Icons.lock_outline_rounded;
                      buttonLabel = 'Field Full — No Area Left';
                      buttonBg = Colors.grey.shade600;
                    } else {
                      buttonIcon = Icons.add_circle_outline;
                      buttonLabel = 'Plant this Crop';
                      buttonBg = AppColors.primary;
                    }

                    return SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: () => _plantCrop(context),
                        icon: Icon(buttonIcon, size: 18),
                        label: Text(
                          buttonLabel,
                          style: GoogleFonts.poppins(fontWeight: FontWeight.w600),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: buttonBg,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          elevation: 0,
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDemandBadge() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.success.withOpacity(0.1),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        '${recommendation.marketDemand} Demand',
        style: GoogleFonts.poppins(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: AppColors.success,
        ),
      ),
    );
  }

  Widget _buildMarketDemandIndicator(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Market Demand',
              style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w500),
            ),
            Text(
              '${(recommendation.demandScore * 100).toInt()}%',
              style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface),
            ),
          ],
        ),
        const SizedBox(height: 8),
        LinearPercentIndicator(
          lineHeight: 8.0,
          percent: recommendation.demandScore,
          backgroundColor: AppColors.surfaceVariant,
          progressColor: AppColors.primary,
          barRadius: const Radius.circular(10),
          padding: EdgeInsets.zero,
          animation: true,
          animationDuration: 1000,
        ),
      ],
    );
  }
}

class _CustomCropAnalyzerSheet extends StatefulWidget {
  final FarmModel farm;
  final WeatherModel weather;

  const _CustomCropAnalyzerSheet({required this.farm, required this.weather});

  @override
  State<_CustomCropAnalyzerSheet> createState() => _CustomCropAnalyzerSheetState();
}

class _CustomCropAnalyzerSheetState extends State<_CustomCropAnalyzerSheet> {
  final TextEditingController _controller = TextEditingController();
  CustomCropAnalysisModel? _analysis;

  Future<void> _analyze() async {
    if (_controller.text.trim().isEmpty) return;
    FocusScope.of(context).unfocus();
    
    final lang = Provider.of<LanguageProvider>(context, listen: false).currentLanguage;
    final result = await RecommendationRepository().analyzeCustomCrop(
      cropName: _controller.text.trim(),
      farm: widget.farm,
      weather: widget.weather,
      languageCode: lang,
    );

    setState(() {
      _analysis = result;
    });
  }

  Future<void> _plantCustomCrop() async {
    if (_analysis == null) return;
    final liveFarm = Provider.of<FarmProvider>(context, listen: false).selectedFarm ?? widget.farm;
    final planted = await plantCropWithAreaPrompt(
      context,
      farm: liveFarm,
      cropName: _analysis!.cropName,
    );
    if (planted && mounted) {
      Navigator.pop(context); // close bottom sheet after planting
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: MediaQuery.of(context).size.height * 0.85,
      decoration: const BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: Column(
        children: [
          Container(
            margin: const EdgeInsets.only(top: 12),
            height: 4,
            width: 40,
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.5),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Row(
              children: [
                Icon(Icons.analytics_outlined, color: Theme.of(context).colorScheme.onSurface, size: 28),
                const SizedBox(width: 12),
                Text(
                  'Custom Crop Analyzer',
                  style: GoogleFonts.poppins(fontSize: 20, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _controller,
                    decoration: InputDecoration(
                      hintText: 'e.g. Tomatoes, Chilli, Wheat',
                      hintStyle: GoogleFonts.poppins(color: AppColors.textHint),
                      filled: true,
                      fillColor: Colors.white,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: BorderSide.none,
                      ),
                      prefixIcon: const Icon(Icons.search, color: AppColors.textHint),
                    ),
                    onSubmitted: (_) => _analyze(),
                  ),
                ),
                const SizedBox(width: 12),
                GestureDetector(
                  onTap: _analyze,
                  child: Container(
                    height: 52,
                    width: 52,
                    decoration: BoxDecoration(
                      color: Theme.of(context).cardColor,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Icon(Icons.arrow_forward_rounded, color: Theme.of(context).colorScheme.onSurface),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          Expanded(
            child: _analysis == null
                ? Center(
                    child: Text(
                      'Search for a crop to analyze its suitability\nfor your specific farm conditions.',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7)),
                    ),
                  )
                : ListView(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    children: [
                      Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: Theme.of(context).cardColor,
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withOpacity(0.05),
                              blurRadius: 10,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  _analysis!.cropName.toUpperCase(),
                                  style: GoogleFonts.poppins(fontSize: 18, fontWeight: FontWeight.w700),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: _getVerdictColor(_analysis!.score).withOpacity(0.1),
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: Text(
                                    _analysis!.verdict,
                                    style: GoogleFonts.poppins(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: _getVerdictColor(_analysis!.score),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 24),
                            Text(
                              'Suitability Score',
                              style: GoogleFonts.poppins(fontSize: 14, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7)),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: LinearPercentIndicator(
                                    lineHeight: 10.0,
                                    percent: _analysis!.score / 100,
                                    backgroundColor: AppColors.surfaceVariant,
                                    progressColor: _getVerdictColor(_analysis!.score),
                                    barRadius: const Radius.circular(10),
                                    padding: EdgeInsets.zero,
                                    animation: true,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Text(
                                  '${_analysis!.score.toInt()}%',
                                  style: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w700),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 24),
                      if (_analysis!.positives.isNotEmpty) ...[
                        Text(
                          'Positives',
                          style: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.success),
                        ),
                        const SizedBox(height: 12),
                        ..._analysis!.positives.map((p) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Text(p, style: GoogleFonts.poppins(fontSize: 14, color: Theme.of(context).colorScheme.onSurface)),
                        )),
                        const SizedBox(height: 24),
                      ],
                      if (_analysis!.warnings.isNotEmpty) ...[
                        Text(
                          'Risk Warnings',
                          style: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.error),
                        ),
                        const SizedBox(height: 12),
                        ..._analysis!.warnings.map((w) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Text(w, style: GoogleFonts.poppins(fontSize: 14, color: AppColors.error)),
                        )),
                      ],
                      const SizedBox(height: 16),
                      Builder(
                        builder: (context) {
                          final liveFarm = context.watch<FarmProvider>().selectedFarm ?? widget.farm;
                          final cropName = _analysis!.cropName;
                          final isAlreadyPlanted = liveFarm.hasPlantedCrop(cropName);
                          final isFieldFull = !isAlreadyPlanted && liveFarm.isLandFull;

                          final String label;
                          final Color bgColor;
                          final IconData icon;
                          if (isAlreadyPlanted) {
                            label = 'Already Planted';
                            bgColor = AppColors.success;
                            icon = Icons.check_circle_outline_rounded;
                          } else if (isFieldFull) {
                            label = 'Field Full — No Area Left';
                            bgColor = Colors.grey.shade600;
                            icon = Icons.lock_outline_rounded;
                          } else {
                            label = _analysis!.score >= 40 ? 'Plant this Crop' : 'Plant this Crop Anyway';
                            bgColor = AppColors.primary;
                            icon = Icons.add_circle_outline;
                          }

                          return SizedBox(
                            width: double.infinity,
                            child: ElevatedButton.icon(
                              onPressed: _plantCustomCrop,
                              icon: Icon(icon, size: 18),
                              label: Text(
                                label,
                                style: GoogleFonts.poppins(fontWeight: FontWeight.w600),
                              ),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: bgColor,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(vertical: 14),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                elevation: 0,
                              ),
                            ),
                          );
                        },
                      ),
                      const SizedBox(height: 24),
                    ],
                  ),
          ),
        ],
      ),
    );
  }

  Color _getVerdictColor(double score) {
    if (score >= 70) return AppColors.success;
    if (score >= 40) return Colors.orange;
    return AppColors.error;
  }
}

