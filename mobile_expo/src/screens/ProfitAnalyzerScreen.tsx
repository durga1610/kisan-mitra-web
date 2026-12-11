import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Colors, Gradients } from '../config/theme';
import { useApp } from '../context/AppContext';
import { CropProfit, ExpenseModel } from '../types/models';
import {
  addProfitRecord,
  removeProfitRecord,
  subscribeProfitRecords,
} from '../services/firestoreService';

const SEASONS = ['Kharif', 'Rabi', 'Zaid'] as const;
const FILTER_SEASONS = ['All', 'Kharif', 'Rabi', 'Zaid'] as const;

const EXPENSE_LABELS: Array<{ key: keyof ExpenseModel; label: string; color: string }> = [
  { key: 'seed', label: 'Seeds', color: '#43A047' },
  { key: 'fertilizer', label: 'Fertilizer', color: '#1E88E5' },
  { key: 'pesticide', label: 'Pesticide', color: '#8E24AA' },
  { key: 'irrigation', label: 'Irrigation', color: '#00ACC1' },
  { key: 'labor', label: 'Labor', color: '#FB8C00' },
  { key: 'machinery', label: 'Machinery', color: '#6D4C41' },
  { key: 'transport', label: 'Transport', color: '#E53935' },
  { key: 'other', label: 'Other', color: '#78909C' },
];

