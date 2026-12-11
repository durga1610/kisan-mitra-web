import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kisan_mitra/core/models/farm_model.dart';
import 'package:kisan_mitra/core/widgets/plant_crop_dialog.dart';

FarmModel _buildFarm({
  double landArea = 5.0,
  List<PlantedCropModel> plantedCrops = const [],
}) {
  return FarmModel(
    id: 'farm_1',
    ownerId: 'user_1',
    name: 'North Field',
    state: 'Tamil Nadu',
    district: 'Tiruvallur',
    village: 'TestVillage',
    soilType: 'Red',
    landArea: landArea,
    waterAvailability: 'Medium',
    preferredCrops: plantedCrops.map((c) => c.cropName).toList(),
    plantedCrops: plantedCrops,
    updatedAt: DateTime(2026, 12, 11),
  );
}

void main() {
  group('FarmModel area allocation & validation', () {
    test('rejects zero, negative, empty, and non-numeric inputs', () {
      final farm = _buildFarm(landArea: 5.0);
      expect(farm.validateCropAreaInput(''), isNotNull);
      expect(farm.validateCropAreaInput('0'), isNotNull);
      expect(farm.validateCropAreaInput('-2'), isNotNull);
      expect(farm.validateCropAreaInput('abc'), isNotNull);
    });

    test('rejects area exceeding total field area', () {
      final farm = _buildFarm(landArea: 5.0);
      final err = farm.validateCropAreaInput('6');
      expect(err, isNotNull);
      expect(err, contains('exceeds field area'));
    });

    test('accepts exact field area and blocks any further crops once full', () {
      final emptyFarm = _buildFarm(landArea: 5.0);
      expect(emptyFarm.validateCropAreaInput('5'), isNull);

      final fullFarm = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Rice', plantedDate: DateTime(2026, 12, 11), landArea: 5.0),
        ],
      );
      expect(fullFarm.usedLandArea, 5.0);
      expect(fullFarm.remainingLandArea, 0.0);
      expect(fullFarm.isLandFull, isTrue);

      final err = fullFarm.validateCropAreaInput('1');
      expect(err, isNotNull);
      expect(err, contains('No other crops are allowed'));
    });

    test('allows multiple crops up to exact field area and handles decimal sums', () {
      final afterFirst = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Tomato', plantedDate: DateTime(2026, 12, 11), landArea: 1.1),
        ],
      );
      expect(afterFirst.remainingLandArea, closeTo(3.9, 1e-6));
      expect(afterFirst.isLandFull, isFalse);

      final afterSecond = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Tomato', plantedDate: DateTime(2026, 12, 11), landArea: 1.1),
          PlantedCropModel(cropName: 'Chilli', plantedDate: DateTime(2026, 12, 11), landArea: 2.2),
        ],
      );
      expect(afterSecond.usedLandArea, closeTo(3.3, 1e-6));
      expect(afterSecond.remainingLandArea, closeTo(1.7, 1e-6));
      expect(afterSecond.isLandFull, isFalse);

      expect(afterSecond.validateCropAreaInput('2.0'), contains('available'));
      expect(afterSecond.validateCropAreaInput('1.7'), isNull);

      final fullMulti = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Tomato', plantedDate: DateTime(2026, 12, 11), landArea: 1.1),
          PlantedCropModel(cropName: 'Chilli', plantedDate: DateTime(2026, 12, 11), landArea: 2.2),
          PlantedCropModel(cropName: 'Rice', plantedDate: DateTime(2026, 12, 11), landArea: 1.7),
        ],
      );
      expect(fullMulti.isLandFull, isTrue);
      expect(fullMulti.remainingLandArea, 0.0);
    });

    test('validates edited crop area excluding its own current allocation', () {
      final farm = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Rice', plantedDate: DateTime(2026, 12, 11), landArea: 2.0),
          PlantedCropModel(cropName: 'Wheat', plantedDate: DateTime(2026, 12, 11), landArea: 2.0),
        ],
      );
      expect(farm.remainingAreaFor(excludingCropName: 'Rice'), 3.0);
      expect(farm.validateCropAreaInput('3.5', excludingCropName: 'Rice'), isNotNull);
      expect(farm.validateCropAreaInput('3.0', excludingCropName: 'Rice'), isNull);
    });
  });

  group('showPlantCropAreaDialog widget behavior', () {
    testWidgets('shows invalid error when area exceeds remaining field area, then accepts valid area', (tester) async {
      final farm = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Rice', plantedDate: DateTime(2026, 12, 11), landArea: 3.0),
        ],
      );

      double? result;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () async {
                  result = await showPlantCropAreaDialog(
                    context,
                    farm: farm,
                    cropName: 'Tomato',
                  );
                },
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();

      expect(find.text('Plant Tomato'), findsOneWidget);
      expect(find.text('Available: 2 Acres'), findsOneWidget);

      await tester.enterText(find.byType(TextField), '4');
      await tester.tap(find.text('Confirm Plant'));
      await tester.pumpAndSettle();

      expect(find.textContaining('only 2 Acres available'), findsOneWidget);
      expect(result, isNull);

      await tester.enterText(find.byType(TextField), '2');
      await tester.tap(find.text('Confirm Plant'));
      await tester.pumpAndSettle();

      expect(result, 2.0);
    });

    testWidgets('shows Field Area Full dialog when entire field area is already allocated', (tester) async {
      final fullFarm = _buildFarm(
        landArea: 5.0,
        plantedCrops: [
          PlantedCropModel(cropName: 'Rice', plantedDate: DateTime(2026, 12, 11), landArea: 5.0),
        ],
      );

      double? result = -1;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () async {
                  result = await showPlantCropAreaDialog(
                    context,
                    farm: fullFarm,
                    cropName: 'Wheat',
                  );
                },
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();

      expect(find.text('Field Area Full'), findsOneWidget);
      expect(find.textContaining('No other crops are allowed'), findsOneWidget);

      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(result, isNull);
    });
  });
}
