import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import {
  getDistrictsForState,
  INDIAN_STATES,
  SOIL_TYPES,
  WATER_AVAILABILITY_OPTIONS,
} from '../data/indianFarmData';
import { RootStackParamList } from '../navigation/types';
import { geocodeLocationAddress, reverseGeocodeNominatim } from '../services/weatherService';

type SetupRoute = RouteProp<RootStackParamList, 'ProfileSetup'>;

interface DraftField {
  name: string;
  state: string;
  district: string;
  village: string;
  landArea: number;
  soilType: string;
  waterAvailability: string;
  latitude: number | null;
  longitude: number | null;
}

export const ProfileSetupScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<SetupRoute>();
  const addFieldMode = Boolean(route.params?.addFieldMode);

  const { user, userProfile, farms, createFarm, saveUserProfile, selectFarm, t } = useApp();

  const [step, setStep] = useState<0 | 1 | 2 | 3>(addFieldMode ? 2 : 0);
  const [totalFieldsTarget, setTotalFieldsTarget] = useState<number>(1);
  const [currentFieldIndex, setCurrentFieldIndex] = useState<number>(1);
  const [pendingFields, setPendingFields] = useState<DraftField[]>([]);

  const [farmerName, setFarmerName] = useState(userProfile?.name ?? user?.displayName ?? '');
  const [phone, setPhone] = useState(userProfile?.phone ?? '');

  const [fieldName, setFieldName] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [landArea, setLandArea] = useState('');
  const [soilType, setSoilType] = useState('');
  const [waterAvail, setWaterAvail] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickerType, setPickerType] = useState<'state' | 'district' | 'soil' | 'water' | null>(null);

  useEffect(() => {
    navigation.setOptions({
      title: step === 0 ? t('Farmer Profile') : t('Manage Fields'),
    });
  }, [navigation, step, t]);

  const districtsForState = selectedState ? getDistrictsForState(selectedState) : [];

  const clearFieldDraft = () => {
    setFieldName('');
    setSelectedState('');
    setSelectedDistrict('');
    setVillage('');
    setLandArea('');
    setSoilType('');
    setWaterAvail('');
    setGpsCoords(null);
  };

  const handleDetectGps = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Needed',
          'Could not auto-detect location. Please select manually from the dropdown.',
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;
      setGpsCoords({ latitude, longitude });

      const nominatim = await reverseGeocodeNominatim(latitude, longitude);
      const expoGeo = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
      const g0 = expoGeo[0];

      const resolvedState = nominatim.state || g0?.region || '';
      const resolvedDistrict = nominatim.district || g0?.subregion || g0?.city || '';
      const resolvedVillage = nominatim.village || g0?.district || g0?.name || '';

      const matchedState =
        INDIAN_STATES.find((s) => s.toLowerCase() === resolvedState.toLowerCase()) ||
        INDIAN_STATES.find((s) =>
          resolvedState.toLowerCase().includes(s.replace(/\s*\(.*\)/, '').toLowerCase()),
        );
      if (matchedState) {
        setSelectedState(matchedState);
        const dists = getDistrictsForState(matchedState);
        const matchedDist = dists.find((d) =>
          resolvedDistrict.toLowerCase().includes(d.split(' ')[0].toLowerCase()),
        );
        setSelectedDistrict(matchedDist || dists[0] || '');
      }
      if (resolvedVillage) setVillage(resolvedVillage);
      Alert.alert(
        'Location Detected',
        resolvedState || resolvedDistrict
          ? 'Location detected successfully!'
          : 'Coordinates found, but address details could not be resolved.',
      );
    } catch {
      Alert.alert(
        'Location Error',
        'Could not auto-detect location. Please select manually from the dropdown.',
      );
    } finally {
      setLocating(false);
    }
  };

  const handleContinueFromBasic = () => {
    if (!farmerName.trim()) {
      Alert.alert('Validation', 'Name is required');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      Alert.alert('Validation', 'Valid 10-digit phone number required');
      return;
    }
    setStep(1);
  };

  const handleSaveCurrentField = async () => {
    if (!selectedState) {
      Alert.alert('Validation', 'Please select State');
      return;
    }
    if (!selectedDistrict) {
      Alert.alert('Validation', 'Please select District');
      return;
    }
    if (!village.trim()) {
      Alert.alert('Validation', 'Village is required');
      return;
    }
    if (!soilType) {
      Alert.alert('Validation', 'Please select Soil Type');
      return;
    }
    const areaNum = Number(landArea);
    if (!Number.isFinite(areaNum) || areaNum <= 0) {
      Alert.alert('Validation', 'Area is required');
      return;
    }
    if (!waterAvail) {
      Alert.alert('Validation', 'Please select Water Level');
      return;
    }

    const finalName = fieldName.trim() || `Field ${farms.length + pendingFields.length + 1}`;
    const draft: DraftField = {
      name: finalName,
      state: selectedState,
      district: selectedDistrict,
      village: village.trim(),
      landArea: areaNum,
      soilType,
      waterAvailability: waterAvail,
      latitude: gpsCoords?.latitude ?? null,
      longitude: gpsCoords?.longitude ?? null,
    };

    const nextList = [...pendingFields, draft];
    setPendingFields(nextList);

    if (!addFieldMode && currentFieldIndex < totalFieldsTarget) {
      setCurrentFieldIndex((i) => i + 1);
      clearFieldDraft();
    } else if (addFieldMode) {
      await finishRegistration(nextList);
    } else {
      setStep(3);
    }
  };

  const finishRegistration = async (fieldsToSave: DraftField[]) => {
    setSaving(true);
    try {
      let firstCreatedId: string | null = null;
      for (const f of fieldsToSave) {
        let lat = f.latitude;
        let lon = f.longitude;
        if (lat == null || lon == null) {
          const geo = await geocodeLocationAddress(f.village, f.district, f.state);
          if (geo) {
            lat = geo.latitude;
            lon = geo.longitude;
          }
        }
        const createdId = await createFarm({
          name: f.name,
          state: f.state,
          district: f.district,
          village: f.village,
          soilType: f.soilType,
          landArea: f.landArea,
          waterAvailability: f.waterAvailability,
          preferredCrops: [],
          plantedCrops: [],
          latitude: lat,
          longitude: lon,
        });
        if (!firstCreatedId) firstCreatedId = createdId;
      }

      if (!addFieldMode) {
        const cleanPhone = phone.replace(/\D/g, '');
        const first = fieldsToSave[0];
        await saveUserProfile({
          name: farmerName.trim(),
          phone: cleanPhone,
          email: user?.email ?? userProfile?.email ?? '',
          location: first ? `${first.district}, ${first.state}` : 'India',
          setupCompleted: true,
          selectedFarmId: firstCreatedId,
        });
      } else if (firstCreatedId) {
        await selectFarm(firstCreatedId);
        if (navigation.canGoBack()) {
          navigation.goBack();
        }
      }
    } catch (e: any) {
      Alert.alert('Save Failed', e?.message || 'Could not save farm details.');
    } finally {
      setSaving(false);
    }
  };

  const renderPickerData = (): Array<{
    key: string;
    title: string;
    subtitle?: string;
    onPress: () => void;
  }> => {
    if (pickerType === 'state') {
      return INDIAN_STATES.map((s) => ({
        key: s,
        title: s,
        onPress: () => {
          setSelectedState(s);
          setSelectedDistrict('');
          setPickerType(null);
        },
      }));
    }
    if (pickerType === 'district') {
      return districtsForState.map((d) => ({
        key: d,
        title: d,
        onPress: () => {
          setSelectedDistrict(d);
          setPickerType(null);
        },
      }));
    }
    if (pickerType === 'soil') {
      return SOIL_TYPES.map((s) => ({
        key: s.name,
        title: `${s.icon} ${s.name}`,
        subtitle: s.description,
        onPress: () => {
          setSoilType(s.name);
          setPickerType(null);
        },
      }));
    }
    if (pickerType === 'water') {
      return WATER_AVAILABILITY_OPTIONS.map((w) => ({
        key: w,
        title: w,
        onPress: () => {
          setWaterAvail(w);
          setPickerType(null);
        },
      }));
    }
    return [];
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <View style={styles.card}>
            <Text style={styles.heading}>Farmer Profile</Text>
            <Text style={styles.sub}>Tell us about yourself to get started.</Text>

            <Text style={styles.label}>Farmer Name</Text>
            <TextInput
              value={farmerName}
              onChangeText={setFarmerName}
              placeholder="Enter your full name"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile number"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <TouchableOpacity style={styles.saveBtn} onPress={handleContinueFromBasic}>
              <Text style={styles.saveBtnText}>Continue to Field Count</Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 1 && (
          <View style={styles.card}>
            <Text style={styles.heading}>How many different fields do you manage?</Text>
            <Text style={styles.sub}>
              We will ask for details (soil, location, area) for each field separately to provide
              precise recommendations.
            </Text>

            <View style={styles.countGrid}>
              {[1, 2, 3, 4, 5].map((cnt) => {
                const active = totalFieldsTarget === cnt;
                return (
                  <TouchableOpacity
                    key={cnt}
                    style={[styles.countChip, active && styles.countChipActive]}
                    onPress={() => setTotalFieldsTarget(cnt)}
                  >
                    <Text style={[styles.countChipText, active && { color: Colors.white }]}>
                      {cnt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => {
                setCurrentFieldIndex(1);
                setPendingFields([]);
                setStep(2);
              }}
            >
              <Text style={styles.saveBtnText}>Start Adding Fields</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.backLink} onPress={() => setStep(0)}>
              <Text style={styles.backLinkText}>Back to Previous Step</Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 2 && (
          <View style={styles.card}>
            <View style={styles.bannerPill}>
              <Text style={styles.bannerPillText}>
                {addFieldMode
                  ? 'Add each of your fields, even if they are in different locations.'
                  : `Configuring Field ${currentFieldIndex} of ${totalFieldsTarget}`}
              </Text>
            </View>

            <View style={styles.cardHeaderRow}>
              <Text style={styles.label}>Field Name</Text>
              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={handleDetectGps}
                disabled={locating}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <MaterialCommunityIcons name="crosshairs-gps" size={16} color={Colors.primary} />
                )}
                <Text style={styles.gpsText}>
                  {locating ? 'Locating...' : 'Detect Location'}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={fieldName}
              onChangeText={setFieldName}
              placeholder="e.g. North Field / Home Farm"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.label}>State</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setPickerType('state')}>
              <Text style={[styles.pickerText, !selectedState && { color: Colors.textHint }]}>
                {selectedState || 'Select State'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>

            <Text style={styles.label}>District</Text>
            <TouchableOpacity
              style={styles.pickerBtn}
              onPress={() => {
                if (!selectedState) {
                  Alert.alert('Validation', 'Please select State first');
                  return;
                }
                setPickerType('district');
              }}
            >
              <Text style={[styles.pickerText, !selectedDistrict && { color: Colors.textHint }]}>
                {selectedDistrict || 'Select District'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>

            <Text style={styles.label}>Village Name</Text>
            <TextInput
              value={village}
              onChangeText={setVillage}
              placeholder="Enter village for this field"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.label}>Soil Type</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setPickerType('soil')}>
              <Text style={[styles.pickerText, !soilType && { color: Colors.textHint }]}>
                {soilType || 'Select Soil Type'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>

            <Text style={styles.label}>Land Area (Acres)</Text>
            <TextInput
              value={landArea}
              onChangeText={setLandArea}
              keyboardType="decimal-pad"
              placeholder="e.g. 5.5"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />

            <Text style={styles.label}>Water Availability</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setPickerType('water')}>
              <Text style={[styles.pickerText, !waterAvail && { color: Colors.textHint }]}>
                {waterAvail || 'Select Water Level'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={handleSaveCurrentField}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>
                  {addFieldMode ? 'Save Field' : `Save Field ${currentFieldIndex}`}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {step === 3 && (
          <View style={styles.card}>
            <Text style={styles.heading}>Review Your Fields</Text>
            {pendingFields.map((f, idx) => (
              <View key={idx} style={styles.reviewBox}>
                <Text style={styles.reviewTitle}>{f.name}</Text>
                <Text style={styles.reviewSub}>
                  {f.village}, {f.district}, {f.state}
                </Text>
                <Text style={styles.reviewSub}>
                  {f.soilType} • {f.landArea} Acres • {f.waterAvailability}
                </Text>
              </View>
            ))}

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={() => finishRegistration(pendingFields)}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>Complete Registration</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => {
                clearFieldDraft();
                setCurrentFieldIndex(pendingFields.length + 1);
                setStep(2);
              }}
            >
              <Text style={styles.outlineBtnText}>Add More Fields</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={pickerType !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerType(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {pickerType === 'state'
                ? 'Select State'
                : pickerType === 'district'
                ? 'Select District'
                : pickerType === 'soil'
                ? 'Select Soil Type'
                : 'Select Water Level'}
            </Text>
            <FlatList
              data={renderPickerData()}
              keyExtractor={(item) => item.key}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.pickerOption} onPress={item.onPress}>
                  <Text style={styles.pickerOptionText}>{item.title}</Text>
                  {item.subtitle ? (
                    <Text style={styles.pickerOptionSub}>{item.subtitle}</Text>
                  ) : null}
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.modalClose} onPress={() => setPickerType(null)}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  heading: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary },
  sub: { fontSize: 13, color: Colors.textSecondary, marginTop: 4, marginBottom: 16 },
  bannerPill: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  bannerPillText: { fontSize: 12.5, fontWeight: '600', color: Colors.primaryDark },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, marginBottom: 6 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 4,
  },
  gpsText: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceVariant,
    marginBottom: 14,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: Colors.surfaceVariant,
    marginBottom: 14,
  },
  pickerText: { fontSize: 15, color: Colors.textPrimary },
  countGrid: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  countChip: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  countChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  countChipText: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  reviewBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  reviewTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  reviewSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: Colors.white, fontSize: 15.5, fontWeight: '700' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  outlineBtnText: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
  backLink: { paddingVertical: 14, alignItems: 'center' },
  backLinkText: { color: Colors.textSecondary, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '72%',
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 10, color: Colors.textPrimary },
  pickerOption: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  pickerOptionText: { fontSize: 15, color: Colors.textPrimary, fontWeight: '600' },
  pickerOptionSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  modalClose: { paddingVertical: 12, alignItems: 'center', marginTop: 6 },
  modalCloseText: { color: Colors.textSecondary, fontWeight: '600', fontSize: 15 },
});
