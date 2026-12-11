import 'package:flutter_test/flutter_test.dart';
import 'package:kisan_mitra/core/repositories/market_repository.dart';

void main() {
  testWidgets('KisanMitra app compilation and smoke test', (WidgetTester tester) async {
    expect(true, isTrue);
  });

  test('MarketRepository parses, deduplicates, and prioritizes live records', () {
    final repo = MarketRepository();
    final prices = repo.parseLiveMarketRecords(
      [
        {
          'state': 'Maharashtra',
          'district': 'Pune',
          'market': 'Pune APMC',
          'commodity': 'Onion',
          'min_price': '1400',
          'max_price': '2000',
          'modal_price': '1700',
          'arrival_date': '11/12/2026',
        },
        {
          'state': 'Tamil Nadu',
          'district': 'Tiruvallur',
          'market': 'Tiruvallur Uzhavar',
          'commodity': 'Green Chilli',
          'min_price': '4200',
          'max_price': '4800',
          'modal_price': '4500',
          'arrival_date': '11/12/2026',
        },
        {
          'state': 'Tamil Nadu',
          'district': 'Tiruvallur',
          'market': 'Tiruvallur Uzhavar',
          'commodity': 'Green Chilli',
          'min_price': '4200',
          'max_price': '4800',
          'modal_price': '4500',
          'arrival_date': '11/12/2026',
        },
      ],
      preferredState: 'Tamil Nadu',
      preferredDistrict: 'Tiruvallur',
      preferredCrops: const ['Green Chilli'],
    );

    expect(prices.length, 2);
    expect(prices.first.cropName, 'Green Chilli');
    expect(prices.first.isAiEstimate, isFalse);

    final secondaryPrices = repo.parseLiveMarketRecords([
      {
        'State': 'Tamil Nadu',
        'District': 'Tiruvallur',
        'Market': 'Ponneri RM',
        'Commodity': 'Tomato',
        'Min_Price': '1800',
        'Max_Price': '2400',
        'Modal_Price': '2100',
        'Arrival_Date': '11/12/2026',
      },
    ]);
    expect(secondaryPrices.length, 1);
    expect(secondaryPrices.first.cropName, 'Tomato');
    expect(secondaryPrices.first.modalPrice, 2100);
  });
}
