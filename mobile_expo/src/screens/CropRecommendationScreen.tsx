import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { CropRecommendation, CustomCropAnalysis } from '../types/models';
import {
  analyzeCustomCropSuitability,
  fetchCropRecommendations,
} from '../services/recommendationService';
import { PlantCropAreaModal } from '../components/PlantCropAreaModal';
import {
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  hasPlantedCrop,
  isLandFull,
} from '../utils/farmArea';

export const CropRecommendationScreen: React.FC = () => {
  const navigation = useNavigation();
  const { selectedFarm, weather, marketPrices, getIdToken, plantCrop, language, t } = useApp();

  const [recs, setRecs] = useState<CropRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [plantCropTarget, setPlantCropTarget] = useState<string | null>(null);

  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [customCropInput, setCustomCropInput] = useState('');
  const [customLoading, setCustomLoading] = useState(false);
  const [customResult, setCustomResult] = useState<CustomCropAnalysis | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => {
            setCustomCropInput('');
            setCustomResult(null);
            setCustomError(null);
            setCustomModalVisible(true);
          }}
          style={{ paddingHorizontal: 8 }}
        >
          <MaterialCommunityIcons name="magnify" size={24} color={Colors.white} />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const loadRecommendations = useCallback(
    async (forceRefresh = false) => {
      if (!selectedFarm) {
        setError('No fields found. Please add a field in your Profile.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const marketCrops = Array.from(new Set(marketPrices.map((m) => m.cropName)));
        const data = await fetchCropRecommendations(
          selectedFarm,
          weather,
          marketCrops,
          getIdToken,
          language,
          forceRefresh,
        );
        setRecs(data);
      } catch (e: any) {
        setError(e?.message || 'Could not load AI crop recommendations.');
      } finally {
        setLoading(false);
      }
    },
    [selectedFarm?.id, weather?.condition, marketPrices.length, getIdToken, language],
  );

  useEffect(() => {
    loadRecommendations(false);
  }, [selectedFarm?.id, language]);

  const handleAnalyzeCustom = async () => {
    if (!selectedFarm || !customCropInput.trim()) return;
    setCustomLoading(true);
    setCustomError(null);
    setCustomResult(null);
    try {
      const res = await analyzeCustomCropSuitability(
        customCropInput.trim(),
        selectedFarm,
        getIdToken,
      );
      setCustomResult(res);
    } catch (e: any) {
      setCustomError(e?.message || 'Unable to analyze custom crop right now.');
    } finally {
      setCustomLoading(false);
    }
  };

  const handleCardPlantPress = (cropName: string) => {
    if (!selectedFarm) return;
    if (hasPlantedCrop(selectedFarm, cropName)) {
      Alert.alert('Already Planted', `${cropName} is already planted in your field!`);
      return;
    }
    setPlantCropTarget(cropName);
  };

  const used = selectedFarm ? getUsedLandArea(selectedFarm) : 0;
  const remaining = selectedFarm ? getRemainingArea(selectedFarm) : 0;
  const full = selectedFarm ? isLandFull(selectedFarm) : false;
  const usagePct =
    selectedFarm && selectedFarm.landArea > 0
      ? Math.max(0, Math.min(1, used / selectedFarm.landArea))
      : 0;

  return (
    <View style={styles.root}>
      {loading && recs.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Analyzing soil, weather & ML crop fit...</Text>
        </View>
      ) : error && recs.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={56} color={Colors.error} />
          <Text style={styles.errHeading}>Something went wrong</Text>
          <Text style={styles.errText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadRecommendations(true)}>
            <Text style={styles.retryText}>{t('Retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={() => loadRecommendations(true)} />
          }
        >
          {/* Your Farm Conditions Card */}
          {selectedFarm && (
            <View style={styles.conditionsCard}>
              <Text style={styles.conditionsTitle}>Your Farm Conditions</Text>
              <View style={styles.condRow}>
                <View style={styles.condItem}>
                  <View style={[styles.condIconCircle, { backgroundColor: '#FFF8E1' }]}>
                    <MaterialCommunityIcons
                      name="white-balance-sunny"
                      size={20}
                      color={Colors.secondaryDark}
                    />
                  </View>
                  <Text style={styles.condVal}>
                    {weather ? `${weather.temperature.toFixed(1)}°C` : '--°C'}
                  </Text>
                  <Text style={styles.condLabel}>
                    {weather ? t(weather.condition) : 'Loading...'}
                  </Text>
                </View>

                <View style={styles.condItem}>
                  <View style={[styles.condIconCircle, { backgroundColor: '#E8F5E9' }]}>
                    <MaterialCommunityIcons
                      name="calendar-month-outline"
                      size={20}
                      color={Colors.primary}
                    />
                  </View>
                  <Text style={styles.condVal}>{weather?.season ?? '--'}</Text>
                  <Text style={styles.condLabel}>{t('Season')}</Text>
                </View>

                <View style={styles.condItem}>
                  <View style={[styles.condIconCircle, { backgroundColor: '#EFEBE9' }]}>
                    <MaterialCommunityIcons name="layers-outline" size={20} color={Colors.earth} />
                  </View>
                  <Text style={styles.condVal}>{selectedFarm.soilType.split(' ')[0]}</Text>
                  <Text style={styles.condLabel}>Soil Type</Text>
                </View>
              </View>

              <View style={styles.condDivider} />

              <View style={styles.usageHeader}>
                <Text style={styles.usageTitle}>Field Area Usage</Text>
                <View
                  style={[
                    styles.usageBadge,
                    { backgroundColor: full ? '#FFEDD5' : Colors.primaryContainer },
                  ]}
                >
                  <Text
                    style={[
                      styles.usageBadgeText,
                      { color: full ? '#C2410C' : Colors.primary },
                    ]}
                  >
                    {full ? 'Field Full' : `${formatArea(remaining)} Ac Free`}
                  </Text>
                </View>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.round(usagePct * 100)}%`,
                      backgroundColor: full ? '#FB8C00' : Colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.usageSub}>
                {formatArea(used)} / {formatArea(selectedFarm.landArea)} Acres allocated across{' '}
                {selectedFarm.plantedCrops.length} crop(s)
              </Text>
            </View>
          )}

          {/* Section Title + Live AI badge */}
          <View style={styles.listHeader}>
            <Text style={styles.listHeading}>AI Recommendations</Text>
            <View style={styles.liveAiPill}>
              <Text style={styles.liveAiText}>Live AI</Text>
            </View>
          </View>

          {recs.map((rec) => {
            const alreadyPlanted = selectedFarm ? hasPlantedCrop(selectedFarm, rec.cropName) : false;
            const plantedEntry = selectedFarm?.plantedCrops.find(
              (c) => c.cropName.trim().toLowerCase() === rec.cropName.trim().toLowerCase(),
            );
            const buttonBg = alreadyPlanted
              ? Colors.success
              : full
              ? '#757575'
              : Colors.primary;
            const buttonLabel = alreadyPlanted
              ? plantedEntry?.landArea != null
                ? `Planted (${formatArea(plantedEntry.landArea)} Acres)`
                : 'Already Planted'
              : full
              ? 'Field Full — No Area Left'
              : 'Plant this Crop';

            const showSourceBadge = rec.source && rec.source !== 'LOCAL_ENGINE';

            return (
              <View key={rec.cropName} style={styles.recCard}>
                <Image source={{ uri: rec.imageUrl }} style={styles.cardImage} resizeMode="cover" />
                <View style={styles.cardBody}>
                  <View style={styles.recTopRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.cropNameRow}>
                        <Text style={styles.cropTitle}>{rec.cropName}</Text>
                        {showSourceBadge && (
                          <View
                            style={[
                              styles.sourcePill,
                              {
                                backgroundColor:
                                  rec.source === 'GEMINI_FALLBACK' ? '#DBEAFE' : '#FFEDD5',
                              },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={
                                rec.source === 'GEMINI_FALLBACK'
                                  ? 'auto-fix'
                                  : 'source-branch'
                              }
                              size={10}
                              color={
                                rec.source === 'GEMINI_FALLBACK' ? '#1D4ED8' : '#C2410C'
                              }
                            />
                            <Text
                              style={[
                                styles.sourceText,
                                {
                                  color:
                                    rec.source === 'GEMINI_FALLBACK' ? '#1D4ED8' : '#C2410C',
                                },
                              ]}
                            >
                              {rec.source === 'GEMINI_FALLBACK' ? 'Gemini' : 'Enhanced'}
                            </Text>
                          </View>
                        )}
                      </View>
                      {rec.isLocallyCultivated && (
                        <View style={styles.localPill}>
                          <MaterialCommunityIcons
                            name="map-marker"
                            size={12}
                            color={Colors.primary}
                          />
                          <Text style={styles.localPillText}>Active in Regional Markets</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <View style={styles.demandBadge}>
                        <Text style={styles.demandText}>{rec.marketDemand} Demand</Text>
                      </View>
                      <Text style={styles.matchScore}>
                        {Math.trunc(rec.suitabilityScore * 100)}% Match
                      </Text>
                    </View>
                  </View>

                  <View style={styles.profitRow}>
                    <MaterialCommunityIcons name="cash-multiple" size={16} color={Colors.success} />
                    <Text style={styles.profitText}>{rec.expectedProfit}</Text>
                  </View>

                  <View style={styles.demandBarSection}>
                    <View style={styles.usageHeader}>
                      <Text style={styles.demandLabel}>Market Demand</Text>
                      <Text style={styles.demandPct}>{Math.trunc(rec.demandScore * 100)}%</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${Math.round(Math.max(0, Math.min(1, rec.demandScore)) * 100)}%`,
                            backgroundColor: Colors.primary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.reasonBox}>
                    <MaterialCommunityIcons
                      name="information-outline"
                      size={17}
                      color={Colors.textPrimary}
                    />
                    <Text style={styles.reasonText}>{rec.matchReason}</Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.plantBtn, { backgroundColor: buttonBg }]}
                    onPress={() => handleCardPlantPress(rec.cropName)}
                  >
                    <MaterialCommunityIcons
                      name={
                        alreadyPlanted
                          ? 'check-circle-outline'
                          : full
                          ? 'lock-outline'
                          : 'plus-circle-outline'
                      }
                      size={18}
                      color={Colors.white}
                    />
                    <Text style={styles.plantBtnText}>{buttonLabel}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Custom Crop Analyzer Modal */}
      <Modal
        visible={customModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCustomModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Custom Crop Analyzer</Text>
              <TouchableOpacity onPress={() => setCustomModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchRow}>
              <TextInput
                value={customCropInput}
                onChangeText={setCustomCropInput}
                placeholder="e.g. Tomatoes, Chilli, Wheat"
                placeholderTextColor={Colors.textHint}
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
              />
              <TouchableOpacity
                style={styles.searchGoBtn}
                onPress={handleAnalyzeCustom}
                disabled={customLoading}
              >
                {customLoading ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <MaterialCommunityIcons name="arrow-right" size={22} color={Colors.white} />
                )}
              </TouchableOpacity>
            </View>

            {customError && <Text style={styles.errText}>{customError}</Text>}

            {!customResult && !customLoading && !customError && (
              <Text style={styles.analyzerPlaceholder}>
                Search for a crop to analyze its suitability{'\n'}for your specific farm
                conditions.
              </Text>
            )}

            {customResult && (
              <View style={styles.customResultBox}>
                <View style={styles.usageHeader}>
                  <Text style={styles.customVerdictTitle}>
                    {customResult.cropName.toUpperCase()}
                  </Text>
                  <View style={styles.verdictPill}>
                    <Text style={styles.verdictPillText}>{customResult.verdict}</Text>
                  </View>
                </View>

                <View style={[styles.usageHeader, { marginTop: 10 }]}>
                  <Text style={styles.demandLabel}>Suitability Score</Text>
                  <Text style={styles.demandPct}>{Math.trunc(customResult.score)}%</Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.round(Math.max(0, Math.min(100, customResult.score)))}%`,
                        backgroundColor: Colors.primary,
                      },
                    ]}
                  />
                </View>

                {customResult.positives.length > 0 && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.subListHeading}>Positives</Text>
                    {customResult.positives.map((p, i) => (
                      <Text key={`p-${i}`} style={styles.posLine}>
                        ✓ {p}
                      </Text>
                    ))}
                  </View>
                )}
                {customResult.warnings.length > 0 && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={[styles.subListHeading, { color: '#C2410C' }]}>
                      Risk Warnings
                    </Text>
                    {customResult.warnings.map((w, i) => (
                      <Text key={`w-${i}`} style={styles.warnLine}>
                        ⚠ {w}
                      </Text>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.plantBtn, { marginTop: 12, backgroundColor: Colors.primary }]}
                  onPress={() => {
                    const name = customResult.cropName;
                    setCustomModalVisible(false);
                    handleCardPlantPress(name);
                  }}
                >
                  <Text style={styles.plantBtnText}>
                    {selectedFarm && hasPlantedCrop(selectedFarm, customResult.cropName)
                      ? 'Already Planted'
                      : full
                      ? 'Field Full — No Area Left'
                      : customResult.score >= 40
                      ? 'Plant this Crop'
                      : 'Plant this Crop Anyway'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <PlantCropAreaModal
        visible={Boolean(plantCropTarget)}
        farm={selectedFarm}
        cropName={plantCropTarget ?? ''}
        onClose={() => setPlantCropTarget(null)}
        onConfirm={async (areaAcres) => {
          if (selectedFarm && plantCropTarget) {
            await plantCrop(selectedFarm, plantCropTarget, areaAcres);
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  loadingText: { fontSize: 14, color: Colors.textSecondary },
  errHeading: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  errText: { color: Colors.error, fontSize: 13.5, textAlign: 'center' },
  retryBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 6,
  },
  retryText: { color: Colors.white, fontWeight: '700' },
  listContent: { padding: 16, paddingBottom: 32 },

  conditionsCard: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 18,
  },
  conditionsTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 16 },
  condRow: { flexDirection: 'row', justifyContent: 'space-around' },
  condItem: { alignItems: 'center', gap: 5 },
  condIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  condVal: { fontSize: 13.5, fontWeight: '700', color: Colors.textPrimary },
  condLabel: { fontSize: 11, color: Colors.textSecondary },
  condDivider: { height: 1, backgroundColor: Colors.divider, marginVertical: 14 },
  usageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  usageTitle: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  usageBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  usageBadgeText: { fontSize: 11, fontWeight: '700' },
  barTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: Colors.surfaceVariant,
    overflow: 'hidden',
    marginTop: 6,
  },
  barFill: { height: '100%', borderRadius: 8 },
  usageSub: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 6 },

  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  listHeading: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  liveAiPill: {
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  liveAiText: { fontSize: 11, fontWeight: '700', color: Colors.primary },

  recCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 14,
    overflow: 'hidden',
  },
  cardImage: { width: '100%', height: 140, backgroundColor: Colors.surfaceVariant },
  cardBody: { padding: 16 },
  recTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  cropNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cropTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  sourceText: { fontSize: 9.5, fontWeight: '700' },
  localPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryContainer,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 5,
  },
  localPillText: { fontSize: 10.5, fontWeight: '600', color: Colors.primary },
  demandBadge: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  demandText: { fontSize: 11, fontWeight: '600', color: Colors.success },
  matchScore: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary },
  profitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  profitText: { fontSize: 13.5, fontWeight: '600', color: Colors.success },
  demandBarSection: { marginTop: 12 },
  demandLabel: { fontSize: 12, fontWeight: '500', color: Colors.textPrimary },
  demandPct: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary },
  reasonBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  reasonText: { flex: 1, fontSize: 12, fontStyle: 'italic', color: Colors.textSecondary, lineHeight: 17 },
  plantBtn: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  plantBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    backgroundColor: Colors.surfaceVariant,
    color: Colors.textPrimary,
  },
  searchGoBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzerPlaceholder: {
    textAlign: 'center',
    color: Colors.textSecondary,
    fontSize: 13.5,
    paddingVertical: 24,
    lineHeight: 20,
  },
  customResultBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 14,
    marginTop: 4,
  },
  customVerdictTitle: { fontSize: 15, fontWeight: '800', color: Colors.textPrimary },
  verdictPill: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  verdictPillText: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark },
  subListHeading: { fontSize: 12, fontWeight: '700', color: Colors.success, marginBottom: 4 },
  posLine: { fontSize: 12.5, color: Colors.success, marginBottom: 2 },
  warnLine: { fontSize: 12.5, color: '#EA580C', marginBottom: 2 },
});
