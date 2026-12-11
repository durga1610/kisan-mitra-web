import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { MarketPrice } from '../types/models';
import { formatArea } from '../utils/farmArea';
import { normalizeCropName } from '../services/marketParser';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatTodayDate(): string {
  return new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const {
    userProfile,
    farms,
    selectedFarm,
    weather,
    weatherLoading,
    weatherError,
    detectedLocationName,
    marketPrices,
    marketLoading,
    refreshWeather,
    refreshMarket,
    selectFarm,
    signOutUser,
    t,
  } = useApp();

  const [farmModalVisible, setFarmModalVisible] = useState(false);

  const onRefreshAll = async () => {
    await Promise.all([refreshWeather(true), refreshMarket()]);
  };

  const quickActions = [
    {
      label: t('Fertilizer'),
      icon: 'grass' as const,
      color: Colors.secondaryDark,
      bg: Colors.secondaryContainer,
      route: 'Fertilizer' as const,
    },
    {
      label: t('Weather'),
      icon: 'weather-partly-cloudy' as const,
      color: Colors.sky,
      bg: Colors.skyContainer,
      route: 'Weather' as const,
    },
    {
      label: t('Market'),
      icon: 'storefront-outline' as const,
      color: Colors.pink,
      bg: Colors.pinkContainer,
      route: 'Market' as const,
    },
    {
      label: t('Profit'),
      icon: 'wallet-outline' as const,
      color: Colors.orange,
      bg: Colors.orangeContainer,
      route: 'ProfitAnalyzer' as const,
    },
  ];

  const locationSummary = selectedFarm
    ? [selectedFarm.village, selectedFarm.district, selectedFarm.state]
        .filter((s) => Boolean(s && s.trim()))
        .join(', ') || 'Unknown Location'
    : detectedLocationName || 'Unknown Location';

  const handleLogout = () => {
    Alert.alert(t('Logout'), t('Are you sure you want to log out of your account?'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Yes, Logout'), style: 'destructive', onPress: () => signOutUser() },
    ]);
  };

  // Match Flutter MarketPricesCard grouping ("Your Crops" max 3 + "Other Markets" fill up to 5)
  const plantedCrops = selectedFarm?.plantedCrops.map((c) => c.cropName) ?? [];
  const hasPlanted = plantedCrops.length > 0;
  const farmDistLow = (selectedFarm?.district ?? '').trim().toLowerCase();
  const farmStateLow = (selectedFarm?.state ?? '').trim().toLowerCase();

  type MyCropRow =
    | { kind: 'price'; item: MarketPrice }
    | { kind: 'empty'; cropName: string };

  const myCropRows: MyCropRow[] = [];
  const uniqueMyNames = new Set<string>();

  if (hasPlanted) {
    for (const cropName of plantedCrops.slice(0, 3)) {
      const cLower = cropName.toLowerCase();
      const normLower = normalizeCropName(cropName).toLowerCase();
      const matches = marketPrices.filter((p) => {
        const pLower = p.cropName.toLowerCase();
        return pLower.includes(cLower) || (normLower && pLower.includes(normLower));
      });
      if (matches.length > 0) {
        matches.sort((a, b) => {
          const aDist = farmDistLow && a.location.toLowerCase().includes(farmDistLow);
          const bDist = farmDistLow && b.location.toLowerCase().includes(farmDistLow);
          if (aDist !== bDist) return aDist ? -1 : 1;
          const aState = farmStateLow && a.location.toLowerCase().includes(farmStateLow);
          const bState = farmStateLow && b.location.toLowerCase().includes(farmStateLow);
          if (aState !== bState) return aState ? -1 : 1;
          const aKm = a.distance > 0 ? a.distance : 9999;
          const bKm = b.distance > 0 ? b.distance : 9999;
          return aKm - bKm;
        });
        const best = matches[0];
        if (!uniqueMyNames.has(best.cropName)) {
          uniqueMyNames.add(best.cropName);
          myCropRows.push({ kind: 'price', item: best });
        }
      } else {
        myCropRows.push({ kind: 'empty', cropName });
      }
    }
  }

  const seenOtherNames = new Set<string>();
  const otherDisplayPrices: MarketPrice[] = [];
  for (const p of marketPrices) {
    if (otherDisplayPrices.length >= Math.max(0, 5 - myCropRows.length)) break;
    if (!uniqueMyNames.has(p.cropName) && !seenOtherNames.has(p.cropName)) {
      seenOtherNames.add(p.cropName);
      otherDisplayPrices.push(p);
    }
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={weatherLoading || marketLoading} onRefresh={onRefreshAll} />
      }
    >
      {/* Dashboard Header */}
      <LinearGradient colors={Gradients.primary} style={styles.topHeader}>
        <View style={styles.greetingRow}>
          <View style={styles.avatarCircle}>
            <MaterialCommunityIcons name="account" size={24} color={Colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.helloText}>{t(getTimeGreeting())}</Text>
            <View style={styles.nameSwitchRow}>
              <Text style={styles.farmerName} numberOfLines={1}>
                {userProfile?.name || t('Farmer')}
              </Text>
              {farms.length > 0 && (
                <TouchableOpacity
                  style={styles.switchChip}
                  onPress={() => setFarmModalVisible(true)}
                >
                  <MaterialCommunityIcons name="swap-horizontal" size={14} color={Colors.white} />
                  <Text style={styles.switchChipText}>{t('Switch')}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
          <TouchableOpacity style={styles.logoutIconBtn} onPress={handleLogout}>
            <MaterialCommunityIcons name="logout" size={20} color={Colors.white} />
          </TouchableOpacity>
        </View>

        <View style={styles.headerMetaRow}>
          <MaterialCommunityIcons name="calendar-today" size={13} color="rgba(255,255,255,0.75)" />
          <Text style={styles.headerDateText}>{formatTodayDate()}</Text>
        </View>
        <View style={[styles.headerMetaRow, { marginTop: 4 }]}>
          <MaterialCommunityIcons name="map-marker" size={13} color="rgba(255,255,255,0.85)" />
          <Text style={styles.headerLocText} numberOfLines={1}>
            {locationSummary}
          </Text>
          <Text style={styles.headerDivider}>|</Text>
          <MaterialCommunityIcons name="terrain" size={13} color="rgba(255,255,255,0.85)" />
          <Text style={styles.headerAreaText}>
            {selectedFarm ? `${formatArea(selectedFarm.landArea)} ${t('Acres')}` : `0 ${t('Acres')}`}
          </Text>
        </View>
      </LinearGradient>

      {/* Weather Card */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => navigation.navigate('Weather')}
        style={styles.weatherWrap}
      >
        <LinearGradient colors={Gradients.weather} style={styles.weatherCard}>
          <View style={styles.weatherTopRow}>
            <View style={styles.weatherLocRow}>
              <MaterialCommunityIcons name="map-marker" size={15} color={Colors.white} />
              <Text style={styles.weatherLoc} numberOfLines={1}>
                {locationSummary}
              </Text>
            </View>
            <View style={styles.todayPill}>
              <Text style={styles.todayPillText}>{t('Today')}</Text>
            </View>
          </View>

          <View style={styles.weatherTempRow}>
            <Text style={styles.tempText}>
              {weather ? `${Math.trunc(weather.temperature)}°C` : '--°C'}
            </Text>
            <View style={styles.conditionCol}>
              <MaterialCommunityIcons name="weather-cloudy" size={26} color={Colors.white} />
              <Text style={styles.condText}>{weather ? t(weather.condition) : '--'}</Text>
            </View>
          </View>

          <View style={styles.weatherStatsRow}>
            <View style={styles.weatherStatCol}>
              <MaterialCommunityIcons name="water-outline" size={16} color="rgba(255,255,255,0.75)" />
              <Text style={styles.weatherStatVal}>
                {weather ? `${Math.trunc(weather.humidity)}%` : '--%'}
              </Text>
              <Text style={styles.weatherStatLabel}>{t('Humidity')}</Text>
            </View>
            <View style={styles.weatherDivider} />
            <View style={styles.weatherStatCol}>
              <MaterialCommunityIcons name="weather-windy" size={16} color="rgba(255,255,255,0.75)" />
              <Text style={styles.weatherStatVal}>
                {weather ? `${Math.trunc(weather.windSpeed)} km/h` : '-- km/h'}
              </Text>
              <Text style={styles.weatherStatLabel}>{t('Wind')}</Text>
            </View>
            <View style={styles.weatherDivider} />
            <View style={styles.weatherStatCol}>
              <MaterialCommunityIcons name="umbrella-outline" size={16} color="rgba(255,255,255,0.75)" />
              <Text style={styles.weatherStatVal}>
                {weather ? `${Math.trunc(weather.rainChance)}%` : '--%'}
              </Text>
              <Text style={styles.weatherStatLabel}>{t('Rain')}</Text>
            </View>
          </View>
        </LinearGradient>
      </TouchableOpacity>

      {!weather && weatherError && (
        <View style={styles.weatherErrorCard}>
          <MaterialCommunityIcons name="cloud-off-outline" size={20} color={Colors.error} />
          <Text style={styles.weatherErrorText}>{t(weatherError)}</Text>
          <TouchableOpacity onPress={() => refreshWeather(true)} disabled={weatherLoading}>
            <Text style={styles.retryLink}>{t('Retry')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Farm Summary Cards Row */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <View style={[styles.summaryIconCircle, { backgroundColor: '#FFF3E0' }]}>
            <MaterialCommunityIcons name="terrain" size={18} color="#FB8C00" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryLabel}>{t('Farm Area')}</Text>
            <Text style={styles.summaryVal}>
              {selectedFarm ? `${formatArea(selectedFarm.landArea)} ${t('Acres')}` : `0 ${t('Acres')}`}
            </Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <View style={[styles.summaryIconCircle, { backgroundColor: '#E8F5E9' }]}>
            <MaterialCommunityIcons name="sprout" size={18} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryLabel}>{t('Active Crop')}</Text>
            <Text style={styles.summaryVal}>{selectedFarm?.preferredCrops.length ?? 0}</Text>
          </View>
        </View>
      </View>

      {/* AI Recommendation Banner */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => navigation.navigate('CropRecommendation')}
        style={styles.recBannerWrap}
      >
        <LinearGradient colors={Gradients.primary} style={styles.recBanner}>
          <View style={{ flex: 1 }}>
            <View style={styles.recTitleRow}>
              <MaterialCommunityIcons name="auto-fix" size={16} color={Colors.white} />
              <Text style={styles.recBadge}>{t('AI Recommendation')}</Text>
            </View>
            <Text style={styles.recHeading}>{t('What should you plant next?')}</Text>
            <View style={styles.getAdvicePill}>
              <Text style={styles.getAdviceText}>{t('Get Advice')}</Text>
            </View>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={26} color={Colors.white} />
        </LinearGradient>
      </TouchableOpacity>

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>{t('Quick Actions')}</Text>
      <View style={styles.quickGrid}>
        {quickActions.map((qa) => (
          <TouchableOpacity
            key={qa.route}
            style={styles.quickCard}
            onPress={() => navigation.navigate(qa.route)}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: qa.bg }]}>
              <MaterialCommunityIcons name={qa.icon} size={24} color={qa.color} />
            </View>
            <Text style={styles.quickLabel}>{qa.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Live Market Snapshot */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('Market Price')}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Market')}>
          <Text style={styles.seeAll}>{t('View All')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.marketCardBox}>
        {marketLoading && marketPrices.length === 0 ? (
          <View style={{ padding: 36, alignItems: 'center' }}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : !hasPlanted && otherDisplayPrices.length === 0 ? (
          <TouchableOpacity style={{ padding: 20, alignItems: 'center' }} onPress={refreshMarket}>
            <Text style={styles.emptyMandiText}>{t('Govt API data currently unavailable')}</Text>
            <Text style={[styles.retryLink, { marginTop: 6 }]}>{t('Retry')}</Text>
          </TouchableOpacity>
        ) : (
          <>
            {hasPlanted && (
              <>
                <Text style={[styles.marketSubHeading, { color: Colors.primary }]}>
                  {t('Your Crops')}
                </Text>
                {myCropRows.map((row, idx) =>
                  row.kind === 'price' ? (
                    <MarketMiniRow key={`my-${row.item.id}-${idx}`} item={row.item} />
                  ) : (
                    <View key={`empty-${row.cropName}-${idx}`} style={styles.marketRow}>
                      <View style={[styles.cropEmojiBox, { backgroundColor: '#F3F4F6' }]}>
                        <MaterialCommunityIcons name="grass" size={20} color="#9CA3AF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.marketCrop}>
                          {row.cropName.charAt(0).toUpperCase() + row.cropName.slice(1).toLowerCase()}
                        </Text>
                        <Text style={styles.emptySubText}>
                          {selectedFarm?.state
                            ? t(`No data in ${selectedFarm.state}`)
                            : t('Govt API data currently unavailable')}
                        </Text>
                      </View>
                      <Text style={styles.dashPrice}>--</Text>
                    </View>
                  ),
                )}
              </>
            )}

            {otherDisplayPrices.length > 0 && (
              <>
                <Text style={[styles.marketSubHeading, { color: Colors.textSecondary }]}>
                  {t('Other Markets')}
                </Text>
                {otherDisplayPrices.map((item) => (
                  <MarketMiniRow key={`other-${item.id}`} item={item} />
                ))}
              </>
            )}
          </>
        )}
      </View>

      {/* Farm Selector Modal */}
      <Modal
        visible={farmModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFarmModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{t('Select Field')}</Text>
            {farms.map((f) => {
              const active = f.id === selectedFarm?.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.farmOption, active && styles.farmOptionActive]}
                  onPress={async () => {
                    await selectFarm(f.id);
                    setFarmModalVisible(false);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.farmOptionTitle}>{f.name}</Text>
                    <Text style={styles.farmOptionSub}>
                      {f.district}, {f.state} • {formatArea(f.landArea)} {t('Acres')}
                    </Text>
                  </View>
                  {active && (
                    <MaterialCommunityIcons name="check-circle" size={22} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.addFarmBtn}
              onPress={() => {
                setFarmModalVisible(false);
                navigation.navigate('ProfileSetup', { addFieldMode: true });
              }}
            >
              <Text style={styles.addFarmBtnText}>{t('Add New Field')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeModalBtn} onPress={() => setFarmModalVisible(false)}>
              <Text style={styles.closeModalText}>{t('Cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const MarketMiniRow: React.FC<{ item: MarketPrice }> = ({ item }) => {
  const isPos = item.trendPercentage >= 0;
  return (
    <View style={styles.marketRow}>
      <View style={styles.cropEmojiBox}>
        <Text style={styles.cropEmoji}>{item.cropIcon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.marketCrop}>{item.cropName}</Text>
        <Text style={styles.marketSub} numberOfLines={1}>
          {item.distance > 0
            ? `${item.marketName} • ${item.location} (${item.distance.toFixed(0)} km)`
            : `${item.marketName} • ${item.location}`}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.marketModal}>₹{Math.trunc(item.modalPrice)}/q</Text>
        <View style={styles.trendRow}>
          <MaterialCommunityIcons
            name={isPos ? 'trending-up' : 'trending-down'}
            size={13}
            color={isPos ? Colors.success : Colors.error}
          />
          <Text style={[styles.trendTxt, { color: isPos ? Colors.success : Colors.error }]}>
            {Math.abs(item.trendPercentage).toFixed(1)}%
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { paddingBottom: 32 },
  topHeader: {
    paddingTop: 50,
    paddingHorizontal: 18,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helloText: { fontSize: 12.5, color: 'rgba(255,255,255,0.85)' },
  nameSwitchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  farmerName: { fontSize: 18, fontWeight: '700', color: Colors.white, flexShrink: 1 },
  switchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  switchChipText: { fontSize: 11, fontWeight: '600', color: Colors.white },
  logoutIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  headerDateText: { fontSize: 12, color: 'rgba(255,255,255,0.82)' },
  headerLocText: { fontSize: 12, color: Colors.white, fontWeight: '500', flex: 1 },
  headerDivider: { color: 'rgba(255,255,255,0.35)', fontSize: 12 },
  headerAreaText: { fontSize: 12, color: Colors.white, fontWeight: '600' },

  weatherWrap: { marginHorizontal: 16, marginTop: 16 },
  weatherCard: { borderRadius: 20, padding: 18 },
  weatherTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  weatherLocRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  weatherLoc: { color: Colors.white, fontWeight: '600', fontSize: 13 },
  todayPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  todayPillText: { color: Colors.white, fontSize: 11, fontWeight: '600' },
  weatherTempRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 14 },
  tempText: { fontSize: 48, fontWeight: '700', color: Colors.white, lineHeight: 54 },
  conditionCol: { paddingBottom: 6, gap: 2 },
  condText: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.92)' },
  weatherStatsRow: { flexDirection: 'row', alignItems: 'center' },
  weatherStatCol: { flex: 1, alignItems: 'center' },
  weatherStatVal: { fontSize: 13, fontWeight: '700', color: Colors.white, marginTop: 4 },
  weatherStatLabel: { fontSize: 10.5, color: 'rgba(255,255,255,0.75)' },
  weatherDivider: { width: 1, height: 34, backgroundColor: 'rgba(255,255,255,0.25)' },

  weatherErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: Colors.errorContainer,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  weatherErrorText: { flex: 1, fontSize: 12, fontWeight: '600', color: Colors.error },
  retryLink: { fontSize: 12.5, fontWeight: '700', color: Colors.primary },

  summaryRow: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginTop: 16 },
  summaryCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.white,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  summaryIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryLabel: { fontSize: 11, color: Colors.textSecondary },
  summaryVal: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginTop: 1 },

  recBannerWrap: { marginHorizontal: 16, marginTop: 16 },
  recBanner: {
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recBadge: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.92)' },
  recHeading: { fontSize: 18, fontWeight: '700', color: Colors.white, marginTop: 6 },
  getAdvicePill: {
    alignSelf: 'flex-start',
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  getAdviceText: { color: Colors.white, fontSize: 12, fontWeight: '600' },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: 16,
  },
  seeAll: { color: Colors.primary, fontWeight: '600', fontSize: 13, marginTop: 10 },
  quickGrid: { flexDirection: 'row', paddingHorizontal: 12, gap: 8 },
  quickCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  quickIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickLabel: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary },

  marketCardBox: {
    marginHorizontal: 16,
    backgroundColor: Colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  marketSubHeading: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  marketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  cropEmojiBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropEmoji: { fontSize: 20 },
  marketCrop: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  marketSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  emptySubText: { fontSize: 11, color: Colors.textSecondary, fontStyle: 'italic', marginTop: 2 },
  emptyMandiText: { fontSize: 13, color: Colors.textSecondary },
  dashPrice: { fontSize: 14, fontWeight: '700', color: Colors.textHint },
  marketModal: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  trendTxt: { fontSize: 11.5, fontWeight: '600' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  farmOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  farmOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryContainer },
  farmOptionTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  farmOptionSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  addFarmBtn: {
    backgroundColor: Colors.primaryContainer,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  addFarmBtnText: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
  closeModalBtn: { paddingVertical: 12, alignItems: 'center' },
  closeModalText: { color: Colors.textSecondary, fontWeight: '600' },
});
