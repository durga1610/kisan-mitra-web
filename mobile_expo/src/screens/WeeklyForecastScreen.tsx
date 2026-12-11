import React, { useLayoutEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';

function getWeatherIconMeta(iconCode: string): {
  name: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string;
} {
  if (iconCode.startsWith('01')) return { name: 'weather-sunny', color: '#FB8C00' };
  if (iconCode.startsWith('02') || iconCode.startsWith('03') || iconCode.startsWith('04')) {
    return { name: 'weather-cloudy', color: '#64748B' };
  }
  if (iconCode.startsWith('09') || iconCode.startsWith('10')) {
    return { name: 'umbrella', color: Colors.sky };
  }
  if (iconCode.startsWith('11')) return { name: 'weather-lightning', color: '#6D28D9' };
  if (iconCode.startsWith('13')) return { name: 'snowflake', color: '#38BDF8' };
  if (iconCode.startsWith('50')) return { name: 'weather-fog', color: '#6B7280' };
  return { name: 'weather-sunny', color: '#FB8C00' };
}

export const WeeklyForecastScreen: React.FC = () => {
  const navigation = useNavigation();
  const { weather, weatherLoading, weatherError, refreshWeather, t } = useApp();
  const [expandedSet, setExpandedSet] = useState<Set<number>>(new Set());

  const forecast = weather?.forecast ?? [];

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => refreshWeather(true)}
          disabled={weatherLoading}
          style={{ paddingHorizontal: 8 }}
        >
          <MaterialCommunityIcons name="refresh" size={22} color={Colors.white} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, weatherLoading, refreshWeather]);

  const toggleIndex = (idx: number) => {
    setExpandedSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={weatherLoading} onRefresh={() => refreshWeather(true)} />
      }
    >
      {forecast.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons name="cloud-off-outline" size={56} color={Colors.textHint} />
          <Text style={styles.emptyText}>{t('No forecast data available')}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => refreshWeather(true)}>
            <MaterialCommunityIcons name="refresh" size={16} color={Colors.white} />
            <Text style={styles.retryText}>{t('Retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {weatherError ? (
            <View style={styles.errBanner}>
              <MaterialCommunityIcons name="cloud-off-outline" size={20} color={Colors.error} />
              <Text style={styles.errText}>
                Live weather service unavailable. Displaying offline cache.
              </Text>
            </View>
          ) : (
            <View style={styles.locBanner}>
              <MaterialCommunityIcons name="check-circle-outline" size={20} color={Colors.success} />
              <Text style={styles.locBannerText}>
                {t('Location')}: {weather?.cityName || 'Unknown Location'}
              </Text>
            </View>
          )}

          <Text style={styles.heading}>{t('7-Day Agricultural Forecast')}</Text>

          {forecast.map((day, idx) => {
            const expanded = expandedSet.has(idx);
            const dt = new Date(day.date);
            const weekdayMonthDay = dt.toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            });
            const dayFullMonth = dt.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
            });
            const iconMeta = getWeatherIconMeta(day.icon || '01d');

            return (
              <TouchableOpacity
                key={`${day.date}-${idx}`}
                activeOpacity={0.9}
                style={styles.dayCard}
                onPress={() => toggleIndex(idx)}
              >
                <View style={styles.dayRow}>
                  <View style={{ flex: 1.2 }}>
                    <Text style={styles.dayTitle}>{weekdayMonthDay}</Text>
                    <Text style={styles.daySub}>{dayFullMonth}</Text>
                  </View>

                  <View style={styles.condRow}>
                    <MaterialCommunityIcons name={iconMeta.name} size={22} color={iconMeta.color} />
                    <Text style={styles.condText}>{t(day.condition)}</Text>
                  </View>

                  <View style={styles.tempRightRow}>
                    <Text style={styles.tempRange}>
                      {Math.trunc(day.maxTemp)}° / {Math.trunc(day.minTemp)}°
                    </Text>
                    <MaterialCommunityIcons
                      name={expanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={Colors.textSecondary}
                    />
                  </View>
                </View>

                {expanded && (
                  <View style={styles.detailsBox}>
                    <View style={styles.detailsMetricsRow}>
                      <View style={styles.detailMetricItem}>
                        <MaterialCommunityIcons name="umbrella" size={16} color={Colors.sky} />
                        <Text style={styles.detailVal}>{Math.trunc(day.rainChance)}%</Text>
                        <Text style={styles.detailLabel}>Rain Prob.</Text>
                      </View>
                      <View style={styles.detailMetricItem}>
                        <MaterialCommunityIcons name="waves" size={16} color={Colors.success} />
                        <Text style={styles.detailVal}>{Math.trunc(day.humidity)}%</Text>
                        <Text style={styles.detailLabel}>{t('Humidity')}</Text>
                      </View>
                      <View style={styles.detailMetricItem}>
                        <MaterialCommunityIcons name="weather-windy" size={16} color="#FB8C00" />
                        <Text style={styles.detailVal}>{Math.trunc(day.windSpeed)} km/h</Text>
                        <Text style={styles.detailLabel}>{t('Wind Speed')}</Text>
                      </View>
                    </View>
                    <Text style={styles.descLine}>
                      {t('Description')}: {day.description}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}

          <View style={styles.noticeCard}>
            <MaterialCommunityIcons name="information-outline" size={20} color={Colors.sky} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>Agricultural Notice</Text>
              <Text style={styles.noticeText}>
                Weather conditions directly impact pesticide application and irrigation schedules.
                Check rain probabilities before spraying.
              </Text>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorContainer,
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  errText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: Colors.error },
  locBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  locBannerText: { fontSize: 13, fontWeight: '600', color: Colors.primaryDark, flex: 1 },
  heading: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginBottom: 12 },
  dayCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  daySub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  condRow: { flex: 0.9, flexDirection: 'row', alignItems: 'center', gap: 5 },
  condText: { fontSize: 12.5, fontWeight: '600', color: Colors.textPrimary },
  tempRightRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tempRange: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  detailsBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 10,
  },
  detailsMetricsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  detailMetricItem: { alignItems: 'center', gap: 2 },
  detailVal: { fontSize: 13.5, fontWeight: '700', color: Colors.textPrimary },
  detailLabel: { fontSize: 11, color: Colors.textSecondary },
  descLine: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    textTransform: 'capitalize',
    textAlign: 'center',
  },
  noticeCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: Colors.skyContainer,
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
  },
  noticeTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  noticeText: { fontSize: 12.5, color: Colors.textSecondary, lineHeight: 18 },
  emptyBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    gap: 12,
    marginTop: 24,
  },
  emptyText: { fontSize: 14.5, color: Colors.textSecondary },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.white, fontWeight: '700' },
});
