import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  isLandFull,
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
  const [submitting, setSubmitting] = useState(false);

  const excluding = isEditing ? cropName : undefined;
  const available = farm ? getRemainingArea(farm, excluding) : 0;
  const used = farm ? getUsedLandArea(farm) : 0;
  const full = !farm || (!isEditing && isLandFull(farm));

  useEffect(() => {
    if (!visible || !farm) return;
    if (isEditing && initialArea != null && initialArea > 0) {
      setInput(formatArea(initialArea));
    } else if (!full && available > 0) {
      setInput(formatArea(available));
    } else {
      setInput('');
    }
    setError(null);
    setSubmitting(false);
  }, [visible, farm?.id, cropName, isEditing, initialArea]);

  const handleSubmit = async () => {
    if (!farm) return;
    const validationErr = validateCropAreaInput(farm, input, excluding);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    const parsed = Number(input.trim());
    setSubmitting(true);
    try {
      await onConfirm(parsed);
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Failed to save crop area.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons
                name={full ? 'alert-circle-outline' : 'sprout'}
                size={24}
                color={full ? Colors.warning : Colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {full ? 'Field Area Full' : `${isEditing ? 'Update' : 'Plant'} ${cropName}`}
              </Text>
              {farm && (
                <Text style={styles.subtitle}>
                  Field: {farm.name} ({formatArea(farm.landArea)} Acres total)
                </Text>
              )}
            </View>
          </View>

          {farm && (
            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Used area</Text>
                <Text style={styles.summaryValue}>
                  {formatArea(used)} / {formatArea(farm.landArea)} Ac
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Available to allocate</Text>
                <Text
                  style={[
                    styles.summaryValue,
                    { color: available > 0 ? Colors.primary : Colors.error },
                  ]}
                >
                  {formatArea(available)} Ac
                </Text>
              </View>
            </View>
          )}

          {full ? (
            <Text style={styles.fullMessage}>
              All {farm ? formatArea(farm.landArea) : '0'} Acres of this field are already
              allocated to existing crops. No other crops are allowed unless you edit or remove an
              existing crop from the Crops tab.
            </Text>
          ) : (
            <View>
              <Text style={styles.inputLabel}>Enter area to allocate (Acres)</Text>
              <TextInput
                value={input}
                onChangeText={(txt) => {
                  setInput(txt);
                  if (error) setError(null);
                }}
                keyboardType="decimal-pad"
                placeholder={`Max ${formatArea(available)} Acres`}
                placeholderTextColor={Colors.textHint}
                style={[styles.input, error ? styles.inputError : null]}
              />
              {error && <Text style={styles.errorText}>{error}</Text>}
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={submitting}>
              <Text style={styles.cancelText}>{full ? 'Close' : 'Cancel'}</Text>
            </TouchableOpacity>
            {!full && (
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <Text style={styles.confirmText}>
                    {isEditing ? 'Save Area' : 'Confirm Planting'}
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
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
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  summaryBox: {
    backgroundColor: Colors.background,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    gap: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  fullMessage: {
    fontSize: 13,
    lineHeight: 20,
    color: Colors.textSecondary,
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1.5,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.white,
  },
  inputError: {
    borderColor: Colors.error,
  },
  errorText: {
    marginTop: 6,
    color: Colors.error,
    fontSize: 12,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceVariant,
  },
  cancelText: {
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  confirmBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    minWidth: 120,
    alignItems: 'center',
  },
  confirmText: {
    color: Colors.white,
    fontWeight: '700',
  },
});
