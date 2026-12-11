import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';
import { FarmModel } from '../types/models';
import {
  AREA_EPSILON,
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  hasPlantedCrop,
  validateCropAreaInput,
} from '../utils/farmArea';

interface PlantCropAreaModalProps {
  visible: boolean;
  farm: FarmModel | null;
  cropName: string;
  initialArea?: number | null;
  isEditing?: boolean;
  onClose: () => void;
  onConfirm: (areaAcres: number) => Promise<void>;
}

export const PlantCropAreaModal: React.FC<PlantCropAreaModalProps> = ({
  visible,
  farm,
  cropName,
  initialArea,
  isEditing = false,
  onClose,
  onConfirm,
}) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const excludingCrop = isEditing ? cropName : undefined;
  const available = farm ? getRemainingArea(farm, excludingCrop) : 0;
  const used = farm ? getUsedLandArea(farm) : 0;
  const total = farm?.landArea ?? 0;

  const isFieldFull = farm ? available <= AREA_EPSILON : false;
  const isUnsetLand = farm ? total <= AREA_EPSILON : false;
  const isDuplicate = farm && !isEditing ? hasPlantedCrop(farm, cropName) : false;

  useEffect(() => {
    if (visible && farm) {
      if (isEditing && initialArea != null && initialArea > 0) {
        setInput(formatArea(initialArea));
      } else {
        setInput('');
      }
      setError(null);
      setSaving(false);
    }
  }, [visible, farm?.id, cropName, initialArea, isEditing]);

  if (!farm) return null;

  const remainingText = formatArea(available);
  const usedText = formatArea(used);
  const totalText = formatArea(total);

  const handleConfirm = async () => {
    const err = validateCropAreaInput(farm, input, excludingCrop);
    if (err) {
      setError(err);
      return;
    }
    const parsed = Math.min(Number(input.trim()), available);
    setSaving(true);
    setError(null);
    try {
      await onConfirm(parsed);
      onClose();
      if (!isEditing) {
        const afterRemaining = Math.max(0, available - parsed);
        const message =
          afterRemaining <= AREA_EPSILON
            ? `✅ ${cropName} planted (${formatArea(parsed)} Acres). Field is now full (${totalText}/${totalText} Acres used)!`
            : `✅ ${cropName} planted (${formatArea(parsed)} Acres). Remaining area: ${formatArea(afterRemaining)} Acres.`;
        Alert.alert('Crop Planted', message);
      }
    } catch (e: any) {
      setError(e?.message || `Failed to save crop: ${cropName}`);
    } finally {
      setSaving(false);
    }
  };

  if (isUnsetLand) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Field Area Missing</Text>
            <Text style={styles.fullMsg}>
              Field area is not set. Please update your field area in Profile before planting.
            </Text>
            <TouchableOpacity style={styles.confirmBtn} onPress={onClose}>
              <Text style={styles.confirmText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  if (isDuplicate) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Already Planted</Text>
            <Text style={styles.fullMsg}>
              {cropName} is already planted in your field!
            </Text>
            <TouchableOpacity style={styles.confirmBtn} onPress={onClose}>
              <Text style={styles.confirmText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <MaterialCommunityIcons
                name={isFieldFull ? 'lock-outline' : 'sprout'}
                size={22}
                color={isFieldFull ? '#EA580C' : Colors.primary}
              />
              <Text style={styles.title}>
                {isFieldFull
                  ? 'Field Area Full'
                  : isEditing
                  ? 'Edit Land Area'
                  : `Plant ${cropName}`}
              </Text>
            </View>
          </View>

          {isFieldFull ? (
            <View style={styles.fullBox}>
              <Text style={styles.fullMsg}>
                All {usedText} of {totalText} Acres in &ldquo;{farm.name}&rdquo; are already
                allocated to planted crops. No other crops are allowed unless you reduce or remove
                an existing crop in Crops Management.
              </Text>
              <TouchableOpacity style={styles.confirmBtn} onPress={onClose}>
                <Text style={styles.confirmText}>OK</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.summaryBox}>
                <Text style={styles.fieldTitle}>{farm.name}</Text>
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>Field Area: {totalText} Ac</Text>
                  <Text style={styles.statLabel}>Used: {usedText} Ac</Text>
                </View>
                <Text style={styles.availableLine}>Available: {remainingText} Acres</Text>
              </View>

              <Text style={styles.inputLabel}>
                {isEditing
                  ? `Max available for ${cropName}: ${remainingText} Acres`
                  : 'Area to Plant (Acres)'}
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  onChangeText={(txt) => {
                    setInput(txt);
                    if (error) setError(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder={`Max ${remainingText} Acres`}
                  placeholderTextColor={Colors.textHint}
                  style={styles.input}
                />
                <Text style={styles.suffix}>Acres</Text>
              </View>

              {!isEditing && (
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={() => {
                    setInput(remainingText);
                    setError(null);
                  }}
                >
                  <MaterialCommunityIcons name="check-all" size={15} color={Colors.primary} />
                  <Text style={styles.chipBtnText}>Use remaining ({remainingText} Ac)</Text>
                </TouchableOpacity>
              )}

              {error && <Text style={styles.errorText}>{error}</Text>}

              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, saving && { opacity: 0.7 }]}
                  onPress={handleConfirm}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={Colors.white} />
                  ) : (
                    <Text style={styles.confirmText}>
                      {isEditing ? 'Save' : 'Confirm Plant'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  summaryBox: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  fieldTitle: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  statLabel: { fontSize: 12, color: Colors.textSecondary },
  availableLine: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  inputLabel: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    backgroundColor: Colors.surfaceVariant,
    paddingRight: 12,
    marginBottom: 8,
  },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  suffix: { fontSize: 13, color: Colors.textSecondary, fontWeight: '600' },
  chipBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 6,
  },
  chipBtnText: { fontSize: 12, fontWeight: '600', color: Colors.primary },
  errorText: { fontSize: 12.5, color: Colors.error, fontWeight: '500', marginBottom: 8 },
  fullBox: { gap: 14 },
  fullMsg: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20, marginBottom: 12 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  confirmBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  confirmText: { fontSize: 14, fontWeight: '700', color: Colors.white },
});
