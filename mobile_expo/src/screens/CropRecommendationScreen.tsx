import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import { CropRecommendation, CustomCropAnalysis } from '../types/models';
import {
  analyzeCustomCropSuitability,
  fetchCropRecommendations,
  fetchRecommendationReasoning,
  validateCropBeforePlanting,
} from '../services/recommendationService';
import { hasPlantedCrop, isLandFull } from '../utils/farmArea';
import { PlantCropAreaModal } from '../components/PlantCropAreaModal';

export const CropRecommendationScreen: React.FC = () => {
  const { selectedFarm, weather, marketPrices, getIdToken, plantCrop } = useApp();

  const [recs, setRecs] = useState<CropRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reasoningText, setReasoningText] = useState<string | null>(null);
  const [reasoningCrop, setReasoningCrop] = useState<string>('');
  const [reasoningLoading, setReasoningLoading] = useState(false);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customCropInput, setCustomCropInput] = useState('');
  const [customLoading, setCustomLoading] = useState(false);
  const [customResult, setCustomResult] = useState<CustomCropAnalysis | null>(null);

  const [cropToPlant, setCropToPlant] = useState<string | null>(null);

  const loadRecommendations = async () => {
    if (!selectedFarm) {
      setLoading(false);
      setError('No farm selected. Add a field from your Profile first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const marketCrops = Array.from(new Set(marketPrices.map((p) => p.cropName)));
      const result = await fetchCropRecommendations(selectedFarm, weather, marketCrops, getIdToken);
      setRecs(result);
    } catch (e: any) {
      setError(e?.message || 'Unable to load crop recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
  }, [selectedFarm?.id]);

  const handleOpenReasoning = async (rec: CropRecommendation) => {
    if (!selectedFarm) return;
    setReasoningCrop(rec.cropName);
    setReasoningText(null);
    setReasoningLoading(true);
    try {
      const text = await fetchRecommendationReasoning(
        rec.cropName,
        selectedFarm,
        weather,
        `${rec.marketDemand} Demand`,
        getIdToken,
      );
      setReasoningText(text);
    } finally {
      setReasoningLoading(false);
    }
  };

  const handleRequestPlant = async (cropName: string) => {
    if (!selectedFarm) return;
    if (isLandFull(selectedFarm)) {
      Alert.alert(
        'Field Area Full',
        '100% of this field area is already allocated. No other crops are allowed unless you edit or remove an existing crop.',
      );
      return;
    }
    const validation = await validateCropBeforePlanting(cropName, selectedFarm, getIdToken);
    if (!validation.suitable && validation.warnings.length > 0) {
      Alert.alert('Suitability Notice', `${validation.warnings.join('\n')}\n\nPlant anyway?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: () => setCropToPlant(cropName) },
      ]);
      return;
    }
    setCropToPlant(cropName);
  };

  const runCustomAnalysis = async () => {
    if (!selectedFarm || !customCropInput.trim()) return;
    setCustomLoading(true);
    setCustomResult(null);
    try {
      const res = await analyzeCustomCropSuitability(customCropInput.trim(), selectedFarm, getIdToken);
      setCustomResult(res);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not evaluate custom crop.');
    } finally {
      setCustomLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Analyzing soil, weather & mandi prices...</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        {selectedFarm && (
          <View style={styles.contextCard}>
            <Text style={styles.contextTitle}>{selectedFarm.name}</Text>
            <Text style={styles.contextSub}>
              {selectedFarm.soilType} • {selectedFarm.waterAvailability} •{' '}
              {selectedFarm.district}, {selectedFarm.state}
            </Text>
          </View>
        )}

        <View style={styles.actionHeader}>
          <Text style={styles.sectionTitle}>Top Recommended Crops</Text>
          <TouchableOpacity
            style={styles.customBtn}
            onPress={() => {
              setCustomCropInput('');
              setCustomResult(null);
              setCustomModalOpen(true);
            }}
          >
            <MaterialCommunityIcons name="magnify" size={16} color={Colors.primaryDark} />
            <Text style={styles.customBtnText}>Check Custom</Text>
          </TouchableOpacity>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadRecommendations}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          recs.map((rec) => {
            const alreadyPlanted = selectedFarm ? hasPlantedCrop(selectedFarm, rec.cropName) : false;
            const matchPct = Math.round(rec.suitabilityScore * 100);
            return (
              <View key={rec.cropName} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cropName}>{rec.cropName}</Text>
                    <Text style={styles.metaLine}>
                      {rec.growthPeriod} • Est. Profit: {rec.expectedProfit}
                    </Text>
                  </View>
                  <View style={styles.scoreBadge}>
                    <Text style={styles.scoreText}>{matchPct}% Match</Text>
                  </View>
                </View>

                <Text style={styles.reason}>{rec.matchReason}</Text>

                <View style={styles.tagRow}>
                  <View style={styles.demandChip}>
                    <Text style={styles.demandText}>{rec.marketDemand} Demand</Text>
                  </View>
                  {rec.isLocallyCultivated && (
                    <View style={styles.localChip}>
                      <Text style={styles.localText}>Active in Local Mandis</Text>
                    </View>
                  )}
                </View>

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={styles.whyBtn}
                    onPress={() => handleOpenReasoning(rec)}
                  >
                    <Text style={styles.whyBtnText}>AI Reasoning</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.plantBtn, alreadyPlanted && styles.plantedBtn]}
                    disabled={alreadyPlanted}
                    onPress={() => handleRequestPlant(rec.cropName)}
                  >
                    <Text style={styles.plantBtnText}>
                      {alreadyPlanted ? 'Already Planted' : 'Plant This Crop'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <PlantCropAreaModal
        visible={cropToPlant !== null}
        farm={selectedFarm}
        cropName={cropToPlant ?? ''}
        onClose={() => setCropToPlant(null)}
        onConfirm={async (area) => {
          if (selectedFarm && cropToPlant) {
            await plantCrop(selectedFarm, cropToPlant, area);
          }
        }}
      />

      {/* AI Reasoning Modal */}
      <Modal
        visible={reasoningLoading || reasoningText !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setReasoningLoading(false);
          setReasoningText(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Why {reasoningCrop}?</Text>
            {reasoningLoading ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
            ) : (
              <Text style={styles.modalBody}>{reasoningText}</Text>
            )}
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => {
                setReasoningLoading(false);
                setReasoningText(null);
              }}
            >
              <Text style={styles.retryText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Custom Crop Suitability Modal */}
      <Modal
        visible={customModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCustomModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Check Custom Crop Suitability</Text>
            <TextInput
              value={customCropInput}
              onChangeText={setCustomCropInput}
              placeholder="Enter crop name (e.g. Cotton, Onion)"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <TouchableOpacity style={styles.retryBtn} onPress={runCustomAnalysis} disabled={customLoading}>
              {customLoading ? (
                <ActivityIndicator color={Colors.white} size="small" />
              ) : (
                <Text style={styles.retryText}>Analyze Suitability</Text>
              )}
            </TouchableOpacity>

            {customResult && (
              <View style={styles.analysisBox}>
                <Text style={styles.analysisVerdict}>
                  {customResult.cropName}: {customResult.verdict} ({Math.round(customResult.score)}/100)
                </Text>
                {customResult.positives.map((p, i) => (
                  <Text key={`p-${i}`} style={styles.positiveLine}>
                    ✓ {p}
                  </Text>
                ))}
                {customResult.warnings.map((w, i) => (
                  <Text key={`w-${i}`} style={styles.warningLine}>
                    ⚠ {w}
                  </Text>
                ))}
                <TouchableOpacity
                  style={[styles.plantBtn, { marginTop: 10 }]}
                  onPress={() => {
                    const cName = customResult.cropName;
                    setCustomModalOpen(false);
                    handleRequestPlant(cName);
                  }}
                >
                  <Text style={styles.plantBtnText}>Plant {customResult.cropName}</Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity onPress={() => setCustomModalOpen(false)} style={{ alignItems: 'center', marginTop: 8 }}>
              <Text style={{ color: Colors.textSecondary, fontWeight: '600' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: Colors.background },
  loadingText: { marginTop: 12, color: Colors.textSecondary, textAlign: 'center' },
  contextCard: { backgroundColor: Colors.primaryContainer, borderRadius: 16, padding: 14, marginBottom: 16 },
  contextTitle: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
  contextSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  actionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  customBtnText: { fontSize: 12.5, fontWeight: '700', color: Colors.primaryDark },
  errorBox: { backgroundColor: Colors.white, borderRadius: 18, padding: 20, alignItems: 'center', gap: 12 },
  errorText: { color: Colors.error, textAlign: 'center' },
  retryBtn: { backgroundColor: Colors.primary, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center' },
  retryText: { color: Colors.white, fontWeight: '700' },
  card: { backgroundColor: Colors.white, borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: Colors.divider },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  cropName: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  metaLine: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  scoreBadge: { backgroundColor: Colors.primaryContainer, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  scoreText: { fontSize: 12, fontWeight: '800', color: Colors.primaryDark },
  reason: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  demandChip: { backgroundColor: Colors.skyContainer, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  demandText: { fontSize: 11, fontWeight: '700', color: Colors.sky },
  localChip: { backgroundColor: Colors.secondaryContainer, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  localText: { fontSize: 11, fontWeight: '700', color: Colors.secondaryDark },
  btnRow: { flexDirection: 'row', gap: 10 },
  whyBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
  },
  whyBtnText: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
  plantBtn: {
    flex: 1.3,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  plantedBtn: { backgroundColor: Colors.textHint },
  plantBtnText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: Colors.white, borderRadius: 20, padding: 20, gap: 12 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  modalBody: { fontSize: 14, lineHeight: 21, color: Colors.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  analysisBox: { backgroundColor: Colors.background, borderRadius: 14, padding: 12, gap: 6 },
  analysisVerdict: { fontSize: 14, fontWeight: '800', color: Colors.textPrimary },
  positiveLine: { fontSize: 12.5, color: Colors.success },
  warningLine: { fontSize: 12.5, color: Colors.warning },
});
