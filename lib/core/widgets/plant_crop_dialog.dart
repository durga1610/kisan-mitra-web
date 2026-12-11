import 'dart:math' as math;
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../constants/app_colors.dart';
import '../models/farm_model.dart';

/// Prompts the user to allocate land area (in Acres) when planting [cropName] on [farm].
///
/// Enforces that:
/// - Duplicate crops cannot be planted twice.
/// - No further crops can be planted once remaining field area reaches 0.
/// - Entered area is strictly > 0 and does not exceed remaining or total field area.
///
/// Returns the validated allocated area in Acres, or `null` if cancelled/blocked.
Future<double?> showPlantCropAreaDialog(
  BuildContext context, {
  required FarmModel farm,
  required String cropName,
}) async {
  if (farm.hasPlantedCrop(cropName)) {
    final existing = farm.getPlantedCrop(cropName);
    final areaNote = existing?.landArea != null
        ? ' (${FarmModel.formatArea(existing!.landArea!)} Acres)'
        : '';
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$cropName is already planted in your field$areaNote!'),
        backgroundColor: Colors.orange,
      ),
    );
    return null;
  }

  if (farm.landArea <= FarmModel.areaEpsilon) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Field area is not set. Please update your field area in Profile before planting.'),
        backgroundColor: AppColors.error,
      ),
    );
    return null;
  }

  if (farm.isLandFull) {
    await showFieldFullDialog(context, farm: farm);
    return null;
  }

  return showDialog<double>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) => _PlantCropAreaDialog(
      farm: farm,
      cropName: cropName,
    ),
  );
}

class _PlantCropAreaDialog extends StatefulWidget {
  final FarmModel farm;
  final String cropName;

  const _PlantCropAreaDialog({
    required this.farm,
    required this.cropName,
  });

  @override
  State<_PlantCropAreaDialog> createState() => _PlantCropAreaDialogState();
}

class _PlantCropAreaDialogState extends State<_PlantCropAreaDialog> {
  final TextEditingController _controller = TextEditingController();
  String? _errorText;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    final validationError = widget.farm.validateCropAreaInput(_controller.text);
    if (validationError != null) {
      setState(() => _errorText = validationError);
      return;
    }
    final parsed = double.parse(_controller.text.trim());
    final allocated = parsed > widget.farm.remainingLandArea
        ? widget.farm.remainingLandArea
        : parsed;
    Navigator.pop(context, allocated);
  }

  @override
  Widget build(BuildContext context) {
    final farm = widget.farm;
    final remainingText = FarmModel.formatArea(farm.remainingLandArea);
    final totalText = FarmModel.formatArea(farm.landArea);
    final usedText = FarmModel.formatArea(farm.usedLandArea);

    return AlertDialog(
      title: Text(
        'Plant ${widget.cropName}',
        style: GoogleFonts.poppins(fontWeight: FontWeight.w700, fontSize: 18),
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppColors.primary.withValues(alpha: 0.25),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    farm.name,
                    style: GoogleFonts.poppins(
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Field Area: $totalText Ac',
                        style: GoogleFonts.poppins(fontSize: 12),
                      ),
                      Text(
                        'Used: $usedText Ac',
                        style: GoogleFonts.poppins(fontSize: 12),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Available: $remainingText Acres',
                    style: GoogleFonts.poppins(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _controller,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(
                labelText: 'Area to Plant (Acres)',
                hintText: 'Max $remainingText Acres',
                suffixText: 'Acres',
                errorText: _errorText,
                errorMaxLines: 3,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                prefixIcon: const Icon(Icons.landscape_outlined),
              ),
              onChanged: (_) {
                if (_errorText != null) {
                  setState(() => _errorText = null);
                }
              },
              onSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 10),
            ActionChip(
              avatar: const Icon(Icons.done_all_rounded, size: 16, color: AppColors.primary),
              label: Text(
                'Use remaining ($remainingText Ac)',
                style: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w500),
              ),
              onPressed: () {
                setState(() {
                  _controller.text = remainingText;
                  _errorText = null;
                });
              },
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, null),
          child: Text('Cancel', style: GoogleFonts.poppins()),
        ),
        ElevatedButton(
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
          ),
          onPressed: _submit,
          child: Text(
            'Confirm Plant',
            style: GoogleFonts.poppins(fontWeight: FontWeight.w600),
          ),
        ),
      ],
    );
  }
}

/// Shows an explicit warning dialog when 100% of the field area has already been allocated.
Future<void> showFieldFullDialog(
  BuildContext context, {
  required FarmModel farm,
}) async {
  final totalText = FarmModel.formatArea(farm.landArea);
  final usedText = FarmModel.formatArea(farm.usedLandArea);

  await showDialog<void>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Row(
        children: [
          const Icon(Icons.block_rounded, color: AppColors.error),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Field Area Full',
              style: GoogleFonts.poppins(fontWeight: FontWeight.w700, fontSize: 18),
            ),
          ),
        ],
      ),
      content: Text(
        'All $usedText of $totalText Acres in "${farm.name}" are already allocated to planted crops. No other crops are allowed unless you reduce or remove an existing crop in Crops Management.',
        style: GoogleFonts.poppins(fontSize: 13),
      ),
      actions: [
        ElevatedButton(
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
          ),
          onPressed: () => Navigator.pop(dialogContext),
          child: Text('OK', style: GoogleFonts.poppins(fontWeight: FontWeight.w600)),
        ),
      ],
    ),
  );
}

/// Prompts for crop land area, validates against remaining capacity, and saves to Firestore.
/// Returns `true` if the crop was planted successfully.
Future<bool> plantCropWithAreaPrompt(
  BuildContext context, {
  required FarmModel farm,
  required String cropName,
}) async {
  if (farm.id == null || farm.id!.isEmpty) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Field ID missing. Please reselect your field.'),
        backgroundColor: AppColors.error,
      ),
    );
    return false;
  }

  final allocatedArea = await showPlantCropAreaDialog(
    context,
    farm: farm,
    cropName: cropName,
  );
  if (allocatedArea == null) return false;

  try {
    final newPreferred = List<String>.from(farm.preferredCrops);
    if (!newPreferred.any((p) => p.trim().toLowerCase() == cropName.trim().toLowerCase())) {
      newPreferred.add(cropName);
    }

    final newPlantedCrops = List<PlantedCropModel>.from(farm.plantedCrops)
      ..add(
        PlantedCropModel(
          cropName: cropName,
          plantedDate: DateTime.now(),
          landArea: allocatedArea,
        ),
      );

    await FirebaseFirestore.instance.collection('farms').doc(farm.id).update({
      'preferredCrops': newPreferred,
      'plantedCrops': newPlantedCrops.map((c) => c.toMap()).toList(),
      'updatedAt': DateTime.now().toIso8601String(),
    });

    if (context.mounted) {
      final remainingAfter = math.max(0.0, farm.remainingLandArea - allocatedArea);
      final areaText = FarmModel.formatArea(allocatedArea);
      final totalText = FarmModel.formatArea(farm.landArea);
      final message = remainingAfter <= FarmModel.areaEpsilon
          ? '✅ $cropName planted ($areaText Acres). Field is now full ($totalText/$totalText Acres used)!'
          : '✅ $cropName planted ($areaText Acres). Remaining area: ${FarmModel.formatArea(remainingAfter)} Acres.';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(message), backgroundColor: AppColors.success),
      );
    }
    return true;
  } catch (e) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Failed to add crop: $e'),
          backgroundColor: AppColors.error,
        ),
      );
    }
    return false;
  }
}
