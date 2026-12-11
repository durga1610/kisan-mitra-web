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
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { SOIL_TYPES, WATER_AVAILABILITY_OPTIONS } from '../data/indianFarmData';

type EditRoute = RouteProp<RootStackParamList, 'EditFarm'>;

export const EditFarmScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<EditRoute>();
  const { farms, createFarm, updateFarm } = useApp();

  const existing = farms.find((f) => f.id === route.params?.farmId);
  const isNew = !existing;

  const [name, setName] = useState(existing?.name ?? '');
  const [village, setVillage] = useState(existing?.village ?? '');
  const [district, setDistrict] = useState(existing?.district ?? '');
  const [stateName, setStateName] = useState(existing?.state ?? '');
  const [landArea, setLandArea] = useState(existing ? String(existing.landArea) : '');
  const [soilType, setSoilType] = useState(existing?.soilType ?? '');
  const [waterAvail, setWaterAvail] = useState(existing?.waterAvailability ?? '');
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<'soil' | 'water' | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: isNew ? 'Add New Field' : 'Edit Field' });
  }, [navigation, isNew]);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Validation', 'Field Name is required');
      return;
    }
    if (!village.trim() || !district.trim() || !stateName.trim()) {
      Alert.alert('Validation', 'Village, District, and State are required');
      return;
    }
    const areaNum = Number(landArea);
    if (!Number.isFinite(areaNum) || areaNum <= 0) {
      Alert.alert('Validation', 'Land Area is required');
      return;
    }
    if (!soilType || !waterAvail) {
      Alert.alert('Validation', 'Please select Soil Type and Water Availability');
      return;
    }

    setSaving(true);
    try {
      if (existing) {
        const hasAddressChanged =
          existing.village !== village.trim() ||
          existing.district !== district.trim() ||
          existing.state !== stateName.trim();
        await updateFarm(existing.id, {
          name: name.trim(),
          village: village.trim(),
          district: district.trim(),
          state: stateName.trim(),
          landArea: areaNum,
          soilType,
          waterAvailability: waterAvail,
          ...(hasAddressChanged ? { latitude: null, longitude: null } : {}),
        });
      } else {
        await createFarm({
          name: name.trim(),
          village: village.trim(),
          district: district.trim(),
          state: stateName.trim(),
          landArea: areaNum,
          soilType,
          waterAvailability: waterAvail,
          preferredCrops: [],
          plantedCrops: [],
          latitude: null,
          longitude: null,
        });
      }
      Alert.alert('Saved', 'Field saved successfully!');
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Error', `Error: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.sectionHeading}>Field Details</Text>

      <Text style={styles.label}>Field Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g. North Farm"
        placeholderTextColor={Colors.textHint}
        style={styles.input}
      />

      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Village</Text>
          <TextInput
            value={village}
            onChangeText={setVillage}
            placeholder="Village name"
            placeholderTextColor={Colors.textHint}
            style={styles.input}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>District</Text>
          <TextInput
            value={district}
            onChangeText={setDistrict}
            placeholder="District name"
            placeholderTextColor={Colors.textHint}
            style={styles.input}
          />
        </View>
      </View>

      <Text style={styles.label}>State</Text>
      <TextInput
        value={stateName}
        onChangeText={setStateName}
        placeholder="Enter state"
        placeholderTextColor={Colors.textHint}
        style={styles.input}
      />

      <Text style={styles.label}>Land Area (Acres)</Text>
      <TextInput
        value={landArea}
        onChangeText={setLandArea}
        keyboardType="decimal-pad"
        placeholder="e.g. 5.5"
        placeholderTextColor={Colors.textHint}
        style={styles.input}
      />

      <Text style={styles.label}>Soil Type</Text>
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setPicker('soil')}>
        <Text style={[styles.pickerText, !soilType && { color: Colors.textHint }]}>
          {soilType || 'Select Soil Type'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>

      <Text style={styles.label}>Water Availability</Text>
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setPicker('water')}>
        <Text style={[styles.pickerText, !waterAvail && { color: Colors.textHint }]}>
          {waterAvail || 'Select Water Availability'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.saveText}>Save Field</Text>
        )}
      </TouchableOpacity>

      <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {picker === 'soil' ? 'Select Soil Type' : 'Select Water Availability'}
            </Text>
            {(picker === 'soil'
              ? SOIL_TYPES.map((s) => s.name)
              : WATER_AVAILABILITY_OPTIONS
            ).map((opt) => (
              <TouchableOpacity
                key={opt}
                style={styles.optRow}
                onPress={() => {
                  if (picker === 'soil') setSoilType(opt);
                  else setWaterAvail(opt);
                  setPicker(null);
                }}
              >
                <Text style={styles.optText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  sectionHeading: { fontSize: 16, fontWeight: '700', color: Colors.primary, marginBottom: 14 },
  label: { fontSize: 13.5, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6 },
  twoCol: { flexDirection: 'row', gap: 10 },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.white,
    marginBottom: 14,
  },
  pickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: Colors.white,
    marginBottom: 14,
  },
  pickerText: { fontSize: 15, color: Colors.textPrimary },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 14,
  },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 10, color: Colors.textPrimary },
  optRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  optText: { fontSize: 15, color: Colors.textPrimary },
});