function formatRupees3Digit(val: number): string {
  const neg = val < 0 ? '-' : '';
  const absInt = String(Math.trunc(Math.abs(val)));
  return neg + absInt.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export const ProfitAnalyzerScreen: React.FC = () => {
  const navigation = useNavigation();
  const { user, t } = useApp();

  const [records, setRecords] = useState<CropProfit[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterVisible, setFilterVisible] = useState(false);
  const [filterSeason, setFilterSeason] = useState<string>('All');
  const [filterCrop, setFilterCrop] = useState<string>('All');

  const [modalVisible, setModalVisible] = useState(false);
  const [cropName, setCropName] = useState('');
  const [season, setSeason] = useState('Kharif');
  const [landArea, setLandArea] = useState('');
  const [yieldQ, setYieldQ] = useState('');
  const [pricePerQ, setPricePerQ] = useState('');

  const [seedCost, setSeedCost] = useState('');
  const [fertCost, setFertCost] = useState('');
  const [pestCost, setPestCost] = useState('');
  const [irrigCost, setIrrigCost] = useState('');
  const [laborCost, setLaborCost] = useState('');
  const [machineryCost, setMachineryCost] = useState('');
  const [transportCost, setTransportCost] = useState('');
  const [otherCost, setOtherCost] = useState('');
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={() => setFilterVisible(true)} style={{ paddingHorizontal: 8 }}>
          <MaterialCommunityIcons name="filter-variant" size={22} color={Colors.white} />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeProfitRecords(user.uid, (list) => {
      setRecords(list);
      setLoading(false);
    });
    return unsub;
  }, [user?.uid]);

  const calcTotalCost = (r: CropProfit) =>
    r.expenses.seed +
    r.expenses.fertilizer +
    r.expenses.pesticide +
    r.expenses.irrigation +
    r.expenses.labor +
    r.expenses.machinery +
    r.expenses.transport +
    r.expenses.other;

  const calcRevenue = (r: CropProfit) => r.yieldAmount * r.pricePerQuintal;

  const availableCrops = useMemo(() => {
    const set = new Set<string>(records.map((r) => r.cropName).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterSeason !== 'All' && r.season !== filterSeason) return false;
      if (filterCrop !== 'All' && r.cropName !== filterCrop) return false;
      return true;
    });
  }, [records, filterSeason, filterCrop]);

  const totalYearlyProfit = records.reduce(
    (sum, r) => sum + (calcRevenue(r) - calcTotalCost(r)),
    0,
  );

  // Expense distribution across all records matching ProfitProvider
  const expenseSummary = useMemo(() => {
    const totals: Record<keyof ExpenseModel, number> = {
      seed: 0,
      fertilizer: 0,
      pesticide: 0,
      irrigation: 0,
      labor: 0,
      machinery: 0,
      transport: 0,
      other: 0,
    };
    let grand = 0;
    for (const r of records) {
      for (const item of EXPENSE_LABELS) {
        const amt = r.expenses[item.key] || 0;
        totals[item.key] += amt;
        grand += amt;
      }
    }
    return { totals, grand };
  }, [records]);

  const showWaterTip =
    expenseSummary.grand > 0 && expenseSummary.totals.irrigation > expenseSummary.grand * 0.2;
  const showLaborTip =
    expenseSummary.grand > 0 && expenseSummary.totals.labor > expenseSummary.grand * 0.25;

  // Live form summary
  const formInvest =
    (Number(seedCost) || 0) +
    (Number(fertCost) || 0) +
    (Number(pestCost) || 0) +
    (Number(irrigCost) || 0) +
    (Number(laborCost) || 0) +
    (Number(machineryCost) || 0) +
    (Number(transportCost) || 0) +
    (Number(otherCost) || 0);
  const formRev = (Number(yieldQ) || 0) * (Number(pricePerQ) || 0);
  const formNet = formRev - formInvest;
  const formMargin = formRev > 0 ? Math.trunc((formNet / formRev) * 100) : 0;

  const resetForm = () => {
    setCropName('');
    setSeason('Kharif');
    setLandArea('');
    setYieldQ('');
    setPricePerQ('');
    setSeedCost('');
    setFertCost('');
    setPestCost('');
    setIrrigCost('');
    setLaborCost('');
    setMachineryCost('');
    setTransportCost('');
    setOtherCost('');
  };

  const handleSave = async () => {
    if (!user) return;
    const areaNum = Number(landArea);
    const yieldNum = Number(yieldQ);
    const priceNum = Number(pricePerQ);
    if (!cropName.trim()) {
      Alert.alert('Required', 'Please enter Crop Name.');
      return;
    }
    if (!Number.isFinite(areaNum) || areaNum <= 0 || !Number.isFinite(yieldNum) || !Number.isFinite(priceNum)) {
      Alert.alert('Invalid number', 'Please enter valid numbers for Land Area, Yield, and Price.');
      return;
    }

    setSaving(true);
    try {
      await addProfitRecord(user.uid, {
        cropName: cropName.trim(),
        season,
        landArea: areaNum,
        expenses: {
          seed: Number(seedCost) || 0,
          fertilizer: Number(fertCost) || 0,
          pesticide: Number(pestCost) || 0,
          irrigation: Number(irrigCost) || 0,
          labor: Number(laborCost) || 0,
          machinery: Number(machineryCost) || 0,
          transport: Number(transportCost) || 0,
          other: Number(otherCost) || 0,
        },
        yieldAmount: yieldNum,
        pricePerQuintal: priceNum,
        createdAt: new Date().toISOString(),
      });
      setModalVisible(false);
      resetForm();
      Alert.alert('Saved', t('Analysis saved successfully!'));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to save profit record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <LinearGradient colors={Gradients.primary} style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total Yearly Net Profit</Text>
        <Text style={styles.summaryProfit}>₹{formatRupees3Digit(totalYearlyProfit)}</Text>
        <TouchableOpacity
          style={styles.newBtn}
          onPress={() => {
            resetForm();
            setModalVisible(true);
          }}
        >
          <MaterialCommunityIcons name="plus" size={18} color={Colors.primaryDark} />
          <Text style={styles.newBtnText}>{t('New Analysis')}</Text>
        </TouchableOpacity>
      </LinearGradient>

      {/* AI-Driven Recommendations */}
      {(showWaterTip || showLaborTip) && (
        <View style={{ marginBottom: 16 }}>
          <Text style={styles.sectionTitle}>AI-Driven Recommendations</Text>
          {showWaterTip && (
            <View style={styles.insightCard}>
              <MaterialCommunityIcons name="water-outline" size={22} color={Colors.sky} />
              <View style={{ flex: 1 }}>
                <Text style={styles.insightTitle}>Water Management</Text>
                <Text style={styles.insightBody}>
                  Irrigation costs are higher than 20% of total expenses. Consider drip irrigation to
                  save up to 40% on water costs.
                </Text>
              </View>
            </View>
          )}
          {showLaborTip && (
            <View style={styles.insightCard}>
              <MaterialCommunityIcons name="account-hard-hat-outline" size={22} color="#FB8C00" />
              <View style={{ flex: 1 }}>
                <Text style={styles.insightTitle}>Labor Optimization</Text>
                <Text style={styles.insightBody}>
                  High labor costs detected. Explore small-scale machinery options to improve
                  efficiency and reduce manual dependency.
                </Text>
              </View>
            </View>
          )}
        </View>
      )}

      {/* Expense Distribution */}
      {records.length > 0 && expenseSummary.grand > 0 && (
        <View style={styles.distCard}>
          <Text style={styles.distTitle}>Expense Distribution</Text>
          {EXPENSE_LABELS.map((item) => {
            const amt = expenseSummary.totals[item.key];
            if (amt <= 0) return null;
            const pct = Math.round((amt / expenseSummary.grand) * 100);
            return (
              <View key={item.key} style={styles.distRow}>
                <View style={[styles.distDot, { backgroundColor: item.color }]} />
                <Text style={styles.distName}>{item.label}</Text>
                <View style={styles.distTrack}>
                  <View
                    style={[
                      styles.distFill,
                      { width: `${pct}%`, backgroundColor: item.color },
                    ]}
                  />
                </View>
                <Text style={styles.distPct}>
                  ₹{formatRupees3Digit(amt)} ({pct}%)
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <Text style={styles.sectionTitle}>Financial History</Text>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 20 }} />
      ) : filteredRecords.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyHeading}>{t('No Analysis Found')}</Text>
          <Text style={styles.emptyText}>{t('Start your first profit analysis now.')}</Text>
        </View>
      ) : (
        filteredRecords.map((r) => {
          const cost = calcTotalCost(r);
          const rev = calcRevenue(r);
          const net = rev - cost;
          const margin = rev > 0 ? (net / rev) * 100 : 0;
          const clampedMargin = Math.max(0, Math.min(100, margin));

          return (
            <View key={r.id} style={styles.recordCard}>
              <View style={styles.recordTop}>
                <View>
                  <Text style={styles.recordCrop}>{r.cropName}</Text>
                  <Text style={styles.recordMeta}>
                    {r.season} • {r.landArea} Acres
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    user &&
                    Alert.alert('Delete Record', `Remove ${r.cropName} analysis?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => removeProfitRecord(user.uid, r.id),
                      },
                    ])
                  }
                >
                  <MaterialCommunityIcons name="delete-outline" size={20} color={Colors.error} />
                </TouchableOpacity>
              </View>

              <View style={styles.financeRow}>
                <View style={styles.financeCol}>
                  <Text style={styles.financeLabel}>Investment</Text>
                  <Text style={styles.financeVal}>₹{Math.trunc(cost)}</Text>
                </View>
                <View style={styles.financeCol}>
                  <Text style={styles.financeLabel}>Revenue</Text>
                  <Text style={styles.financeVal}>₹{Math.trunc(rev)}</Text>
                </View>
                <View style={styles.financeCol}>
                  <Text style={styles.financeLabel}>Profit</Text>
                  <Text style={[styles.financeVal, { color: Colors.success }]}>
                    ₹{Math.trunc(net)}
                  </Text>
                </View>
              </View>

              <View style={styles.marginHeader}>
                <Text style={styles.marginLabel}>{t('Profit Margin')}</Text>
                <Text style={styles.marginPct}>{margin.toFixed(1)}%</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${clampedMargin}%` }]} />
              </View>
            </View>
          );
        })
      )}

      {/* Filter History Modal */}
      <Modal
        visible={filterVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '75%' }]}>
            <Text style={styles.modalTitle}>{t('Filter History')}</Text>
            <Text style={styles.filterGroupLabel}>Season</Text>
            <View style={styles.seasonRow}>
              {FILTER_SEASONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.seasonChip, filterSeason === s && styles.seasonChipActive]}
                  onPress={() => setFilterSeason(s)}
                >
                  <Text
                    style={[
                      styles.seasonText,
                      filterSeason === s && styles.seasonTextActive,
                    ]}
                  >
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.filterGroupLabel, { marginTop: 12 }]}>Crop</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
              <View style={styles.seasonRow}>
                {availableCrops.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.seasonChip, filterCrop === c && styles.seasonChipActive]}
                    onPress={() => setFilterCrop(c)}
                  >
                    <Text
                      style={[
                        styles.seasonText,
                        filterCrop === c && styles.seasonTextActive,
                      ]}
                    >
                      {c}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <TouchableOpacity style={styles.saveBtn} onPress={() => setFilterVisible(false)}>
              <Text style={styles.saveText}>{t('Close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* New Profit Analysis Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('New Profit Analysis')}</Text>

            {/* Live Estimated Summary Banner */}
            <View style={styles.liveEstBanner}>
              <Text style={styles.liveEstTitle}>{t('Estimated Net Profit')}</Text>
              <Text style={styles.liveEstAmount}>₹{Math.trunc(formNet)}</Text>
              <View style={styles.liveEstRow}>
                <Text style={styles.liveEstSub}>Investment: ₹{Math.trunc(formInvest)}</Text>
                <Text style={styles.liveEstSub}>Revenue: ₹{Math.trunc(formRev)}</Text>
                <Text style={styles.liveEstSub}>Margin: {formMargin}%</Text>
              </View>
            </View>

            <Text style={styles.expHeading}>Basic Information</Text>
            <TextInput
              value={cropName}
              onChangeText={setCropName}
              placeholder="Crop Name"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <View style={styles.seasonRow}>
              {SEASONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.seasonChip, season === s && styles.seasonChipActive]}
                  onPress={() => setSeason(s)}
                >
                  <Text style={[styles.seasonText, season === s && styles.seasonTextActive]}>
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={landArea}
              onChangeText={setLandArea}
              keyboardType="decimal-pad"
              placeholder="Land Area (Acres)"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.expHeading}>Expenses (₹)</Text>
            <View style={styles.expGrid}>
              <TextInput value={seedCost} onChangeText={setSeedCost} keyboardType="numeric" placeholder="Seed ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={fertCost} onChangeText={setFertCost} keyboardType="numeric" placeholder="Fertilizer ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={pestCost} onChangeText={setPestCost} keyboardType="numeric" placeholder="Pesticide ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={irrigCost} onChangeText={setIrrigCost} keyboardType="numeric" placeholder="Irrigation ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={laborCost} onChangeText={setLaborCost} keyboardType="numeric" placeholder="Labor ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={machineryCost} onChangeText={setMachineryCost} keyboardType="numeric" placeholder="Machinery ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={transportCost} onChangeText={setTransportCost} keyboardType="numeric" placeholder="Transport ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
              <TextInput value={otherCost} onChangeText={setOtherCost} keyboardType="numeric" placeholder="Other ₹" placeholderTextColor={Colors.textHint} style={styles.expInput} />
            </View>

            <Text style={styles.expHeading}>Yield & Selling Price</Text>
            <TextInput
              value={yieldQ}
              onChangeText={setYieldQ}
              keyboardType="decimal-pad"
              placeholder="Total Yield (Quintals)"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <TextInput
              value={pricePerQ}
              onChangeText={setPricePerQ}
              keyboardType="decimal-pad"
              placeholder="Price per Quintal (₹)"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Saving...' : t('Save Analysis')}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  summaryCard: { borderRadius: 20, padding: 20, marginBottom: 18 },
  summaryLabel: { color: '#E8F5E9', fontSize: 13 },
  summaryProfit: { color: Colors.white, fontSize: 32, fontWeight: '800', marginTop: 4 },
  newBtn: {
    alignSelf: 'flex-start',
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.white,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  newBtnText: { fontWeight: '700', color: Colors.primaryDark, fontSize: 13.5 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  insightCard: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 8,
  },
  insightTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  insightBody: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2, lineHeight: 18 },
  distCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 16,
    gap: 8,
  },
  distTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  distDot: { width: 10, height: 10, borderRadius: 5 },
  distName: { width: 72, fontSize: 12, color: Colors.textPrimary },
  distTrack: {
    flex: 1,
    height: 7,
    borderRadius: 6,
    backgroundColor: Colors.surfaceVariant,
    overflow: 'hidden',
  },
  distFill: { height: '100%', borderRadius: 6 },
  distPct: { width: 92, fontSize: 11, textAlign: 'right', color: Colors.textSecondary, fontWeight: '600' },

  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyHeading: { fontSize: 15.5, fontWeight: '700', color: Colors.textPrimary },
  emptyText: { color: Colors.textSecondary, fontSize: 13.5 },
  recordCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  recordTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recordCrop: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  recordMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  financeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, marginBottom: 12 },
  financeCol: { alignItems: 'flex-start' },
  financeLabel: { fontSize: 11, color: Colors.textSecondary },
  financeVal: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginTop: 2 },
  marginHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  marginLabel: { fontSize: 11.5, color: Colors.textSecondary },
  marginPct: { fontSize: 11.5, fontWeight: '700', color: Colors.primaryDark },
  barTrack: {
    height: 6,
    borderRadius: 6,
    backgroundColor: Colors.surfaceVariant,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 6, backgroundColor: Colors.primary },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalScroll: { maxHeight: '92%' },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  liveEstBanner: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 14,
    padding: 14,
  },
  liveEstTitle: { fontSize: 12, color: Colors.primaryDark, fontWeight: '600' },
  liveEstAmount: { fontSize: 24, fontWeight: '800', color: Colors.primaryDark, marginTop: 2 },
  liveEstRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  liveEstSub: { fontSize: 11.5, color: Colors.primaryDark, fontWeight: '600' },
  filterGroupLabel: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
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
  seasonRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  seasonChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  seasonChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  seasonText: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  seasonTextActive: { color: Colors.white },
  expHeading: { fontSize: 13.5, fontWeight: '700', color: Colors.textPrimary, marginTop: 4 },
  expGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  expInput: {
    width: '48%',
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: Colors.surfaceVariant,
    color: Colors.textPrimary,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  cancelText: { fontWeight: '600', color: Colors.textSecondary },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    marginTop: 4,
  },
  saveText: { fontWeight: '700', color: Colors.white },
});
