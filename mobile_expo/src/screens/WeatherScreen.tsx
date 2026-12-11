import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Weather'>;

export const WeatherScreen: React.FC<Props> = ({ navigation }) => {
  const { selectedFarm, weather, weatherLoading, weatherError, refreshWeather } = useApp();

  const locationLabel = selectedFarm
    ? [selectedFarm.village, selectedFarm.district || selectedFarm.state].filter(Boolean).join(', ')
    : weather?.cityName || 'Current Location';

  if (weatherLoading && !weather) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading live weather...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={weatherLoading} onRefresh={refreshWeather} />}
    >
      {weatherError && (
        <View style={styles.errorBanner}>
          <MaterialCommunityIcons name="cloud-off-outline" size={20} color={Colors.error} />
          <Text style={styles.errorBannerText}>{weatherError}</Text>
        </View>
      )}

      {weather && (
        <View style={styles.liveBanner}>
          <MaterialCommunityIcons name="check-circle-outline" size={20} color={Colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveTitle}>Live Weather Updated</Text>
            <Text style={styles.liveSub}>Location: {locationLabel}</Text>
          </View>
        </View>
      )}

      {weather ? (
        <>
          <LinearGradient colors={Gradients.primary} style={styles.mainCard}>
            <View style={styles.mainTop}>
              <View>
                <Text style={styles.temp}>{Math.round(weather.temperature)}°</Text>
                <Text style={styles.condition}>{weather.condition}</Text>
                <Text style={styles.desc}>{weather.description}</Text>
              </View>
              <MaterialCommunityIcons name="weather-partly-cloudy" size={78} color={Colors.white} />
            </View>
            <View style={styles.divider} />
            <View style={styles.quickRow}>
              <View style={styles.quickItem}>
                <MaterialCommunityIcons name="water-outline" size={20} color={Colors.white} />
                <Text style={styles.quickVal}>{Math.round(weather.rainChance)}%</Text>
                <Text style={styles.quickLbl}>Rain</Text>
              </View>
              <View style={styles.quickItem}>
                <MaterialCommunityIcons name="weather-windy" size={20} color={Colors.white} />
                <Text style={styles.quickVal}>{Math.round(weather.windSpeed)} km/h</Text>
                <Text style={styles.quickLbl}>Wind</Text>
              </View>
              <View style={styles.quickItem}>
                <MaterialCommunityIcons name="sprout-outline" size={20} color={Colors.white} />
                <Text style={styles.quickVal}>{weather.season}</Text>
                <Text style={styles.quickLbl}>Season</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.grid}>
            <MetricBox
              icon="water-percent"
              label="Humidity"
              value={`${Math.round(weather.humidity)}%`}
              color={Colors.sky}
            />
            <MetricBox
              icon="weather-windy"
              label="Wind Speed"
              value={`${Math.round(weather.windSpeed)} km/h`}
              color="#FB8C00"
            />
            <MetricBox
              icon="umbrella-outline"
              label="Rain Chance"
              value={`${Math.round(weather.rainChance)}%`}
              color="#8E24AA"
            />
            <MetricBox
              icon="leaf"
              label="Season"
              value={weather.season}
              color={Colors.primary}
            />
          </View>

          <TouchableOpacity
            style={styles.forecastCard}
            onPress={() => navigation.navigate('WeeklyForecast')}
          >
            <View style={styles.forecastIconWrap}>
              <MaterialCommunityIcons name="calendar-month" size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.forecastTitle}>View Weekly Forecast</Text>
              <Text style={styles.forecastSub}>See 7-day agricultural weather trends</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={Colors.textHint} />
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons name="cloud-off-outline" size={56} color={Colors.textHint} />
          <Text style={styles.emptyTitle}>Weather data not available</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={refreshWeather}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

const MetricBox: React.FC<{ icon: any; label: string; value: string; color: string }> = ({
  icon,
  label,
  value,
  color,
}) => (
  <View style={styles.metricCard}>
    <View style={[styles.metricIcon, { backgroundColor: `${color}18` }]}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
    </View>
    <View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
  loadingText: { marginTop: 12, color: Colors.textSecondary },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFEBEE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorBannerText: { flex: 1, color: Colors.error, fontSize: 13, fontWeight: '600' },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.primaryContainer,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  liveTitle: { color: Colors.success, fontWeight: '700', fontSize: 14 },
  liveSub: { color: Colors.primaryDark, fontSize: 12, marginTop: 2 },
  mainCard: { borderRadius: 26, padding: 22, marginBottom: 18 },
  mainTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  temp: { fontSize: 56, fontWeight: '800', color: Colors.white },
  condition: { fontSize: 20, fontWeight: '600', color: Colors.white },
  desc: { fontSize: 13, color: 'rgba(255,255,255,0.85)', textTransform: 'capitalize' },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 18 },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quickItem: { alignItems: 'center', flex: 1, gap: 4 },
  quickVal: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  quickLbl: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 18 },
  metricCard: {
    width: '48%',
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  metricIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  metricLabel: { fontSize: 11, color: Colors.textSecondary },
  metricValue: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  forecastCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  forecastIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forecastTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  forecastSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 14 },
  emptyTitle: { fontSize: 15, color: Colors.textSecondary },
  retryBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: { color: Colors.white, fontWeight: '700' },
});
