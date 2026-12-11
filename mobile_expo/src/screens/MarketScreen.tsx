import React, { useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { MarketPrice } from '../types/models';
import { normalizeCropName } from '../services/marketParser';

const CATEGORIES = ['All', 'Vegetables', 'Grains', 'Fruits', 'Cash Crops'] as const;
type SortKey = 'distance' | 'priceHigh' | 'priceLow' | 'trend' | 'state';

const SORT_OPTIONS: Array<{
  key: SortKey;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}> = [
  { key: 'priceHigh', label: 'Highest Price', icon: 'arrow-up' },
  { key: 'priceLow', label: 'Lowest Price', icon: 'arrow-down' },
  { key: 'distance', label: 'Nearest Market', icon: 'near-me' },
  { key: 'trend', label: 'Best Trending', icon: 'trending-up' },
  { key: 'state', label: 'My State First', icon: 'map-outline' },
];

export const MarketScreen: React.FC = () => {
  const navigation = useNavigation();
  const { selectedFarm, marketPrices, marketLoading, marketError, refreshMarket, t } = useApp();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortKey>('distance');
  const [sortModalVisible, setSortModalVisible] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={styles.liveHeaderBadge}>
            <View style={styles.liveHeaderDot} />
            <Text style={styles.liveHeaderText}>LIVE</Text>
          </View>
          <TouchableOpacity onPress={() => setSortModalVisible(true)} style={{ padding: 4 }}>
            <MaterialCommunityIcons name="sort" size={22} color={Colors.white} />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation]);

  const plantedNames = useMemo(
    () => (selectedFarm?.plantedCrops ?? []).map((c) => c.cropName.trim()).filter(Boolean),
    [selectedFarm?.plantedCrops],
  );
  const farmDistrict = (selectedFarm?.district ?? '').trim();
  const farmState = (selectedFarm?.state ?? '').trim();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = marketPrices.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (q) {
        return (
          p.cropName.toLowerCase().includes(q) ||
          p.marketName.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const dLow = farmDistrict.toLowerCase();
    const sLow = farmState.toLowerCase();

    return [...list].sort((a, b) => {
      if (sortBy === 'priceHigh') return b.modalPrice - a.modalPrice;
      if (sortBy === 'priceLow') return a.modalPrice - b.modalPrice;
      if (sortBy === 'trend') return b.trendPercentage - a.trendPercentage;
      if (sortBy === 'state') {
        const aIn = sLow && a.location.toLowerCase().includes(sLow) ? 0 : 1;
        const bIn = sLow && b.location.toLowerCase().includes(sLow) ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
      }
      const aDist = dLow && a.location.toLowerCase().includes(dLow);
      const bDist = dLow && b.location.toLowerCase().includes(dLow);
      if (aDist !== bDist) return aDist ? -1 : 1;
      const aSt = sLow && a.location.toLowerCase().includes(sLow);
      const bSt = sLow && b.location.toLowerCase().includes(sLow);
      if (aSt !== bSt) return aSt ? -1 : 1;
      const aKm = a.distance > 0 ? a.distance : 9999;
      const bKm = b.distance > 0 ? b.distance : 9999;
      return aKm - bKm;
    });
  }, [marketPrices, search, selectedCategory, sortBy, farmDistrict, farmState]);

  const { myCropPrices, otherCropPrices } = useMemo(() => {
    if (plantedNames.length === 0) {
      return { myCropPrices: [] as MarketPrice[], otherCropPrices: filtered };
    }
    const mine: MarketPrice[] = [];
    const others: MarketPrice[] = [];
    for (const p of filtered) {
      const pLower = p.cropName.toLowerCase();
      const matched = plantedNames.some((c) => {
        const cLow = c.toLowerCase();
        const normLow = normalizeCropName(c).toLowerCase();
        return pLower.includes(cLow) || (normLow && pLower.includes(normLow));
      });
      if (matched) mine.push(p);
      else others.push(p);
    }
    return { myCropPrices: mine, otherCropPrices: others };
  }, [filtered, plantedNames]);

  const locLabel = [farmDistrict, farmState].filter(Boolean).join(', ');

  return (
    <View style={styles.root}>
      {locLabel ? (
        <View style={styles.topLocBanner}>
          <MaterialCommunityIcons name="map-marker" size={16} color={Colors.primary} />
          <Text style={styles.locText} numberOfLines={1}>
            Markets sorted for your farm: {locLabel}
          </Text>
        </View>
      ) : null}

      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color={Colors.textHint} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search any crop or market price..."
          placeholderTextColor={Colors.textHint}
          style={styles.searchInput}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <TouchableOpacity
              key={cat}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(cat)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {marketLoading && marketPrices.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : marketError && marketPrices.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="cloud-off-outline" size={72} color={Colors.error} />
          <Text style={styles.downTitle}>Server is down</Text>
          <Text style={styles.downSub}>
            Live AGMARKNET market prices could not be loaded right now. Please tap Retry.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={refreshMarket}>
            <MaterialCommunityIcons name="refresh" size={18} color={Colors.white} />
            <Text style={styles.retryText}>{t('Retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={marketLoading} onRefresh={refreshMarket} />}
        >
          {plantedNames.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Live Prices for Your Crops</Text>
              {myCropPrices.length === 0 ? (
                <View style={styles.infoNote}>
                  <MaterialCommunityIcons
                    name="information-outline"
                    size={18}
                    color={Colors.primary}
                  />
                  <Text style={styles.infoNoteText}>
                    No live market data is currently available for your specific crops in your state
                    today. Try checking back tomorrow!
                  </Text>
                </View>
              ) : (
                myCropPrices.map((p) => <PriceCard key={p.id} price={p} />)
              )}
              {otherCropPrices.length > 0 && (
                <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Other Nearby Markets</Text>
              )}
            </>
          )}

          {otherCropPrices.map((p) => (
            <PriceCard key={p.id} price={p} />
          ))}

          {filtered.length === 0 && (
            <View style={styles.emptySearch}>
              <MaterialCommunityIcons name="store-search-outline" size={64} color={Colors.textHint} />
              <Text style={styles.emptySearchText}>{t('No markets found')}</Text>
              <Text style={styles.emptySearchSub}>Try searching for another crop or market</Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Sort By Modal */}
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Sort By</Text>
            {SORT_OPTIONS.map((opt) => {
              const active = sortBy === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={styles.sortRow}
                  onPress={() => {
                    setSortBy(opt.key);
                    setSortModalVisible(false);
                  }}
                >
                  <MaterialCommunityIcons
                    name={opt.icon}
                    size={20}
                    color={active ? Colors.primary : Colors.textSecondary}
                  />
                  <Text style={[styles.sortLabel, active && { color: Colors.primary, fontWeight: '700' }]}>
                    {opt.label}
                  </Text>
                  {active && (
                    <MaterialCommunityIcons name="check" size={20} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const PriceCard: React.FC<{ price: MarketPrice }> = ({ price }) => {
  const [expanded, setExpanded] = useState(false);
  const isPos = price.trendPercentage >= 0;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => setExpanded((e) => !e)}
      style={styles.priceCard}
    >
      <View style={styles.priceTopRow}>
        <View style={styles.iconCircle}>
          <Text style={styles.emoji}>{price.cropIcon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleLine}>
            <Text style={styles.cropName}>{price.cropName}</Text>
            {price.isBestPrice && (
              <View style={styles.bestTag}>
                <Text style={styles.bestTagText}>BEST PRICE</Text>
              </View>
            )}
          </View>
          <Text style={styles.marketName}>{price.marketName}</Text>
          <View style={styles.locRow}>
            <MaterialCommunityIcons name="map-marker-outline" size={12} color={Colors.textSecondary} />
            <Text style={styles.locationName} numberOfLines={1}>
              {price.distance > 0
                ? `${price.location} • ${price.distance.toFixed(1)} km`
                : price.location}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.modalPrice}>₹{Math.trunc(price.modalPrice)}</Text>
          <Text style={styles.modalLabel}>Modal Price</Text>
          <View style={styles.trendRow}>
            <MaterialCommunityIcons
              name={isPos ? 'trending-up' : 'trending-down'}
              size={14}
              color={isPos ? Colors.success : Colors.error}
            />
            <Text style={[styles.trendText, { color: isPos ? Colors.success : Colors.error }]}>
              {Math.abs(price.trendPercentage).toFixed(1)}%
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.rangeRow}>
        <View style={styles.rangeCol}>
          <Text style={styles.rangeTitle}>Min</Text>
          <Text style={[styles.rangeVal, { color: Colors.error }]}>₹{Math.trunc(price.minPrice)}</Text>
        </View>
        <View style={styles.rangeCol}>
          <Text style={styles.rangeTitle}>Modal</Text>
          <Text style={[styles.rangeVal, { color: Colors.primary }]}>
            ₹{Math.trunc(price.modalPrice)}
          </Text>
        </View>
        <View style={styles.rangeCol}>
          <Text style={styles.rangeTitle}>Max</Text>
          <Text style={[styles.rangeVal, { color: Colors.textPrimary }]}>
            ₹{Math.trunc(price.maxPrice)}
          </Text>
        </View>
        <View style={styles.impactPill}>
          <MaterialCommunityIcons name="weather-partly-cloudy" size={12} color="#B45309" />
          <Text style={styles.impactText}>{price.weatherImpact}</Text>
        </View>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={Colors.textSecondary}
        />
      </View>

      {expanded && (
        <View style={styles.adviceBox}>
          {price.historicalPrices.length > 0 && (
            <View style={styles.trendHistoryBox}>
              <Text style={styles.trendHistoryTitle}>7-Day Price Trend</Text>
              <Text style={styles.trendHistoryVals}>
                {price.historicalPrices.map((v) => `₹${Math.trunc(v)}`).join(' → ')}
              </Text>
            </View>
          )}
          <View style={styles.adviceRow}>
            <MaterialCommunityIcons name="auto-fix" size={15} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.adviceTitle}>AI Insight</Text>
              <Text style={styles.adviceText}>{price.aiAdvice}</Text>
            </View>
          </View>
          <View style={styles.adviceRow}>
            <MaterialCommunityIcons name="clock-outline" size={15} color={Colors.sky} />
            <View style={{ flex: 1 }}>
              <Text style={styles.adviceTitle}>Best Time to Sell</Text>
              <Text style={styles.adviceText}>{price.bestTimeToSell}</Text>
            </View>
          </View>
          <View style={styles.cardFooter}>
            <View style={styles.liveTag}>
              <Text style={styles.liveTagText}>LIVE</Text>
            </View>
            <Text style={styles.updatedNowText}>Updated just now</Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  liveHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  liveHeaderDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#A7F3D0' },
  liveHeaderText: { color: Colors.white, fontSize: 10.5, fontWeight: '800' },
  topLocBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryContainer,
    marginHorizontal: 14,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  locText: { fontSize: 12.5, fontWeight: '600', color: Colors.primaryDark, flex: 1 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 14,
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: Colors.textPrimary },
  chipRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  downTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  downSub: { fontSize: 13.5, color: Colors.textSecondary, textAlign: 'center', maxWidth: 300 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 11,
    marginTop: 6,
  },
  retryText: { color: Colors.white, fontWeight: '700' },
  listContent: { padding: 14, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  infoNote: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
  },
  infoNoteText: { flex: 1, fontSize: 12.5, color: Colors.primaryDark },
  priceCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  priceTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 22 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cropName: { fontSize: 15.5, fontWeight: '700', color: Colors.textPrimary },
  bestTag: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  bestTagText: { fontSize: 9.5, fontWeight: '800', color: Colors.white },
  marketName: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginTop: 2 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  locationName: { fontSize: 11.5, color: Colors.textHint, flexShrink: 1 },
  modalPrice: { fontSize: 19, fontWeight: '800', color: Colors.primary },
  modalLabel: { fontSize: 10.5, color: Colors.textSecondary },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  trendText: { fontSize: 11, fontWeight: '700' },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 6,
  },
  rangeCol: { alignItems: 'center' },
  rangeTitle: { fontSize: 10, color: Colors.textHint },
  rangeVal: { fontSize: 12.5, fontWeight: '700' },
  impactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  impactText: { fontSize: 10.5, fontWeight: '600', color: '#B45309' },
  adviceBox: {
    marginTop: 10,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  trendHistoryBox: {
    backgroundColor: Colors.white,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  trendHistoryTitle: { fontSize: 11.5, fontWeight: '700', color: Colors.textPrimary },
  trendHistoryVals: { fontSize: 11.5, color: Colors.primary, marginTop: 2 },
  adviceRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  adviceTitle: { fontSize: 11.5, fontWeight: '700', color: Colors.textPrimary },
  adviceText: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveTag: {
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  liveTagText: { fontSize: 10, fontWeight: '800', color: Colors.primary },
  updatedNowText: { fontSize: 11, color: Colors.textHint },
  emptySearch: { alignItems: 'center', padding: 36, gap: 6 },
  emptySearchText: { fontSize: 16, fontWeight: '700', color: Colors.textSecondary },
  emptySearchSub: { fontSize: 13, color: Colors.textHint },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    gap: 6,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  sortLabel: { flex: 1, fontSize: 15, color: Colors.textPrimary },
});
