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
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const WeatherScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const {
    selectedFarm,
    weather,
    weatherLoading,
    weatherError,
    weatherLastUpdated,
    detectedLocationName,
    refreshWeather,
    t,
  } = useApp();

  const locationLabel = selectedFarm
    ? selectedFarm.village && selectedFarm.district
      ? `${selectedFarm.village}, ${selectedFarm.district}`
      : selectedFarm.district || selectedFarm.state || 'Unknown Location'
    : detectedLocationName || 'Detecting location...';

  const updatedTimeStr = weatherLastUpdated
    ? new Date(weatherLastUpdated).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return (
    <View style={styles.root}>
      {/* Custom Sliver-style Hero Bar */}
      <LinearGradient colors={Gradients.primary} style={styles.heroHeader}>
        <View style={styles.heroNavRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <MaterialCommunityIcons name="chevron-left" size={28} color={Colors.white} />
          </TouchableOpacity>
          <View style={styles.heroLocRow}>
            <MaterialCommunityIcons name="map-marker" size={18} color={Colors.white} />
            <Text style={styles.heroTitle} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
          <TouchableOpacity onPress={() => refreshWeather(true)} style={styles.backBtn}>
            <MaterialCommunityIcons name="refresh" size={22} color={Colors.white} />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {weatherLoading && !weather ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>{t('Loading weather...')}</Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={weatherLoading} onRefresh={() => refreshWeather(true)} />
          }
        >
          {weatherError && (
            <View style={styles.errBanner}>
              <MaterialCommunityIcons name="cloud-off-outline" size={20} color={Colors.error} />
              <Text style={styles.errText}>{t(weatherError)}</Text>
            </View>
          )}

          {!weatherError && weather && (
            <View style={styles.liveBanner}>
              <MaterialCommunityIcons name="check-circle-outline" size={22} color={Colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.liveTitle}>Live Weather Updated</Text>
                <Text style={styles.liveSub}>
                  Location: {locationLabel.split(',')[0].trim()}
                </Text>
                <Text style={styles.liveSub}>Updated Time: {updatedTimeStr}</Text>
              </View>
            </View>
          )}

          {weather ? (
            <>
              <LinearGradient colors={Gradients.weather} style={styles.mainCard}>
                <View style={styles.mainRow}>
                  <View>
                    <Text style={styles.bigTemp}>{Math.trunc(weather.temperature)}°</Text>
                    <Text style={styles.mainCond}>{t(weather.condition)}</Text>
                  </View>
                  <MaterialCommunityIcons name="weather-sunny" size={88} color={Colors.white} />
                </View>

                <View style={styles.quickRow}>
                  <View style={styles.quickCol}>
                    <MaterialCommunityIcons name="water" size={20} color={Colors.white} />
                    <Text style={styles.quickVal}>{Math.trunc(weather.rainChance)}%</Text>
                    <Text style={styles.quickLabel}>{t('Rain')}</Text>
                  </View>
                  <View style={styles.quickCol}>
                    <MaterialCommunityIcons name="weather-windy" size={20} color={Colors.white} />
                    <Text style={styles.quickVal}>{Math.trunc(weather.windSpeed)} km/h</Text>
                    <Text style={styles.quickLabel}>{t('Wind')}</Text>
                  </View>
                  <View style={styles.quickCol}>
                    <MaterialCommunityIcons name="leaf" size={20} color={Colors.white} />
                    <Text style={styles.quickVal}>{weather.season}</Text>
                    <Text style={styles.quickLabel}>{t('Season')}</Text>
                  </View>
                </View>
              </LinearGradient>

              <View style={styles.grid}>
                <View style={styles.metricCard}>
                  <MaterialCommunityIcons name="waves" size={24} color="#1E88E5" />
                  <Text style={styles.metricLabel}>{t('Humidity')}</Text>
                  <Text style={styles.metricVal}>{Math.trunc(weather.humidity)}%</Text>
                </View>
                <View style={styles.metricCard}>
                  <MaterialCommunityIcons name="weather-windy" size={24} color="#FB8C00" />
                  <Text style={styles.metricLabel}>{t('Wind Speed')}</Text>
                  <Text style={styles.metricVal}>{Math.trunc(weather.windSpeed)} km/h</Text>
                </View>
                <View style={styles.metricCard}>
                  <MaterialCommunityIcons name="umbrella" size={24} color="#8E24AA" />
                  <Text style={styles.metricLabel}>{t('Rain Chance')}</Text>
                  <Text style={styles.metricVal}>{Math.trunc(weather.rainChance)}%</Text>
                </View>
                <View style={styles.metricCard}>
                  <MaterialCommunityIcons name="leaf" size={24} color={Colors.primary} />
                  <Text style={styles.metricLabel}>{t('Season')}</Text>
                  <Text style={styles.metricVal}>{weather.season}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.forecastBtn}
                onPress={() => navigation.navigate('WeeklyForecast')}
              >
                <MaterialCommunityIcons name="calendar-month" size={22} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.forecastTitle}>{t('View Weekly Forecast')}</Text>
                  <Text style={styles.forecastSub}>{t('See 7-day agricultural weather trends')}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="cloud-off-outline" size={60} color={Colors.textHint} />
              <Text style={styles.emptyTitle}>Weather data not available</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => refreshWeather(true)}>
                <MaterialCommunityIcons name="refresh" size={16} color={Colors.white} />
                <Text style={styles.retryBtnText}>{t('Retry')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  heroHeader: { paddingTop: 46, paddingBottom: 16, paddingHorizontal: 14 },
  heroNavRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  heroLocRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroTitle: { color: Colors.white, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 12, fontSize: 14, color: Colors.textSecondary },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorContainer,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  errText: { color: Colors.error, fontSize: 13, fontWeight: '600', flex: 1 },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  liveTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.primaryDark },
  liveSub: { fontSize: 12, color: Colors.primaryDark, marginTop: 1 },
  mainCard: { borderRadius: 24, padding: 20, marginBottom: 16 },
  mainRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  bigTemp: { fontSize: 60, fontWeight: '700', color: Colors.white, lineHeight: 66 },
  mainCond: { fontSize: 18, fontWeight: '700', color: Colors.white },
  quickRow: { flexDirection: 'row', justifyContent: 'space-around' },
  quickCol: { alignItems: 'center' },
  quickVal: { fontSize: 15, fontWeight: '700', color: Colors.white, marginTop: 4 },
  quickLabel: { fontSize: 11.5, color: '#E0F2FE' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  metricCard: {
    width: '48%',
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  metricLabel: { fontSize: 12, color: Colors.textSecondary, marginTop: 8 },
  metricVal: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginTop: 2 },
  forecastBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  forecastTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  forecastSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
  },
  retryBtnText: { color: Colors.white, fontWeight: '700' },
});
