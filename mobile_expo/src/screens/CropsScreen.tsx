import React, { useLayoutEffect, useState } from 'react';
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
import { useNavigation } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { PlantCropAreaModal } from '../components/PlantCropAreaModal';
import { PlantedCropModel, PlantingValidationResult } from '../types/models';
import {
  AREA_EPSILON,
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  hasPlantedCrop,
  isLandFull,
  validateCropAreaInput,
} from '../utils/farmArea';
import { logSuitabilityAudit, validateCropBeforePlanting } from '../services/recommendationService';

function getCycleDaysForCrop(cropName: string): number {
  const c = cropName.toLowerCase();
  if (c.includes('tomato')) return 90;
  if (c.includes('rice') || c.includes('paddy')) return 130;
  if (c.includes('cotton')) return 165;
  if (c.includes('wheat')) return 125;
  if (c.includes('maize') || c.includes('corn')) return 100;
  if (c.includes('potato')) return 100;
  if (c.includes('sugarcane')) return 330;
  if (c.includes('mustard')) return 110;
  if (c.includes('soy')) return 100;
  if (c.includes('banana')) return 320;
  if (c.includes('mango')) return 150;
  if (c.includes('grape')) return 140;
  return 120;
}

function formatDateDdMmmYyyy(isoOrDate: Date): string {
  return isoOrDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const CropsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { selectedFarm, getIdToken, plantCrop, updateCropArea, deleteCrop, t } = useApp();

  const [editTarget, setEditTarget] = useState<PlantedCropModel | null>(null);
  const [addVisible, setAddVisible] = useState(false);
  const [newCropName, setNewCropName] = useState('');
  const [newCropArea, setNewCropArea] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [validatingSuitability, setValidatingSuitability] = useState(false);

  const [validationPrompt, setValidationPrompt] = useState<{
    cropName: string;
    area: number;
    result: PlantingValidationResult;
  } | null>(null);

  const openAddCustomCrop = () => {
    if (!selectedFarm) return;
    if (selectedFarm.landArea <= AREA_EPSILON) {
      Alert.alert(
        'Field Area Missing',
        'Field area is not set. Please update your field area in Profile before planting.',
      );
      return;
    }
    if (isLandFull(selectedFarm)) {
      const usedText = formatArea(getUsedLandArea(selectedFarm));
      const totalText = formatArea(selectedFarm.landArea);
      Alert.alert(
        'Field Area Full',
        `All ${usedText} of ${totalText} Acres in "${selectedFarm.name}" are already allocated to planted crops. No other crops are allowed unless you reduce or remove an existing crop in Crops Management.`,
      );
      return;
    }
    setNewCropName('');
    setNewCropArea('');
    setAddError(null);
    setAddVisible(true);
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: selectedFarm
        ? () => (
            <TouchableOpacity onPress={openAddCustomCrop} style={{ paddingHorizontal: 8 }}>
              <MaterialCommunityIcons name="plus-box" size={24} color={Colors.white} />
            </TouchableOpacity>
          )
        : undefined,
    });
  }, [navigation, selectedFarm]);

  if (!selectedFarm) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>{t('No farm selected')}</Text>
      </View>
    );
  }

  const used = getUsedLandArea(selectedFarm);
  const remaining = getRemainingArea(selectedFarm);
  const full = isLandFull(selectedFarm);
  const cropsCount = selectedFarm.plantedCrops.length;

  const commitPlantedCrop = async (cropName: string, area: number) => {
    await plantCrop(selectedFarm, cropName, area);
    const afterRemaining = Math.max(0, remaining - area);
    const totalText = formatArea(selectedFarm.landArea);
    Alert.alert(
      'Crop Planted',
      afterRemaining <= AREA_EPSILON
        ? `✅ ${cropName} planted (${formatArea(area)} Acres). Field is now full (${totalText}/${totalText} Acres used)!`
        : `✅ ${cropName} planted (${formatArea(area)} Acres). Remaining area: ${formatArea(afterRemaining)} Acres.`,
    );
  };

  const handleAddCustom = async () => {
    const cleanName = newCropName.trim();
    if (!cleanName) {
      setAddError('Enter crop name');
      return;
    }
    if (hasPlantedCrop(selectedFarm, cleanName)) {
      setAddError(`${cleanName} is already planted in this field.`);
      return;
    }
    const err = validateCropAreaInput(selectedFarm, newCropArea);
    if (err) {
      setAddError(err);
      return;
    }
    const parsed = Math.min(Number(newCropArea.trim()), remaining);
    setValidatingSuitability(true);
    setAddError(null);

    try {
      const validation = await validateCropBeforePlanting(cleanName, selectedFarm, getIdToken);
      if (!validation) {
        setAddError('Could not validate crop suitability with backend. Please check connection and retry.');
        return;
      }
      setAddVisible(false);
      setValidationPrompt({ cropName: cleanName, area: parsed, result: validation });
    } finally {
      setValidatingSuitability(false);
    }
  };

  const handleDeleteCrop = (crop: PlantedCropModel) => {
    Alert.alert(
      t('Delete Crop'),
      `Are you sure you want to delete ${crop.cropName} from your farm?`,
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => deleteCrop(selectedFarm, crop.cropName),
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      {/* Land Summary Cards */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <View style={[styles.summaryIconCircle, { backgroundColor: '#EFEBE9' }]}>
            <MaterialCommunityIcons name="terrain" size={20} color="#6D4C41" />
          </View>
          <Text style={styles.summaryLabel}>{t('Total Land')}</Text>
          <Text style={styles.summaryVal}>
            {formatArea(selectedFarm.landArea)} {t('Acres')}
          </Text>
        </View>

        <View style={styles.summaryCard}>
          <View
            style={[
              styles.summaryIconCircle,
              { backgroundColor: full ? '#FFF3E0' : Colors.primaryContainer },
            ]}
          >
            <MaterialCommunityIcons
              name="chart-pie"
              size={20}
              color={full ? '#EA580C' : Colors.primary}
            />
          </View>
          <Text style={styles.summaryLabel}>{t('Used Land')}</Text>
          <Text style={styles.summaryVal}>
            {formatArea(used)} {t('Acres')}
          </Text>
          <Text style={[styles.summarySub, { color: full ? '#EA580C' : Colors.primary }]}>
            {full ? 'Field Full (0 Ac free)' : `${formatArea(remaining)} Ac free`}
          </Text>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('Active Cultivations')}</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAddCustomCrop}>
          <Text style={styles.addBtnText}>+ Add Custom Crop</Text>
        </TouchableOpacity>
      </View>

      {selectedFarm.plantedCrops.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>{t('No active cultivations')}</Text>
        </View>
      ) : (
        selectedFarm.plantedCrops.map((crop) => {
          const area =
            crop.landArea ?? (cropsCount > 0 ? selectedFarm.landArea / cropsCount : 0);
          const plantedDt = new Date(crop.plantedDate);
          const daysSince = Math.max(
            0,
            Math.floor((Date.now() - plantedDt.getTime()) / 86400000),
          );
          const cycleDays = getCycleDaysForCrop(crop.cropName);
          const progress = Math.max(0, Math.min(1, daysSince / cycleDays));
          const stage =
            progress > 0.8
              ? t('Harvesting')
              : progress > 0.5
              ? t('Fruiting')
              : progress > 0.2
              ? t('Vegetative')
              : t('Seedling');
          const estHarvest = new Date(plantedDt.getTime() + cycleDays * 86400000);

          return (
            <View key={crop.cropName} style={styles.cropCard}>
              <View style={styles.cropTopRow}>
                <View style={styles.cropIconWrap}>
                  <Text style={{ fontSize: 20 }}>🌱</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cropName}>{crop.cropName}</Text>
                  <Text style={styles.cropMeta}>
                    {formatArea(area)} {t('Acres')} • {stage}
                  </Text>
                </View>
                <View style={styles.stagePill}>
                  <Text style={styles.stageText}>{stage}</Text>
                </View>
                <TouchableOpacity onPress={() => setEditTarget(crop)} style={styles.iconAction}>
                  <MaterialCommunityIcons name="pencil" size={18} color={Colors.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDeleteCrop(crop)} style={styles.iconAction}>
                  <MaterialCommunityIcons name="delete-outline" size={18} color={Colors.error} />
                </TouchableOpacity>
              </View>

              <View style={styles.progressHeader}>
                <Text style={styles.progressLabel}>{t('Progress')}</Text>
                <Text style={styles.progressPct}>{Math.trunc(progress * 100)}%</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>

              <View style={styles.datesRow}>
                <View>
                  <Text style={styles.dateLabel}>{t('Sown')}</Text>
                  <Text style={styles.dateVal}>{formatDateDdMmmYyyy(plantedDt)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.dateLabel}>{t('Est. Harvest')}</Text>
                  <Text style={styles.dateVal}>{formatDateDdMmmYyyy(estHarvest)}</Text>
                </View>
              </View>
            </View>
          );
        })
      )}

      {selectedFarm.plantedCrops.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: 18, marginBottom: 12 }]}>
            {t('Land Analytics')}
          </Text>
          <View style={styles.analyticsCard}>
            <Text style={styles.analyticsHeading}>{t('Land Utilization')}</Text>
            {selectedFarm.plantedCrops.map((crop) => {
              const area =
                crop.landArea ?? (cropsCount > 0 ? selectedFarm.landArea / cropsCount : 0);
              const pct =
                selectedFarm.landArea > 0
                  ? Math.max(0, Math.min(1, area / selectedFarm.landArea))
                  : 0;
              return (
                <View key={`util-${crop.cropName}`} style={{ marginBottom: 12 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.utilCropName}>{crop.cropName}</Text>
                    <Text style={styles.utilVal}>
                      {formatArea(area)} Ac ({Math.trunc(pct * 100)}%)
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { height: 6, marginTop: 6 }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.round(pct * 100)}%`, backgroundColor: Colors.earth },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Edit Land Area Modal */}
      <PlantCropAreaModal
        visible={Boolean(editTarget)}
        farm={selectedFarm}
        cropName={editTarget?.cropName ?? ''}
        initialArea={editTarget?.landArea}
        isEditing
        onClose={() => setEditTarget(null)}
        onConfirm={async (newArea) => {
          if (editTarget) {
            await updateCropArea(selectedFarm, editTarget.cropName, newArea);
          }
        }}
      />

      {/* Add Custom Crop Modal */}
      <Modal
        visible={addVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Custom Crop</Text>
            <Text style={styles.modalSub}>
              Available: {formatArea(remaining)} / {formatArea(selectedFarm.landArea)} Acres
            </Text>

            <Text style={styles.fieldLabel}>Crop Name</Text>
            <TextInput
              value={newCropName}
              onChangeText={(txt) => {
                setNewCropName(txt);
                if (addError) setAddError(null);
              }}
              placeholder="e.g. Tomato, Mango"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Land Area (Acres)</Text>
            <TextInput
              value={newCropArea}
              onChangeText={(txt) => {
                setNewCropArea(txt);
                if (addError) setAddError(null);
              }}
              keyboardType="decimal-pad"
              placeholder={`Max ${formatArea(remaining)} Acres`}
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            {validatingSuitability && (
              <View style={styles.validatingRow}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.validatingText}>AI is analyzing crop suitability...</Text>
              </View>
            )}

            {addError && <Text style={styles.errText}>{addError}</Text>}

            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setAddVisible(false)}
                disabled={validatingSuitability}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, validatingSuitability && { opacity: 0.7 }]}
                onPress={handleAddCustom}
                disabled={validatingSuitability}
              >
                <Text style={styles.confirmText}>Plant Crop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* AI Crop Suitability Result Modal */}
      <Modal
        visible={Boolean(validationPrompt)}
        transparent
        animationType="fade"
        onRequestClose={() => setValidationPrompt(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            {validationPrompt && (
              <>
                <Text style={styles.modalTitle}>
                  {validationPrompt.result.suitable
                    ? 'AI Crop Suitability: Suitable'
                    : 'AI Crop Suitability Warning'}
                </Text>
                <Text
                  style={[
                    styles.scoreLine,
                    { color: validationPrompt.result.suitable ? Colors.success : '#EA580C' },
                  ]}
                >
                  {validationPrompt.result.suitable ? 'Suitable' : 'Not Recommended'} • Score:{' '}
                  {Math.round(validationPrompt.result.score)}%
                </Text>

                {validationPrompt.result.reasons.length > 0 && (
                  <View style={styles.suitSection}>
                    <Text style={styles.suitHeading}>Suitability Factors:</Text>
                    {validationPrompt.result.reasons.map((r, i) => (
                      <Text key={i} style={styles.suitLine}>
                        • {r}
                      </Text>
                    ))}
                  </View>
                )}

                {validationPrompt.result.alternatives.length > 0 && (
                  <View style={styles.suitSection}>
                    <Text style={styles.suitHeading}>Recommended Alternatives:</Text>
                    <Text style={styles.suitLine}>
                      {validationPrompt.result.alternatives.join(', ')}
                    </Text>
                  </View>
                )}

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setValidationPrompt(null)}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.confirmBtn,
                      !validationPrompt.result.suitable && { backgroundColor: '#EA580C' },
                    ]}
                    onPress={async () => {
                      const pending = validationPrompt;
                      setValidationPrompt(null);
                      await logSuitabilityAudit(
                        selectedFarm.id,
                        pending.cropName,
                        pending.result.score,
                        pending.result.reasons.join('; '),
                        !pending.result.suitable,
                        getIdToken,
                      );
                      await commitPlantedCrop(pending.cropName, pending.area);
                    }}
                  >
                    <Text style={styles.confirmText}>
                      {validationPrompt.result.suitable ? 'Plant Crop' : 'Plant Anyway'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 22 },
  summaryCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  summaryIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  summaryLabel: { fontSize: 12, color: Colors.textSecondary },
  summaryVal: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary, marginTop: 2 },
  summarySub: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  addBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addBtnText: { color: Colors.white, fontWeight: '700', fontSize: 12.5 },
  emptyBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  emptyTitle: { fontSize: 14.5, color: Colors.textSecondary },
  cropCard: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cropTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  cropIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropName: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  cropMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  stagePill: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  stageText: { fontSize: 10, fontWeight: '700', color: Colors.success },
  iconAction: { padding: 6 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { fontSize: 12, fontWeight: '500', color: Colors.textSecondary },
  progressPct: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary },
  barTrack: {
    height: 9,
    borderRadius: 8,
    backgroundColor: Colors.surfaceVariant,
    overflow: 'hidden',
    marginTop: 6,
    marginBottom: 14,
  },
  barFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 8 },
  datesRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dateLabel: { fontSize: 10.5, color: Colors.textSecondary },
  dateVal: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary, marginTop: 2 },
  analyticsCard: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  analyticsHeading: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginBottom: 14 },
  utilCropName: { fontSize: 12.5, color: Colors.textPrimary },
  utilVal: { fontSize: 12.5, fontWeight: '600', color: Colors.textPrimary },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: Colors.white, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  modalSub: { fontSize: 13, color: Colors.primaryDark, fontWeight: '600', marginTop: 4, marginBottom: 12 },
  fieldLabel: { fontSize: 12.5, fontWeight: '600', color: Colors.textPrimary, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 12,
    backgroundColor: Colors.surfaceVariant,
    color: Colors.textPrimary,
  },
  validatingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  validatingText: { fontSize: 12.5, color: Colors.primary, fontWeight: '600' },
  errText: { color: Colors.error, fontSize: 12.5, marginBottom: 8, fontWeight: '500' },
  scoreLine: { fontSize: 13.5, fontWeight: '700', marginTop: 6, marginBottom: 10 },
  suitSection: { marginBottom: 10 },
  suitHeading: { fontSize: 12.5, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  suitLine: { fontSize: 12.5, color: Colors.textSecondary, lineHeight: 18 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  confirmText: { fontSize: 14, fontWeight: '700', color: Colors.white },
});
