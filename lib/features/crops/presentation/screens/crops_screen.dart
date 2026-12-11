import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:intl/intl.dart';
import 'package:percent_indicator/linear_percent_indicator.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_dimensions.dart';
import '../../../../core/providers/farm_provider.dart';
import '../../../../core/models/farm_model.dart';
import '../../../../core/localization/app_translations.dart';
import '../../../../core/services/firestore_service.dart';
import '../../../../core/services/gemini_service.dart';
import '../../../../core/widgets/plant_crop_dialog.dart';
import '../../../../features/profile_setup/presentation/screens/profile_setup_screen.dart';

class CropsScreen extends StatelessWidget {
  const CropsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final farmProvider = context.watch<FarmProvider>();
    final farm = farmProvider.selectedFarm;

    if (farm == null) {
      return Scaffold(
        
        appBar: AppBar(
          title: Text(
            'Farm Management'.tr(context),
            style: GoogleFonts.poppins(fontWeight: FontWeight.w700, fontSize: 18),
          ),
        ),
        body: Center(
          child: Text('No farm selected'.tr(context), style: GoogleFonts.poppins()),
        ),
      );
    }

    final totalLand = farm.landArea;
    final cropsCount = farm.plantedCrops.length;
    final usedLand = farm.usedLandArea;
    final remainingLand = farm.remainingLandArea;

