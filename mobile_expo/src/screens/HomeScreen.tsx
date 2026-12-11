import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { formatArea, getRemainingArea, getUsedLandArea } from '../utils/farmArea';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const {
    userProfile,
    farms,
    selectedFarm,
    weather,
    weatherLoading,
    weatherError,
    marketPrices,
    marketLoading,
    marketError,
    refreshWeather,
    refreshMarket,
    selectFarm,
  } = useApp();

  const [farmModalVisible, setFarmModalVisible] = useState(false);

  const onRefreshAll = async () => {
    await Promise.all([refreshWeather(), refreshMarket()]);
  };

  const quickActions = [
    {
      label: 'Fertilizer',
      icon: 'grass',
      color: Colors.secondaryDark,
      bg: Colors.secondaryContainer,
      route: 'Fertilizer' as const,
    },
    {
      label: 'Weather',
      icon: 'weather-partly-cloudy',
      color: Colors.sky,
      bg: Colors.skyContainer,
      route: 'Weather' as const,
    },
    {
      label: 'Market',
      icon: 'storefront-outline',
      color: Colors.pink,
      bg: Colors.pinkContainer,
      route: 'Market' as const,
    },
    {
      label: 'Profit',
      icon: 'wallet-outline',
      color: Colors.orange,
      bg: Colors.orangeContainer,
      route: 'ProfitAnalyzer' as const,
    },
  ];

  const locationSummary = selectedFarm
    ? [selectedFarm.village, selectedFarm.district || selectedFarm.state].filter(Boolean).join(', ')
    : weather?.cityName || 'Detecting location...';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={weatherLoading || marketLoading} onRefresh={onRefreshAll} />}
    >
      {/* Greeting & Field Switcher Header */}
      <LinearGradient colors={Gradients.primary} style={styles.topHeader}>
        <View style={styles.greetingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.helloText}>Namaste, {userProfile?.name || 'Kisan Farmer'}</Text>
            <Text style={styles.subGreeting}>Live farm weather & mandi dashboard</Text>
          </View>
          <TouchableOpacity
            style={styles.addFieldIconBtn}
            onPress={() => navigation.navigate('ProfileSetup', { addFieldMode: true })}
          >
            <MaterialCommunityIcons name="plus" size={20} color={Colors.white} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.farmPicker}
          onPress={() => (farms.length > 0 ? setFarmModalVisible(true) : navigation.navigate('ProfileSetup'))}
        >
          <MaterialCommunityIcons name="map-marker" size={18} color={Colors.white} />
          <View style={{ flex: 1 }}>
            <Text style={styles.farmPickerTitle} numberOfLines={1}>
              {selectedFarm ? `${selectedFarm.name} • ${selectedFarm.soilType}` : 'Tap to set up your field'}
            </Text>
            <Text style={styles.farmPickerSub} numberOfLines={1}>
              {selectedFarm
                ? `${locationSummary} • ${formatArea(getUsedLandArea(selectedFarm))}/${formatArea(
                    selectedFarm.landArea,
                  )} Ac used`
                : 'Add field location & soil type'}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.white} />
        </TouchableOpacity>
      </LinearGradient>

      <View style={styles.body}>
        {/* Live Weather Card */}
        <TouchableOpacity activeOpacity={0.9} onPress={() => navigation.navigate('Weather')}>
          <LinearGradient colors={Gradients.weather} style={styles.weatherCard}>
            {weatherLoading && !weather ? (
              <View style={styles.weatherLoading}>
                <ActivityIndicator color={Colors.white} />
                <Text style={styles.weatherLoadingText}>Fetching live weather...</Text>
              </View>
            ) : weather ? (
              <>
                <View style={styles.weatherTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.weatherLoc} numberOfLines={1}>
                      {locationSummary}
                    </Text>
                    <Text style={styles.weatherTemp}>{Math.round(weather.temperature)}°C</Text>
                    <Text style={styles.weatherDesc}>
                      {weather.condition} • {weather.season} Season
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="weather-sunny" size={58} color={Colors.white} />
                </View>
                <View style={styles.weatherMetrics}>
                  <Text style={styles.weatherMeta}>💧 {Math.round(weather.humidity)}% Humidity</Text>
                  <Text style={styles.weatherMeta}>💨 {Math.round(weather.windSpeed)} km/h</Text>
                  <Text style={styles.weatherMeta}>☔ {Math.round(weather.rainChance)}% Rain</Text>
                </View>
              </>
            ) : (
              <View style={styles.weatherErrorRow}>
                <Text style={styles.weatherErrorText}>
                  {weatherError || 'Live weather unavailable'}
                </Text>
                <TouchableOpacity style={styles.weatherRetryBtn} onPress={refreshWeather}>
                  <Text style={styles.weatherRetryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
          </LinearGradient>
        </TouchableOpacity>

        {/* Crop Recommendation Banner */}
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.recBanner}
          onPress={() => navigation.navigate('CropRecommendation')}
        >
          <View style={styles.recIconWrap}>
            <MaterialCommunityIcons name="auto-fix" size={26} color={Colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.recTitle}>AI Crop Recommendations</Text>
            <Text style={styles.recSub}>
              ML RandomForest crops matched to your soil, weather & mandi demand
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={24} color={Colors.primaryDark} />
        </TouchableOpacity>

        {/* Quick Actions Grid */}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickGrid}>
          {quickActions.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.quickCard}
              onPress={() => navigation.navigate(item.route)}
            >
              <View style={[styles.quickIconCircle, { backgroundColor: item.bg }]}>
                <MaterialCommunityIcons name={item.icon as any} size={22} color={item.color} />
              </View>
              <Text style={styles.quickLabel}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Live Market Prices Preview */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Live Market Prices</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Market')}>
            <Text style={styles.seeAllText}>See All</Text>
          </TouchableOpacity>
        </View>

        {marketLoading && marketPrices.length === 0 ? (
          <View style={styles.marketBox}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.marketNote}>Loading live AGMARKNET rates...</Text>
          </View>
        ) : marketError && marketPrices.length === 0 ? (
          <View style={styles.marketBox}>
            <Text style={styles.marketErr}>Live AGMARKNET feed unavailable. Tap to retry.</Text>
            <TouchableOpacity style={styles.smallRetryBtn} onPress={refreshMarket}>
              <Text style={styles.smallRetryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          marketPrices.slice(0, 3).map((p) => (
            <TouchableOpacity
              key={p.id}
              style={styles.marketRowCard}
              onPress={() => navigation.navigate('Market')}
            >
              <Text style={{ fontSize: 22 }}>{p.cropIcon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.marketCrop}>{p.cropName}</Text>
                <Text style={styles.marketMandi} numberOfLines={1}>
                  {p.marketName} • {p.location}
                </Text>
              </View>
              <Text style={styles.marketVal}>₹{Math.round(p.modalPrice)}/q</Text>
            </TouchableOpacity>
          ))
        )}

        {/* Farm Field Alerts */}
        {selectedFarm && (
          <View style={styles.alertCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <MaterialCommunityIcons name="bell-ring-outline" size={18} color={Colors.secondaryDark} />
              <Text style={styles.alertTitle}>Field Allocation Status</Text>
            </View>
            <Text style={styles.alertText}>
              {formatArea(getRemainingArea(selectedFarm))} Acres unallocated in {selectedFarm.name} (
              {selectedFarm.plantedCrops.length} active crops planted).
            </Text>
          </View>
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
            <Text style={styles.modalTitle}>Select Farm Field</Text>
            {farms.map((f) => {
              const active = selectedFarm?.id === f.id;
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
                    <Text style={styles.farmOptTitle}>{f.name}</Text>
                    <Text style={styles.farmOptSub}>
                      {f.district}, {f.state} • {formatArea(f.landArea)} Ac ({f.soilType})
                    </Text>
                  </View>
                  {active && (
                    <MaterialCommunityIcons name="check-circle" size={22} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.addNewBtn}
              onPress={() => {
                setFarmModalVisible(false);
                navigation.navigate('ProfileSetup', { addFieldMode: true });
              }}
            >
              <Text style={styles.addNewText}>+ Add New Farm Field</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setFarmModalVisible(false)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { paddingBottom: 32 },
  topHeader: {
    paddingTop: 52,
    paddingBottom: 22,
    paddingHorizontal: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  greetingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  helloText: { fontSize: 21, fontWeight: '800', color: Colors.white },
  subGreeting: { fontSize: 12.5, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  addFieldIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  farmPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  farmPickerTitle: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  farmPickerSub: { color: 'rgba(255,255,255,0.88)', fontSize: 11.5, marginTop: 1 },
  body: { padding: 16, gap: 14 },
  weatherCard: { borderRadius: 22, padding: 18 },
  weatherLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  weatherLoadingText: { color: Colors.white, fontWeight: '600' },
  weatherTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weatherLoc: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '600' },
  weatherTemp: { color: Colors.white, fontSize: 38, fontWeight: '800', marginVertical: 2 },
  weatherDesc: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '500' },
  weatherMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  weatherMeta: { color: Colors.white, fontSize: 12, fontWeight: '600' },
  weatherErrorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weatherErrorText: { color: Colors.white, fontWeight: '600', flex: 1 },
  weatherRetryBtn: { backgroundColor: Colors.white, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  weatherRetryText: { color: Colors.sky, fontWeight: '700', fontSize: 12 },
  recBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.primaryContainer,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  recIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recTitle: { fontSize: 15.5, fontWeight: '800', color: Colors.primaryDark },
  recSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16.5, fontWeight: '800', color: Colors.textPrimary },
  seeAllText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48.3%',
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  quickIconCircle: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  marketBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  marketNote: { color: Colors.textSecondary, fontSize: 12.5 },
  marketErr: { color: Colors.error, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  smallRetryBtn: { backgroundColor: Colors.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  smallRetryText: { color: Colors.white, fontWeight: '700', fontSize: 12.5 },
  marketRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  marketCrop: { fontSize: 14.5, fontWeight: '700', color: Colors.textPrimary },
  marketMandi: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  marketVal: { fontSize: 15, fontWeight: '800', color: Colors.primary },
  alertCard: {
    backgroundColor: Colors.secondaryContainer,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  alertTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.secondaryDark },
  alertText: { fontSize: 12.5, color: Colors.textPrimary },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: Colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, marginBottom: 4 },
  farmOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  farmOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryContainer },
  farmOptTitle: { fontSize: 14.5, fontWeight: '700', color: Colors.textPrimary },
  farmOptSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  addNewBtn: { backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  addNewText: { color: Colors.white, fontWeight: '700' },
  closeBtn: { alignItems: 'center', paddingVertical: 10 },
  closeText: { color: Colors.textSecondary, fontWeight: '600' },
});
