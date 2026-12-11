import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { MarketPrice } from '../types/models';
import { normalizeCropName } from '../services/marketParser';

const CATEGORIES = ['All', 'Vegetables', 'Grains', 'Fruits', 'Cash Crops'] as const;

export const MarketScreen: React.FC = () => {
  const {
    selectedFarm,
    marketPrices,
    marketLoading,
    marketError,
    marketLastUpdated,
    refreshMarket,
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [sortBy, setSortBy] = useState<'distance' | 'price'>('distance');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const farmCropSet = useMemo(() => {
    const names = selectedFarm?.plantedCrops.map((c) => normalizeCropName(c.cropName).toLowerCase()) ?? [];
    return new Set(names.filter(Boolean));
  }, [selectedFarm]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = marketPrices.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (q && !p.cropName.toLowerCase().includes(q) && !p.marketName.toLowerCase().includes(q) && !p.location.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === 'price' ? b.modalPrice - a.modalPrice : a.distance - b.distance,
    );
  }, [marketPrices, search, selectedCategory, sortBy]);

  const myCropPrices = useMemo(
    () =>
      filtered.filter((p) =>
        farmCropSet.has(normalizeCropName(p.cropName).toLowerCase()),
      ),
    [filtered, farmCropSet],
  );

  const otherPrices = useMemo(
    () =>
      filtered.filter(
        (p) => !farmCropSet.has(normalizeCropName(p.cropName).toLowerCase()),
      ),
    [filtered, farmCropSet],
  );

  return (
    <View style={styles.root}>
      <View style={styles.topSection}>
        <View style={styles.contextBanner}>
          <MaterialCommunityIcons name="map-marker-outline" size={16} color={Colors.primaryDark} />
          <Text style={styles.contextText} numberOfLines={1}>
            Markets sorted for {selectedFarm ? `${selectedFarm.district}, ${selectedFarm.state}` : 'India'}
          </Text>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveBadgeText}>LIVE</Text>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color={Colors.textHint} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search crop or mandi..."
              placeholderTextColor={Colors.textHint}
              style={styles.searchInput}
            />
          </View>
          <TouchableOpacity
            style={styles.sortBtn}
            onPress={() => setSortBy((s) => (s === 'distance' ? 'price' : 'distance'))}
          >
            <MaterialCommunityIcons name="sort" size={18} color={Colors.primary} />
            <Text style={styles.sortText}>{sortBy === 'distance' ? 'Nearest' : 'Highest ₹'}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {marketLoading && marketPrices.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching live AGMARKNET mandi prices...</Text>
        </View>
      ) : marketError && marketPrices.length === 0 ? (
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="cloud-off-outline" size={64} color={Colors.error} />
          <Text style={styles.downTitle}>Server is down</Text>
          <Text style={styles.downSub}>
            Live AGMARKNET market prices could not be loaded right now. Please tap Retry.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={refreshMarket}>
            <MaterialCommunityIcons name="refresh" size={18} color={Colors.white} />
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={marketLoading} onRefresh={refreshMarket} />}
        >
          {marketLastUpdated && (
            <Text style={styles.updatedNote}>
              Live feed updated {new Date(marketLastUpdated).toLocaleTimeString('en-IN')}
            </Text>
          )}

          {farmCropSet.size > 0 && (
            <>
              <Text style={styles.sectionTitle}>Live Prices for Your Crops</Text>
              {myCropPrices.length > 0 ? (
                myCropPrices.map((p) => (
                  <PriceCard
                    key={p.id}
                    price={p}
                    expanded={expandedId === p.id}
                    onToggle={() => setExpandedId(expandedId === p.id ? null : p.id)}
                  />
                ))
              ) : (
                <View style={styles.infoNote}>
                  <Text style={styles.infoNoteText}>
                    No live AGMARKNET arrival matched your planted crops in this batch yet. See nearby
                    mandis below.
                  </Text>
                </View>
              )}
            </>
          )}

          {otherPrices.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Other Nearby Markets</Text>
              {otherPrices.map((p) => (
                <PriceCard
                  key={p.id}
                  price={p}
                  expanded={expandedId === p.id}
                  onToggle={() => setExpandedId(expandedId === p.id ? null : p.id)}
                />
              ))}
            </>
          )}

          {filtered.length === 0 && (
            <View style={styles.centerBox}>
              <MaterialCommunityIcons name="store-search-outline" size={56} color={Colors.textHint} />
              <Text style={styles.downTitle}>No markets found</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const PriceCard: React.FC<{ price: MarketPrice; expanded: boolean; onToggle: () => void }> = ({
  price,
  expanded,
  onToggle,
}) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onToggle}
    style={[styles.card, price.isBestPrice && styles.cardBest]}
  >
    <View style={styles.cardHeader}>
      <View style={styles.emojiCircle}>
        <Text style={{ fontSize: 22 }}>{price.cropIcon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.cropName}>{price.cropName}</Text>
          {price.isBestPrice && (
            <View style={styles.bestTag}>
              <Text style={styles.bestTagText}>BEST</Text>
            </View>
          )}
        </View>
        <Text style={styles.marketName}>{price.marketName}</Text>
        <Text style={styles.locText}>{price.location}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.modalPrice}>₹{Math.round(price.modalPrice)}</Text>
        <Text style={styles.quintalLabel}>/ quintal</Text>
      </View>
    </View>

    <View style={styles.minMaxRow}>
      <Text style={styles.minMaxText}>Min: ₹{Math.round(price.minPrice)}</Text>
      <Text style={styles.minMaxText}>Max: ₹{Math.round(price.maxPrice)}</Text>
      <Text style={styles.minMaxText}>
        {new Date(price.updatedTime).toLocaleDateString('en-IN')}
      </Text>
    </View>

    {expanded && (
      <View style={styles.adviceBox}>
        <Text style={styles.adviceText}>{price.aiAdvice}</Text>
      </View>
    )}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topSection: { backgroundColor: Colors.white, padding: 14, borderBottomWidth: 1, borderBottomColor: Colors.divider },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 10,
  },
  contextText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: Colors.primaryDark },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#A5D6A7' },
  liveBadgeText: { color: Colors.white, fontSize: 10, fontWeight: '800' },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: Colors.textPrimary },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.primaryContainer,
  },
  sortText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  chipsRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: Colors.surfaceVariant,
  },
  chipActive: { backgroundColor: Colors.primary },
  chipText: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  listContent: { padding: 16, paddingBottom: 32 },
  updatedNote: { fontSize: 11.5, color: Colors.textSecondary, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginVertical: 10 },
  infoNote: { backgroundColor: Colors.surfaceVariant, borderRadius: 12, padding: 12, marginBottom: 8 },
  infoNoteText: { fontSize: 12.5, color: Colors.textSecondary },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cardBest: { borderColor: Colors.primary, borderWidth: 1.5 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emojiCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropName: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  bestTag: { backgroundColor: Colors.primaryContainer, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  bestTagText: { fontSize: 9.5, fontWeight: '800', color: Colors.primaryDark },
  marketName: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginTop: 2 },
  locText: { fontSize: 11.5, color: Colors.textHint },
  modalPrice: { fontSize: 18, fontWeight: '800', color: Colors.primary },
  quintalLabel: { fontSize: 10.5, color: Colors.textHint },
  minMaxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  minMaxText: { fontSize: 11.5, color: Colors.textSecondary, fontWeight: '500' },
  adviceBox: { marginTop: 10, backgroundColor: Colors.background, borderRadius: 10, padding: 10 },
  adviceText: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 12 },
  loadingText: { color: Colors.textSecondary, fontSize: 13 },
  downTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  downSub: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: { color: Colors.white, fontWeight: '700' },
});