    return Scaffold(
      
      appBar: AppBar(
        title: Text(
          'Farm Management'.tr(context),
          style: GoogleFonts.poppins(fontWeight: FontWeight.w700, fontSize: 18),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_box_rounded, color: Colors.white),
            tooltip: 'Add Custom Crop',
            onPressed: () => _addCustomCrop(context, farm),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(AppDimensions.paddingLG),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildLandSummary(context, totalLand, usedLand, remainingLand, farm.isLandFull),
            const SizedBox(height: 32),
            _buildSectionTitle(context, 'Active Cultivations'.tr(context)),
            const SizedBox(height: 16),
            if (farm.plantedCrops.isEmpty)
               Text('No active cultivations'.tr(context), style: GoogleFonts.poppins()),
            ...farm.plantedCrops.map((crop) => _buildCropProgressCard(context, crop, totalLand, cropsCount, farm)),
            const SizedBox(height: 32),
            if (farm.plantedCrops.isNotEmpty) ...[
              _buildSectionTitle(context, 'Land Analytics'.tr(context)),
              const SizedBox(height: 16),
              _buildLandDistributionChart(context, farm),
            ],
            const SizedBox(height: 40),
          ],
        ),
      ),
    );
  }

  Widget _buildLandSummary(
    BuildContext context,
    double totalLand,
    double usedLand,
    double remainingLand,
    bool isLandFull,
  ) {
    return Row(
      children: [
        Expanded(
          child: _buildSummaryItem(
            context,
            'Total Land'.tr(context),
            '${FarmModel.formatArea(totalLand)} ${'Acres'.tr(context)}',
            Icons.landscape_rounded,
            AppColors.earth,
          ),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: _buildSummaryItem(
            context,
            'Used Land'.tr(context),
            '${FarmModel.formatArea(usedLand)} ${'Acres'.tr(context)}',
            Icons.pie_chart_rounded,
            isLandFull ? Colors.orange : AppColors.primary,
            subtitle: isLandFull
                ? 'Field Full (0 Ac free)'
                : '${FarmModel.formatArea(remainingLand)} Ac free',
          ),
        ),
      ],
    );
  }

  Widget _buildSummaryItem(
    BuildContext context,
    String label,
    String value,
    IconData icon,
    Color color, {
    String? subtitle,
  }) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(24),
        boxShadow: [
          BoxShadow(color: Colors.black.withValues(alpha: 0.05), blurRadius: 10, offset: const Offset(0, 4)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: color.withValues(alpha: 0.1), shape: BoxShape.circle),
            child: Icon(icon, color: color, size: 20),
          ),
          const SizedBox(height: 16),
          Text(label, style: GoogleFonts.poppins(fontSize: 12, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7))),
          Text(value, style: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface)),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(
              subtitle,
              style: GoogleFonts.poppins(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: color,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSectionTitle(BuildContext context, String title) {
    return Text(
      title,
      style: GoogleFonts.poppins(fontSize: 18, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface),
    );
  }

  int _cycleDaysForCrop(String cropName) {
    final c = cropName.toLowerCase();
    if (c.contains('tomato')) return 90;
    if (c.contains('rice') || c.contains('paddy')) return 130;
    if (c.contains('cotton')) return 165;
    if (c.contains('wheat')) return 125;
    if (c.contains('maize') || c.contains('corn')) return 100;
    if (c.contains('potato')) return 100;
    if (c.contains('sugarcane')) return 330;
    if (c.contains('mustard')) return 110;
    if (c.contains('soy')) return 100;
    if (c.contains('banana')) return 320;
    if (c.contains('mango')) return 150;
    if (c.contains('grape')) return 140;
    return 120;
  }

  Widget _buildCropProgressCard(BuildContext context, PlantedCropModel crop, double totalLand, int cropsCount, FarmModel farm) {
    final landArea = crop.landArea ?? (cropsCount > 0 ? totalLand / cropsCount : 0.0);

    final now = DateTime.now();
    final daysSincePlanted = now.difference(crop.plantedDate).inDays;

    final cycleDays = _cycleDaysForCrop(crop.cropName);
    double progress = daysSincePlanted / cycleDays;
    if (progress > 1.0) progress = 1.0;
    if (progress < 0.0) progress = 0.0;

    String stage = 'Seedling'.tr(context);
    if (progress > 0.8) {
      stage = 'Harvesting'.tr(context);
    } else if (progress > 0.5) {
      stage = 'Fruiting'.tr(context);
    } else if (progress > 0.2) {
      stage = 'Vegetative'.tr(context);
    }

    final estHarvest = crop.plantedDate.add(Duration(days: cycleDays));

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.divider),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: AppColors.surfaceVariant, borderRadius: BorderRadius.circular(12)),
                child: Text('🌱'.tr(context), style: TextStyle(fontSize: 20)),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      crop.cropName,
                      style: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface),
                    ),
                    Text(
                      '${FarmModel.formatArea(landArea)} ${'Acres'.tr(context)} • $stage',
                      style: GoogleFonts.poppins(fontSize: 12, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7)),
                    ),
                  ],
                ),
              ),

              _buildStageBadge(context, stage),
              IconButton(
                icon: const Icon(Icons.edit, size: 18),
                onPressed: () => _editLandArea(context, crop, farm),
              ),
              IconButton(
                icon: const Icon(Icons.delete_outline, size: 18, color: Colors.red),
                onPressed: () => _deleteCrop(context, crop, farm),
              ),

            ],
          ),
          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Progress'.tr(context),
                style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w500),
              ),
              Text(
                '${(progress * 100).toInt()}%',
                style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurface),
              ),
            ],
          ),
          const SizedBox(height: 8),
          LinearPercentIndicator(
            lineHeight: 10.0,
            percent: progress,
            backgroundColor: AppColors.surfaceVariant,
            progressColor: AppColors.primary,
            barRadius: const Radius.circular(10),
            padding: EdgeInsets.zero,
            animation: true,
          ),
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _buildDateInfo(context, 'Sown'.tr(context), crop.plantedDate),
              _buildDateInfo(context, 'Est. Harvest'.tr(context), estHarvest),
            ],
          ),
        ],
      ),
    ).animate().fadeIn().slideX(begin: 0.1, end: 0);
  }

  Widget _buildStageBadge(BuildContext context, String stage) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.success.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        stage,
        style: GoogleFonts.poppins(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: AppColors.success,
        ),
      ),
    );
  }

  Widget _buildDateInfo(BuildContext context, String label, DateTime date) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: GoogleFonts.poppins(fontSize: 10, color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.7))),
        Text(
          DateFormat('dd MMM yyyy').format(date),
          style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.onSurface),
        ),
      ],
    );
  }

  Widget _buildLandDistributionChart(BuildContext context, FarmModel farm) {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.divider),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Land Utilization'.tr(context),
            style: GoogleFonts.poppins(fontSize: 14, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 20),
          ...farm.plantedCrops.map((crop) {
            final landArea = crop.landArea ?? (farm.plantedCrops.isNotEmpty ? farm.landArea / farm.plantedCrops.length : 0.0);
            final percentage = (farm.landArea > 0 ? landArea / farm.landArea : 0.0).clamp(0.0, 1.0);
            return Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(crop.cropName, style: GoogleFonts.poppins(fontSize: 12)),
                      Text('${FarmModel.formatArea(landArea)} Ac (${(percentage * 100).toInt()}%)',
                          style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w600)),
                    ],
                  ),
                  const SizedBox(height: 6),
                  LinearPercentIndicator(
                    lineHeight: 6,
                    percent: percentage,
                    backgroundColor: AppColors.surfaceVariant,
                    progressColor: AppColors.earth,
                    barRadius: const Radius.circular(3),
                    padding: EdgeInsets.zero,
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }

  Future<void> _editLandArea(BuildContext context, PlantedCropModel crop, FarmModel farm) async {
    await showDialog<void>(
      context: context,
      builder: (_) => _EditLandAreaDialog(crop: crop, farm: farm),
    );
  }
  Future<void> _deleteCrop(BuildContext context, PlantedCropModel crop, FarmModel farm) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Delete Crop'.tr(context)),
        content: Text('Are you sure you want to delete ${crop.cropName} from your farm?'.tr(context)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text('Cancel'.tr(context)),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () => Navigator.pop(context, true),
            child: Text('Delete'.tr(context), style: const TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );

    if (confirm == true && farm.id != null) {
      final newCrops = List<PlantedCropModel>.from(farm.plantedCrops)
        ..removeWhere((c) => c.cropName.toLowerCase() == crop.cropName.toLowerCase());
      final newPreferred = List<String>.from(farm.preferredCrops)
        ..removeWhere((p) => p.toLowerCase() == crop.cropName.toLowerCase());
        
      await FirestoreService().setData(
        path: 'farms/${farm.id}',
        data: {
          'plantedCrops': newCrops.map((c) => c.toMap()).toList(),
          'preferredCrops': newPreferred,
        },
        merge: true,
      );
    }
  }

  Future<void> _addCustomCrop(BuildContext context, FarmModel farm) async {
    if (farm.landArea <= FarmModel.areaEpsilon) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Field area is not set. Please update your field area in Profile before planting.'),
          backgroundColor: AppColors.error,
        ),
      );
      return;
    }

    if (farm.isLandFull) {
      await showFieldFullDialog(context, farm: farm);
      return;
    }

    final submitted = await showDialog<_CustomCropValidatedInput>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _AddCustomCropDialog(farm: farm),
    );
    if (submitted == null || !context.mounted) return;

    if (submitted.validationResult == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not validate crop suitability with backend. Please check connection and retry.'),
          backgroundColor: AppColors.error,
        ),
      );
      return;
    }

    final cropName = submitted.cropName;
    final allocatedArea = submitted.allocatedArea;
    final validationResult = submitted.validationResult!;
    final bool isSuitable = validationResult['suitable'] ?? true;
    final int score = validationResult['score'] ?? 100;
    final List<dynamic> reasons = validationResult['reasons'] ?? [];
    final List<dynamic> alternatives = validationResult['alternatives'] ?? [];

    final proceed = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (confirmContext) {
        final Color scoreColor = isSuitable ? AppColors.success : Colors.orange;
        return AlertDialog(
          title: Row(
            children: [
              Icon(
                isSuitable ? Icons.check_circle_outline_rounded : Icons.warning_amber_rounded,
                color: scoreColor,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  isSuitable ? 'AI Crop Suitability: Suitable' : 'AI Crop Suitability Warning',
                  style: GoogleFonts.poppins(fontWeight: FontWeight.bold, fontSize: 16),
                ),
              ),
            ],
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: scoreColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        isSuitable ? 'Suitable' : 'Not Recommended',
                        style: GoogleFonts.poppins(
                          fontWeight: FontWeight.bold,
                          color: scoreColor,
                        ),
                      ),
                      Text(
                        'Score: $score%',
                        style: GoogleFonts.poppins(
                          fontWeight: FontWeight.bold,
                          color: scoreColor,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'Suitability Factors:',
                  style: GoogleFonts.poppins(fontWeight: FontWeight.bold, fontSize: 12),
                ),
                const SizedBox(height: 6),
                ...reasons.map((r) => Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('• ', style: TextStyle(fontWeight: FontWeight.bold)),
                      Expanded(
                        child: Text(
                          r.toString(),
                          style: GoogleFonts.poppins(fontSize: 12),
                        ),
                      ),
                    ],
                  ),
                )),
                if (!isSuitable && alternatives.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Text(
                    'Recommended Alternatives:',
                    style: GoogleFonts.poppins(
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                      color: AppColors.primary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  ...alternatives.map((alt) => Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Row(
                      children: [
                        const Icon(Icons.eco_rounded, size: 14, color: Colors.green),
                        const SizedBox(width: 6),
                        Text(
                          alt.toString(),
                          style: GoogleFonts.poppins(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  )),
                ]
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(confirmContext, false),
              child: Text('Cancel', style: GoogleFonts.poppins()),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: isSuitable ? AppColors.success : Colors.red,
                foregroundColor: Colors.white,
              ),
              onPressed: () => Navigator.pop(confirmContext, true),
              child: Text(
                isSuitable ? 'Plant Crop' : 'Plant Anyway',
                style: GoogleFonts.poppins(fontWeight: FontWeight.bold),
              ),
            ),
          ],
        );
      },
    );

    if (proceed == true && farm.id != null) {
      final reasonsStr = reasons.join(', ');
      await GeminiService.logSuitabilityAudit(
        farm.id!,
        cropName,
        score.toDouble(),
        reasonsStr,
        !isSuitable,
      );

      final newCrops = List<PlantedCropModel>.from(farm.plantedCrops);
      if (!farm.hasPlantedCrop(cropName)) {
        newCrops.add(PlantedCropModel(
          cropName: cropName,
          plantedDate: DateTime.now(),
          landArea: allocatedArea,
        ));

        final newPreferred = List<String>.from(farm.preferredCrops);
        if (!newPreferred.any((p) => p.toLowerCase() == cropName.toLowerCase())) {
          newPreferred.add(cropName);
        }

        await FirestoreService().setData(
          path: 'farms/${farm.id}',
          data: {
            'plantedCrops': newCrops.map((c) => c.toMap()).toList(),
            'preferredCrops': newPreferred,
            'updatedAt': DateTime.now().toIso8601String(),
          },
          merge: true,
        );
      }
    }
  }
}

