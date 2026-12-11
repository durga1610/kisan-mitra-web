import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';

export const WeeklyForecastScreen: React.FC = () => {
  const { weather, weatherLoading, refreshWeather } = useApp();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const forecast = weather?.forecast ?? [];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={weatherLoading} onRefresh={refreshWeather} />}
    >
      <Text style={styles.heading}>7-Day Agricultural Forecast</Text>

      {forecast.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons name="cloud-off-outline" size={56} color={Colors.textHint} />
          <Text style={styles.emptyText}>No forecast data available</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={refreshWeather}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        forecast.map((day, index) => {
          const isOpen = expandedIndex === index;
          const dateObj = new Date(day.date);
          const dayLabel = dateObj.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          });
          return (
            <TouchableOpacity
              key={`${day.date}-${index}`}
              activeOpacity={0.85}
              style={styles.dayCard}
              onPress={() => setExpandedIndex(isOpen ? null : index)}
            >
              <View style={styles.dayRow}>
                <View style={{ flex: 1.4 }}>
                  <Text style={styles.dayName}>{dayLabel}</Text>
                  <Text style={styles.dayDesc}>{day.description}</Text>
                </View>
                <View style={styles.condBadge}>
                  <MaterialCommunityIcons
                    name={day.condition.toLowerCase().includes('rain') ? 'weather-rainy' : 'weather-sunny'}
                    size={20}
                    color={day.condition.toLowerCase().includes('rain') ? Colors.sky : '#FB8C00'}
                  />
                  <Text style={styles.condText}>{day.condition}</Text>
                </View>
                <Text style={styles.tempRange}>
                  {Math.round(day.maxTemp)}° / {Math.round(day.minTemp)}°
                </Text>
              </View>

              {isOpen && (
                <View style={styles.detailsRow}>
                  <DetailChip label="Rain Prob." value={`${Math.round(day.rainChance)}%`} color={Colors.sky} />
                  <DetailChip label="Humidity" value={`${Math.round(day.humidity)}%`} color={Colors.success} />
                  <DetailChip label="Wind" value={`${Math.round(day.windSpeed)} km/h`} color="#FB8C00" />
                </View>
              )}
            </TouchableOpacity>
          );
        })
      )}

      <View style={styles.noticeCard}>
        <View style={styles.noticeHeader}>
          <MaterialCommunityIcons name="information-outline" size={20} color={Colors.primaryDark} />
          <Text style={styles.noticeTitle}>Agricultural Notice</Text>
        </View>
        <Text style={styles.noticeBody}>
          Weather conditions directly impact pesticide application and irrigation schedules. Check rain
          probabilities before spraying.
        </Text>
      </View>
    </ScrollView>
  );
};

const DetailChip: React.FC<{ label: string; value: string; color: string }> = ({
  label,
  value,
  color,
}) => (
  <View style={styles.detailChip}>
    <Text style={[styles.detailVal, { color }]}>{value}</Text>
    <Text style={styles.detailLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary, marginBottom: 14 },
  dayCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  dayDesc: { fontSize: 11.5, color: Colors.textSecondary, textTransform: 'capitalize' },
  condBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  condText: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  tempRange: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  detailChip: { alignItems: 'center' },
  detailVal: { fontSize: 14, fontWeight: '700' },
  detailLbl: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  noticeCard: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  noticeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  noticeTitle: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  noticeBody: { fontSize: 12.5, lineHeight: 19, color: Colors.primaryDark },
  emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  emptyText: { color: Colors.textSecondary },
  retryBtn: { backgroundColor: Colors.primary, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 12 },
  retryText: { color: Colors.white, fontWeight: '700' },
});
