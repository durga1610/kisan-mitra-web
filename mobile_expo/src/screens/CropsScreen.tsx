import React, { useState } from 'react';
import {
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
import { PlantedCropModel } from '../types/models';
import {
  formatArea,
  getRemainingArea,
  getUsedLandArea,
  isLandFull,
  validateCropAreaInput,
} from '../utils/farmArea';
import { PlantCropAreaModal } from '../components/PlantCropAreaModal';

export const CropsScreen: React.FC = () => {
  const { selectedFarm, plantCrop, updateCropArea, deleteCrop } = useApp();

  const [editingCrop, setEditingCrop] = useState<PlantedCropModel | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customArea, setCustomArea] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  if (!selectedFarm) {
    return (
      <View style={styles.centered}>
        <MaterialCommunityIcons name="sprout-outline" size={54} color={Colors.textHint} />
        <Text style={styles.emptyTitle}>No farm field selected</Text>
      </View>
    );
  }

  const used = getUsedLandArea(selectedFarm);
  const remaining = getRemainingArea(selectedFarm);
  const full = isLandFull(selectedFarm);

  const openAddCrop = () => {
    if (full) {
      Alert.alert(
        'Field Area Full',
        `All ${formatArea(selectedFarm.landArea)} Acres of ${selectedFarm.name} are allocated. Remove or resize an existing crop first.`,
      );
      return;
    }
    setCustomName('');
    setCustomArea(formatArea(remaining));
    setAddError(null);
    setAddOpen(true);
  };

  const submitCustomCrop = async () => {
    const cleanName = customName.trim();
    if (!cleanName) {
      setAddError('Please enter a crop name.');
      return;
    }
    const err = validateCropAreaInput(selectedFarm, customArea);
    if (err) {
      setAddError(err);
      return;
    }
    await plantCrop(selectedFarm, cleanName, Number(customArea.trim()));
    setAddOpen(false);
  };

  const confirmDelete = (crop: PlantedCropModel) => {
    Alert.alert('Remove Crop', `Remove ${crop.cropName} from ${selectedFarm.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteCrop(selectedFarm, crop.cropName),
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Total Land</Text>
            <Text style={styles.summaryValue}>{formatArea(selectedFarm.landArea)} Ac</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Used Land</Text>
            <Text style={[styles.summaryValue, { color: full ? Colors.warning : Colors.primary }]}>
              {formatArea(used)} Ac
            </Text>
            <Text style={styles.summarySub}>
              {full ? 'Field Full (0 Ac free)' : `${formatArea(remaining)} Ac free`}
            </Text>
          </View>
        </View>

        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>Active Cultivations</Text>
          <TouchableOpacity style={styles.addBtn} onPress={openAddCrop}>
            <MaterialCommunityIcons name="plus" size={18} color={Colors.white} />
            <Text style={styles.addBtnText}>Add Crop</Text>
          </TouchableOpacity>
        </View>

        {selectedFarm.plantedCrops.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptySub}>No active crops planted yet.</Text>
          </View>
        ) : (
          selectedFarm.plantedCrops.map((crop) => {
            const area = crop.landArea ?? 0;
            const ratio = selectedFarm.landArea > 0 ? Math.min(1, area / selectedFarm.landArea) : 0;
            const daysAgo = Math.max(
              0,
              Math.floor((Date.now() - new Date(crop.plantedDate).getTime()) / (1000 * 60 * 60 * 24)),
            );
            const stage = daysAgo < 20 ? 'Seedling' : daysAgo < 60 ? 'Vegetative' : 'Flowering / Harvest';

            return (
              <View key={crop.cropName} style={styles.cropCard}>
                <View style={styles.cropTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cropTitle}>{crop.cropName}</Text>
                    <Text style={styles.cropMeta}>
                      {formatArea(area)} Acres • Planted {daysAgo}d ago
                    </Text>
                  </View>
                  <View style={styles.stageBadge}>
                    <Text style={styles.stageText}>{stage}</Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.pctText}>{Math.round(ratio * 100)}% of field</Text>
                  <View style={{ flexDirection: 'row', gap: 14 }}>
                    <TouchableOpacity onPress={() => setEditingCrop(crop)}>
                      <Text style={styles.editLink}>Edit Area</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => confirmDelete(crop)}>
                      <Text style={styles.deleteLink}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <PlantCropAreaModal
        visible={editingCrop !== null}
        farm={selectedFarm}
        cropName={editingCrop?.cropName ?? ''}
        initialArea={editingCrop?.landArea}
        isEditing
        onClose={() => setEditingCrop(null)}
        onConfirm={async (newArea) => {
          if (editingCrop) {
            await updateCropArea(selectedFarm, editingCrop.cropName, newArea);
          }
        }}
      />

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Custom Crop</Text>
            <Text style={styles.modalSub}>
              Remaining available: {formatArea(remaining)} / {formatArea(selectedFarm.landArea)} Acres
            </Text>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="Crop name (e.g. Tomato)"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <TextInput
              value={customArea}
              onChangeText={(t) => {
                setCustomArea(t);
                setAddError(null);
              }}
              keyboardType="decimal-pad"
              placeholder={`Area in Acres (max ${formatArea(remaining)})`}
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            {addError && <Text style={styles.errorText}>{addError}</Text>}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={submitCustomCrop}>
                <Text style={styles.saveText}>Plant Crop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background, gap: 10 },
  emptyTitle: { fontSize: 15, color: Colors.textSecondary, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  summaryCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  summaryLabel: { fontSize: 12, color: Colors.textSecondary },
  summaryValue: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginTop: 4 },
  summarySub: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 2 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addBtnText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  emptyCard: { backgroundColor: Colors.white, borderRadius: 16, padding: 20, alignItems: 'center' },
  emptySub: { color: Colors.textSecondary },
  cropCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cropTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  cropTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  cropMeta: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  stageBadge: { backgroundColor: Colors.primaryContainer, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  stageText: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark },
  progressTrack: { height: 8, backgroundColor: Colors.surfaceVariant, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: Colors.primary },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  pctText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  editLink: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
  deleteLink: { color: Colors.error, fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: Colors.white, borderRadius: 20, padding: 20, gap: 12 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  modalSub: { fontSize: 12.5, color: Colors.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  errorText: { color: Colors.error, fontSize: 12.5 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: Colors.surfaceVariant },
  cancelText: { color: Colors.textSecondary, fontWeight: '600' },
  saveBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: Colors.primary },
  saveText: { color: Colors.white, fontWeight: '700' },
});