class _EditLandAreaDialog extends StatefulWidget {
  final PlantedCropModel crop;
  final FarmModel farm;

  const _EditLandAreaDialog({required this.crop, required this.farm});

  @override
  State<_EditLandAreaDialog> createState() => _EditLandAreaDialogState();
}

class _EditLandAreaDialogState extends State<_EditLandAreaDialog> {
  late final TextEditingController _controller;
  String? _errorText;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(
      text: widget.crop.landArea != null ? FarmModel.formatArea(widget.crop.landArea!) : '',
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final err = widget.farm.validateCropAreaInput(
      _controller.text,
      excludingCropName: widget.crop.cropName,
    );
    if (err != null) {
      setState(() => _errorText = err);
      return;
    }

    final availableForCrop = widget.farm.remainingAreaFor(excludingCropName: widget.crop.cropName);
    final parsed = double.parse(_controller.text.trim());
    final val = parsed > availableForCrop ? availableForCrop : parsed;

    setState(() => _isSaving = true);
    try {
      if (widget.farm.id != null) {
        final index = widget.farm.plantedCrops.indexWhere(
          (c) => c.cropName.toLowerCase() == widget.crop.cropName.toLowerCase(),
        );
        if (index != -1) {
          final newCrops = List<PlantedCropModel>.from(widget.farm.plantedCrops);
          newCrops[index] = PlantedCropModel(
            cropName: widget.crop.cropName,
            plantedDate: widget.crop.plantedDate,
            landArea: val,
          );
          await FirestoreService().setData(
            path: 'farms/${widget.farm.id}',
            data: {
              'plantedCrops': newCrops.map((c) => c.toMap()).toList(),
              'updatedAt': DateTime.now().toIso8601String(),
            },
            merge: true,
          );
        }
      }
      if (mounted) Navigator.pop(context);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final availableForCrop = widget.farm.remainingAreaFor(excludingCropName: widget.crop.cropName);

    return AlertDialog(
      title: Text('Edit Land Area'.tr(context)),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Max available for ${widget.crop.cropName}: ${FarmModel.formatArea(availableForCrop)} Acres',
            style: GoogleFonts.poppins(fontSize: 12, color: AppColors.primary, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _controller,
            enabled: !_isSaving,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(
              labelText: 'Land Area (Acres)'.tr(context),
              errorText: _errorText,
              errorMaxLines: 3,
              border: const OutlineInputBorder(),
            ),
            onChanged: (_) {
              if (_errorText != null) {
                setState(() => _errorText = null);
              }
            },
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: _isSaving ? null : () => Navigator.pop(context),
          child: Text('Cancel'.tr(context)),
        ),
        ElevatedButton(
          onPressed: _isSaving ? null : _save,
          child: Text('Save'.tr(context)),
        ),
      ],
    );
  }
}

