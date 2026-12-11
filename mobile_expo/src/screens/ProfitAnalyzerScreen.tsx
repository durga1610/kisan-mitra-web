import React, { useEffect, useState } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { CropProfit, ExpenseModel } from '../types/models';
import {
  addProfitRecord,
  removeProfitRecord,
  subscribeProfitRecords,
} from '../services/firestoreService';

export const ProfitAnalyzerScreen: React.FC = () => {
  const { user } = useApp();
  const [records, setRecords] = useState<CropProfit[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [cropName, setCropName] = useState('');
  const [season, setSeason] = useState('Rabi');
  const [landArea, setLandArea] = useState('2');
  const [yieldQ, setYieldQ] = useState('');
  const [pricePerQ, setPricePerQ] = useState('');
  const [seedCost, setSeedCost] = useState('0');
  const [fertCost, setFertCost] = useState('0');
  const [laborCost, setLaborCost] = useState('0');
  const [irrCost, setIrrCost] = useState('0');
  const [otherCost, setOtherCost] = useState('0');

  useEffect(() => {
    if (!user) return;
    return subscribeProfitRecords(user.uid, setRecords);
  }, [user?.uid]);

  const computeTotals = (r: CropProfit) => {
    const e = r.expenses;
    const totalCost =
      e.seed +
      e.fertilizer +
      e.pesticide +
      e.irrigation +
      e.labor +
      e.machinery +
      e.transport +
      e.other;
    const revenue = r.yieldAmount * r.pricePerQuintal;
    return { totalCost, revenue, netProfit: revenue - totalCost };
  };

  const totalYearlyProfit = records.reduce((s, r) => s + computeTotals(r).netProfit, 0);

  const handleSave = async () => {
    if (!user) return;
    if (!cropName.trim() || !yieldQ.trim() || !pricePerQ.trim()) {
      Alert.alert('Missing Fields', 'Please enter Crop Name, Yield (Quintals), and Price/Quintal.');
      return;
    }

    const expenses: ExpenseModel = {
      seed: Number(seedCost) || 0,
      fertilizer: Number(fertCost) || 0,
      pesticide: 0,
      irrigation: Number(irrCost) || 0,
      labor: Number(laborCost) || 0,
      machinery: 0,
      transport: 0,
      other: Number(otherCost) || 0,
    };

    await addProfitRecord(user.uid, {
      cropName: cropName.trim(),
      season,
      landArea: Number(landArea) || 1,
      expenses,
      yieldAmount: Number(yieldQ) || 0,
      pricePerQuintal: Number(pricePerQ) || 0,
      createdAt: new Date().toISOString(),
    });
    setModalOpen(false);
    setCropName('');
    setYieldQ('');
    setPricePerQ('');
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <LinearGradient colors={Gradients.primary} style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Total Yearly Net Profit</Text>
          <Text style={styles.summaryValue}>
            ₹{Math.round(totalYearlyProfit).toLocaleString('en-IN')}
          </Text>
        </LinearGradient>

        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>Financial History ({records.length})</Text>
          <TouchableOpacity style={styles.addBtn} onPress={() => setModalOpen(true)}>
            <MaterialCommunityIcons name="plus" size={18} color={Colors.white} />
            <Text style={styles.addBtnText}>New Analysis</Text>
          </TouchableOpacity>
        </View>

        {records.length === 0 ? (
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="chart-line" size={50} color={Colors.textHint} />
            <Text style={styles.emptyText}>No profit records yet. Add your first analysis.</Text>
          </View>
        ) : (
          records.map((r) => {
            const { totalCost, revenue, netProfit } = computeTotals(r);
            return (
              <View key={r.id} style={styles.recordCard}>
                <View style={styles.recordTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cropName}>
                      {r.cropName} ({r.season})
                    </Text>
                    <Text style={styles.metaText}>
                      {r.landArea} Ac • Yield: {r.yieldAmount} q @ ₹{r.pricePerQuintal}/q
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => user && removeProfitRecord(user.uid, r.id)}
                  >
                    <MaterialCommunityIcons name="delete-outline" size={20} color={Colors.error} />
                  </TouchableOpacity>
                </View>

                <View style={styles.statsRow}>
                  <Text style={styles.statText}>Cost: ₹{Math.round(totalCost).toLocaleString('en-IN')}</Text>
                  <Text style={styles.statText}>Rev: ₹{Math.round(revenue).toLocaleString('en-IN')}</Text>
                  <Text
                    style={[
                      styles.netText,
                      { color: netProfit >= 0 ? Colors.success : Colors.error },
                    ]}
                  >
                    Net: ₹{Math.round(netProfit).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>New Crop Profit Analysis</Text>
              <TextInput
                value={cropName}
                onChangeText={setCropName}
                placeholder="Crop Name (e.g. Wheat)"
                placeholderTextColor={Colors.textHint}
                style={styles.input}
              />
              <View style={styles.seasonRow}>
                {['Kharif', 'Rabi', 'Zaid'].map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.seasonChip, season === s && styles.seasonChipActive]}
                    onPress={() => setSeason(s)}
                  >
                    <Text style={[styles.seasonText, season === s && { color: Colors.white }]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput value={landArea} onChangeText={setLandArea} keyboardType="decimal-pad" placeholder="Area (Acres)" placeholderTextColor={Colors.textHint} style={styles.input} />
              <TextInput value={yieldQ} onChangeText={setYieldQ} keyboardType="decimal-pad" placeholder="Total Yield (Quintals)" placeholderTextColor={Colors.textHint} style={styles.input} />
              <TextInput value={pricePerQ} onChangeText={setPricePerQ} keyboardType="decimal-pad" placeholder="Market Price per Quintal (₹)" placeholderTextColor={Colors.textHint} style={styles.input} />
              <Text style={styles.subLabel}>Expenses (₹)</Text>
              <View style={styles.expGrid}>
                <TextInput value={seedCost} onChangeText={setSeedCost} keyboardType="numeric" placeholder="Seed ₹" placeholderTextColor={Colors.textHint} style={styles.halfInput} />
                <TextInput value={fertCost} onChangeText={setFertCost} keyboardType="numeric" placeholder="Fertilizer ₹" placeholderTextColor={Colors.textHint} style={styles.halfInput} />
                <TextInput value={laborCost} onChangeText={setLaborCost} keyboardType="numeric" placeholder="Labor ₹" placeholderTextColor={Colors.textHint} style={styles.halfInput} />
                <TextInput value={irrCost} onChangeText={setIrrCost} keyboardType="numeric" placeholder="Irrigation ₹" placeholderTextColor={Colors.textHint} style={styles.halfInput} />
                <TextInput value={otherCost} onChangeText={setOtherCost} keyboardType="numeric" placeholder="Other ₹" placeholderTextColor={Colors.textHint} style={styles.halfInput} />
              </View>
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                  <Text style={styles.saveText}>Save Analysis</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  summaryCard: { borderRadius: 24, padding: 24, alignItems: 'center', marginBottom: 20 },
  summaryLabel: { color: 'rgba(255,255,255,0.88)', fontSize: 13.5, fontWeight: '600' },
  summaryValue: { color: Colors.white, fontSize: 34, fontWeight: '800', marginTop: 4 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  addBtnText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  emptyBox: { backgroundColor: Colors.white, borderRadius: 18, padding: 32, alignItems: 'center', gap: 10 },
  emptyText: { color: Colors.textSecondary, textAlign: 'center' },
  recordCard: { backgroundColor: Colors.white, borderRadius: 18, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: Colors.divider },
  recordTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  cropName: { fontSize: 15.5, fontWeight: '800', color: Colors.textPrimary },
  metaText: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.divider },
  statText: { fontSize: 12.5, color: Colors.textSecondary, fontWeight: '600' },
  netText: { fontSize: 13.5, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: Colors.white, borderRadius: 22, padding: 20, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  input: { borderWidth: 1, borderColor: Colors.divider, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.textPrimary },
  seasonRow: { flexDirection: 'row', gap: 8 },
  seasonChip: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: Colors.surfaceVariant, alignItems: 'center' },
  seasonChipActive: { backgroundColor: Colors.primary },
  seasonText: { fontWeight: '700', fontSize: 13, color: Colors.textSecondary },
  subLabel: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary, marginTop: 4 },
  expGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  halfInput: { width: '48%', borderWidth: 1, borderColor: Colors.divider, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13.5, color: Colors.textPrimary },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: Colors.surfaceVariant },
  cancelText: { color: Colors.textSecondary, fontWeight: '600' },
  saveBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: Colors.primary },
  saveText: { color: Colors.white, fontWeight: '700' },
});
