import React, { useEffect, useState } from 'react';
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
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { FertilizerRecommendation } from '../types/models';
import { fetchFertilizerForCrop } from '../services/recommendationService';

export const FertilizerScreen: React.FC = () => {
  const { selectedFarm, getIdToken } = useApp();
  const [recs, setRecs] = useState<Record<string, FertilizerRecommendation>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFertilizer = async () => {
    if (!selectedFarm || selectedFarm.plantedCrops.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(
        selectedFarm.plantedCrops.map((crop) =>
          fetchFertilizerForCrop(
            selectedFarm.id || 'default',
            crop.cropName,
            crop.plantedDate,
            getIdToken,
          ),
        ),
      );
      const map: Record<string, FertilizerRecommendation> = {};
      results.forEach((r) => {
        map[r.crop] = r;
      });
      setRecs(map);
    } catch (e: any) {
      setError(e?.message || 'Unable to fetch fertilizer schedule right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFertilizer();
  }, [selectedFarm?.id, selectedFarm?.plantedCrops.length]);

  if (!selectedFarm || selectedFarm.plantedCrops.length === 0) {
    return (
      <View style={styles.centered}>
        <MaterialCommunityIcons name="grass" size={54} color={Colors.textHint} />
        <Text style={styles.emptyTitle}>No crops planted to show fertilizer advice.</Text>
      </View>
    );
  }

  if (loading && Object.keys(recs).length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.emptyTitle}>Calculating stage-based NPK schedule...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadFertilizer} />}
    >
      {error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadFertilizer}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {selectedFarm.plantedCrops.map((crop) => {
        const rec = recs[crop.cropName];
        if (!rec) return null;

        return (
          <View key={crop.cropName} style={styles.section}>
            <LinearGradient colors={Gradients.card} style={styles.cropBanner}>
              <View style={styles.bannerTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <MaterialCommunityIcons name="sprout" size={26} color={Colors.white} />
                  <Text style={styles.cropName}>{rec.crop}</Text>
                </View>
                <View style={styles.stageBadge}>
                  <Text style={styles.stageText}>{rec.stage.toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.primaryRec}>
                Primary Application: {rec.recommendation} ({rec.dosage})
              </Text>
              <Text style={styles.ageNote}>Crop Age: {rec.age} days</Text>
            </LinearGradient>

            {rec.schedule.map((step, i) => (
              <View key={`${rec.crop}-step-${i}`} style={styles.stepCard}>
                <View style={styles.dayBadge}>
                  <Text style={styles.dayText}>{step.day}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fertTitle}>{step.fertilizer}</Text>
                  <Text style={styles.fertDosage}>Dosage: {step.dosage}</Text>
                  {!!step.notes && <Text style={styles.fertNotes}>{step.notes}</Text>}
                </View>
              </View>
            ))}

            {!!rec.pestGuidelines && (
              <View style={styles.pestBox}>
                <Text style={styles.pestTitle}>Pest Precautions</Text>
                <Text style={styles.pestBody}>{rec.pestGuidelines}</Text>
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: Colors.background, gap: 12 },
  emptyTitle: { fontSize: 14.5, color: Colors.textSecondary, textAlign: 'center' },
  errorCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 16, alignItems: 'center', gap: 10, marginBottom: 14 },
  errorText: { color: Colors.error, textAlign: 'center' },
  retryBtn: { backgroundColor: Colors.primary, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10 },
  retryText: { color: Colors.white, fontWeight: '700' },
  section: { marginBottom: 22 },
  cropBanner: { borderRadius: 18, padding: 16, marginBottom: 10 },
  bannerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cropName: { fontSize: 19, fontWeight: '800', color: Colors.white },
  stageBadge: { backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },
  stageText: { fontSize: 11, fontWeight: '800', color: Colors.white },
  primaryRec: { color: Colors.white, fontSize: 13.5, fontWeight: '600' },
  ageNote: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 4 },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  dayBadge: {
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    minWidth: 66,
    alignItems: 'center',
  },
  dayText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  fertTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  fertDosage: { fontSize: 12.5, color: Colors.primary, fontWeight: '600', marginTop: 2 },
  fertNotes: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 2 },
  pestBox: { backgroundColor: Colors.secondaryContainer, borderRadius: 14, padding: 12, marginTop: 4 },
  pestTitle: { fontSize: 12.5, fontWeight: '800', color: Colors.secondaryDark, marginBottom: 4 },
  pestBody: { fontSize: 12.5, color: Colors.textPrimary, lineHeight: 18 },
});