class _CustomCropValidatedInput {
  final String cropName;
  final double allocatedArea;
  final Map<String, dynamic>? validationResult;

  _CustomCropValidatedInput({
    required this.cropName,
    required this.allocatedArea,
    required this.validationResult,
  });
}

class _AddCustomCropDialog extends StatefulWidget {
  final FarmModel farm;

  const _AddCustomCropDialog({required this.farm});

  @override
  State<_AddCustomCropDialog> createState() => _AddCustomCropDialogState();
}

class _AddCustomCropDialogState extends State<_AddCustomCropDialog> {
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _areaController = TextEditingController();
  bool _isChecking = false;
  String? _nameError;
  String? _areaError;

  @override
  void dispose() {
    _nameController.dispose();
    _areaController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final cropName = _nameController.text.trim();
    if (cropName.isEmpty) {
      setState(() => _nameError = 'Please enter a crop name.');
      return;
    }
    if (widget.farm.hasPlantedCrop(cropName)) {
      setState(() => _nameError = '$cropName is already planted in this field.');
      return;
    }
    final validationError = widget.farm.validateCropAreaInput(_areaController.text);
    if (validationError != null) {
      setState(() => _areaError = validationError);
      return;
    }
    if (widget.farm.id == null) return;

    final parsedArea = double.parse(_areaController.text.trim());
    final allocatedArea = parsedArea > widget.farm.remainingLandArea
        ? widget.farm.remainingLandArea
        : parsedArea;

    setState(() => _isChecking = true);
    final validationResult = await GeminiService.validateCropSuitability(
      cropName,
      widget.farm.id!,
      farm: widget.farm,
    );
    if (!mounted) return;
    Navigator.pop(
      context,
      _CustomCropValidatedInput(
        cropName: cropName,
        allocatedArea: allocatedArea,
        validationResult: validationResult,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final availableText = FarmModel.formatArea(widget.farm.remainingLandArea);
    final totalText = FarmModel.formatArea(widget.farm.landArea);

    return AlertDialog(
      title: Text('Add Custom Crop'.tr(context), style: GoogleFonts.poppins(fontWeight: FontWeight.bold)),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                'Available: $availableText / $totalText Acres',
                style: GoogleFonts.poppins(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.primary,
                ),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _nameController,
              enabled: !_isChecking,
              decoration: InputDecoration(
                labelText: 'Crop Name'.tr(context),
                hintText: 'e.g. Tomato, Mango'.tr(context),
                errorText: _nameError,
                border: const OutlineInputBorder(),
                prefixIcon: const Icon(Icons.eco_rounded),
              ),
              onChanged: (_) {
                if (_nameError != null) setState(() => _nameError = null);
              },
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _areaController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              enabled: !_isChecking,
              decoration: InputDecoration(
                labelText: 'Land Area (Acres)'.tr(context),
                hintText: 'Max $availableText Acres',
                errorText: _areaError,
                errorMaxLines: 3,
                border: const OutlineInputBorder(),
                prefixIcon: const Icon(Icons.landscape_rounded),
              ),
              onChanged: (_) {
                if (_areaError != null) setState(() => _areaError = null);
              },
            ),
            if (_isChecking) ...[
              const SizedBox(height: 20),
              const CircularProgressIndicator(),
              const SizedBox(height: 8),
              Text('AI is analyzing crop suitability...', style: GoogleFonts.poppins(fontSize: 12, color: AppColors.primary)),
            ]
          ],
        ),
      ),
      actions: [
        if (!_isChecking)
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text('Cancel'.tr(context)),
          ),
        if (!_isChecking)
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
            ),
            onPressed: _submit,
            child: Text('Plant Crop'.tr(context)),
          ),
      ],
    );
  }
}
