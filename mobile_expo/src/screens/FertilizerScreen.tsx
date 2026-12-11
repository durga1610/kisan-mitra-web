import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { FertilizerRecommendation } from '../types/models';
import { fetchFertilizerForCrop } from '../services/recommendationService';

type CropScheduleEntry =
  | { cropName: string; ok: true; data: FertilizerRecommendation }
  | { cropName: string; ok: false };

export const FertilizerScreen: React.FC = () => {
  const { selectedFarm, getIdToken, t } = useApp();
  const [entries, setEntries] = useState<CropScheduleEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFertilizers = useCallback(async () => {
    if (!selectedFarm || selectedFarm.plantedCrops.length === 0) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const results: CropScheduleEntry[] = [];
      for (const crop of selectedFarm.plantedCrops) {
        try {
          const data = await fetchFertilizerForCrop(
            selectedFarm.id,
            crop.cropName,
            crop.plantedDate,
            getIdToken,
          );
          results.push({ cropName: crop.cropName, ok: true, data });
        } catch {
          results.push({ cropName: crop.cropName, ok: false });
        }
      }
      setEntries(results);
    } finally {
      setLoading(false);
    }
  }, [selectedFarm?.id, selectedFarm?.plantedCrops.map((c) => c.cropName).join(','), getIdToken]);

  useEffect(() => {
    loadFertilizers();
  }, [loadFertilizers]);

  if (!selectedFarm || selectedFarm.plantedCrops.length === 0) {
    return (
      <View style={styles.center}>
        <MaterialCommunityIcons name="grass" size={56} color={Colors.textHint} />
        <Text style={styles.emptyText}>No crops planted to show fertilizer advice.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadFertilizers} />}
    >
      {loading && entries.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        entries.map((entry) => {
          if (!entry.ok) {
            return (
              <View key={`err-${entry.cropName}`} style={styles.cropErrorCard}>
                <View style={styles.cropErrorHeader}>
                  <MaterialCommunityIcons name="cloud-off-outline" size={20} color={Colors.error} />
                  <Text style={styles.cropErrorTitle}>{entry.cropName}</Text>
                </View>
                <Text style={styles.cropErrorSub}>
                  Unable to fetch fertilizer schedule from the backend right now.
                </Text>
                <TouchableOpacity style={styles.retryBtn} onPress={loadFertilizers}>
                  <Text style={styles.retryText}>{t('Retry')}</Text>
                </TouchableOpacity>
              </View>
            );
          }

          const rec = entry.data;
          return (
            <View key={rec.crop} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cropTitle}>{rec.crop}</Text>
                  <Text style={styles.ageText}>Current Age: {rec.age} Days</Text>
                </View>
                <View style={styles.stagePill}>
                  <Text style={styles.stageText}>{rec.stage.toUpperCase()}</Text>
                </View>
              </View>

              <Text style={styles.schedHeading}>Complete Fertilizer Schedule</Text>
              {rec.schedule.map((step, i) => {
                const isCurrent =
                  step.stage.trim().toLowerCase() === rec.stage.trim().toLowerCase();
                return (
                  <View
                    key={`${rec.crop}-${i}`}
                    style={[styles.stepRow, isCurrent && styles.stepRowCurrent]}
                  >
                    <View style={styles.stepDayCol}>
                      <Text style={styles.stepDay}>{step.day}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.stepHeader}>
                        <Text style={styles.stepFert}>{step.fertilizer}</Text>
                        {isCurrent ? (
                          <View style={styles.currentBadge}>
                            <Text style={styles.currentBadgeText}>CURRENT</Text>
                          </View>
                        ) : (
                          <MaterialCommunityIcons
                            name="check-circle-outline"
                            size={16}
                            color={Colors.textHint}
                          />
                        )}
                      </View>
                      <Text style={styles.stepDosage}>Dosage: {step.dosage}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  emptyText: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center' },
  cropErrorCard: {
    backgroundColor: Colors.errorContainer,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    gap: 8,
  },
  cropErrorHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cropErrorTitle: { fontSize: 16, fontWeight: '700', color: Colors.error },
  cropErrorSub: { fontSize: 13, color: Colors.error },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.error,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryText: { color: Colors.white, fontWeight: '700', fontSize: 12.5 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cropTitle: { fontSize: 19, fontWeight: '700', color: Colors.textPrimary },
  ageText: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  stagePill: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stageText: { fontSize: 11, fontWeight: '800', color: Colors.primaryDark },
  schedHeading: { fontSize: 13.5, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  stepRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  stepRowCurrent: {
    backgroundColor: '#E8F5E9',
    borderTopWidth: 0,
    borderWidth: 1,
    borderColor: '#86EFAC',
    marginVertical: 3,
  },
  stepDayCol: { width: 68 },
  stepDay: { fontSize: 12.5, fontWeight: '700', color: Colors.primaryDark },
  stepHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepFert: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  currentBadge: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  currentBadgeText: { fontSize: 9.5, fontWeight: '800', color: Colors.white },
  stepDosage: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
});
