import React, { useState } from 'react';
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
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import {
  getDistrictsForState,
  INDIAN_STATES,
  SOIL_TYPES,
  WATER_AVAILABILITY_OPTIONS,
} from '../data/indianFarmData';
import { geocodeLocationAddress, reverseGeocodeNominatim } from '../services/weatherService';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'ProfileSetup'>;
type RouteT = RouteProp<RootStackParamList, 'ProfileSetup'>;

export const ProfileSetupScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RouteT>();
  const addFieldMode = route.params?.addFieldMode ?? false;

  const { user, userProfile, createFarm, saveUserProfile } = useApp();

  const [farmerName, setFarmerName] = useState(userProfile?.name || user?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [fieldName, setFieldName] = useState('My Field');
  const [selectedState, setSelectedState] = useState('Tamil Nadu');
  const [selectedDistrict, setSelectedDistrict] = useState('Tiruvallur');
  const [village, setVillage] = useState('');
  const [landArea, setLandArea] = useState('5');
  const [soilType, setSoilType] = useState<string>(SOIL_TYPES[2].name);
  const [waterAvail, setWaterAvail] = useState<string>(WATER_AVAILABILITY_OPTIONS[1]);
  const [detectedCoords, setDetectedCoords] = useState<{ lat: number; lon: number } | null>(null);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickerType, setPickerType] = useState<'state' | 'district' | null>(null);

  const handleDetectGps = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission to detect your district.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setDetectedCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      const addr = await reverseGeocodeNominatim(pos.coords.latitude, pos.coords.longitude);
      if (addr.state) {
        const matchedState = INDIAN_STATES.find(
          (s) => s.toLowerCase() === addr.state.toLowerCase() || addr.state.toLowerCase().includes(s.toLowerCase()),
        );
        if (matchedState) {
          setSelectedState(matchedState);
          const dists = getDistrictsForState(matchedState);
          const matchedDist = dists.find(
            (d) =>
              d.toLowerCase() === addr.district.toLowerCase() ||
              addr.district.toLowerCase().includes(d.toLowerCase()),
          );
          setSelectedDistrict(matchedDist ?? dists[0]);
        }
      }
      if (addr.village) setVillage(addr.village);
      Alert.alert('Location Detected', `GPS coordinates captured (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`);
    } catch (e: any) {
      Alert.alert('Location Error', e?.message || 'Unable to detect GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    const areaNum = Number(landArea.trim());
    if (!fieldName.trim() || !Number.isFinite(areaNum) || areaNum <= 0) {
      Alert.alert('Invalid Field', 'Please enter a valid Field Name and Land Area (> 0 Acres).');
      return;
    }

    setSaving(true);
    try {
      let lat = detectedCoords?.lat ?? null;
      let lon = detectedCoords?.lon ?? null;
      if (lat == null || lon == null) {
        const geo = await geocodeLocationAddress(village.trim(), selectedDistrict, selectedState);
        if (geo) {
          lat = geo.latitude;
          lon = geo.longitude;
        }
      }

      if (!addFieldMode) {
        await saveUserProfile({
          name: farmerName.trim() || 'Kisan Farmer',
          phone: phone.trim(),
          location: `${selectedDistrict}, ${selectedState}`,
          setupCompleted: true,
        });
      }

      const farmId = await createFarm({
        name: fieldName.trim(),
        state: selectedState,
        district: selectedDistrict,
        village: village.trim(),
        soilType,
        landArea: areaNum,
        waterAvailability: waterAvail,
        preferredCrops: [],
        plantedCrops: [],
        latitude: lat,
        longitude: lon,
      });

      await saveUserProfile({ selectedFarmId: farmId, setupCompleted: true });

      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (e: any) {
      Alert.alert('Save Error', e?.message || 'Could not save farm field.');
    } finally {
      setSaving(false);
    }
  };

  const pickerItems = pickerType === 'state' ? [...INDIAN_STATES] : getDistrictsForState(selectedState);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{addFieldMode ? 'Add Farm Field' : 'Complete Your Farm Profile'}</Text>

      {!addFieldMode && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Farmer Details</Text>
          <TextInput
            value={farmerName}
            onChangeText={setFarmerName}
            placeholder="Full Name"
            placeholderTextColor={Colors.textHint}
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="Phone Number (+91 ...)"
            placeholderTextColor={Colors.textHint}
            style={styles.input}
          />
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Field & Location</Text>
          <TouchableOpacity style={styles.gpsBtn} onPress={handleDetectGps} disabled={locating}>
            {locating ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <MaterialCommunityIcons name="crosshairs-gps" size={16} color={Colors.primary} />
                <Text style={styles.gpsText}>Detect GPS</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <TextInput
          value={fieldName}
          onChangeText={setFieldName}
          placeholder="Field Name (e.g. North Plot)"
          placeholderTextColor={Colors.textHint}
          style={styles.input}
        />

        <TouchableOpacity style={styles.selectBox} onPress={() => setPickerType('state')}>
          <Text style={styles.selectLabel}>State</Text>
          <Text style={styles.selectValue}>{selectedState}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.selectBox} onPress={() => setPickerType('district')}>
          <Text style={styles.selectLabel}>District</Text>
          <Text style={styles.selectValue}>{selectedDistrict}</Text>
        </TouchableOpacity>

        <TextInput
          value={village}
          onChangeText={setVillage}
          placeholder="Village / Town (Optional)"
          placeholderTextColor={Colors.textHint}
          style={styles.input}
        />

        <TextInput
          value={landArea}
          onChangeText={setLandArea}
          keyboardType="decimal-pad"
          placeholder="Total Field Area (Acres)"
          placeholderTextColor={Colors.textHint}
          style={styles.input}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Soil Type</Text>
        <View style={styles.chipsWrap}>
          {SOIL_TYPES.map((s) => {
            const active = soilType === s.name;
            return (
              <TouchableOpacity
                key={s.name}
                style={[styles.choiceChip, active && styles.choiceActive]}
                onPress={() => setSoilType(s.name)}
              >
                <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                  {s.icon} {s.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Water Availability</Text>
        {WATER_AVAILABILITY_OPTIONS.map((opt) => {
          const active = waterAvail === opt;
          return (
            <TouchableOpacity
              key={opt}
              style={[styles.waterOpt, active && styles.choiceActive]}
              onPress={() => setWaterAvail(opt)}
            >
              <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{opt}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
        {saving ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.saveText}>{addFieldMode ? 'Save Farm Field' : 'Save & Continue'}</Text>
        )}
      </TouchableOpacity>

      <Modal visible={pickerType !== null} transparent animationType="slide" onRequestClose={() => setPickerType(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.cardTitle}>
              {pickerType === 'state' ? 'Select State' : `Select District (${selectedState})`}
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickerItems.map((item) => (
                <TouchableOpacity
                  key={item}
                  style={styles.pickerRow}
                  onPress={() => {
                    if (pickerType === 'state') {
                      setSelectedState(item);
                      setSelectedDistrict(getDistrictsForState(item)[0]);
                    } else {
                      setSelectedDistrict(item);
                    }
                    setPickerType(null);
                  }}
                >
                  <Text style={styles.pickerText}>{item}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.closeModalBtn} onPress={() => setPickerType(null)}>
              <Text style={styles.closeModalText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  title: { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  card: { backgroundColor: Colors.white, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: Colors.divider },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: Colors.textPrimary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gpsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primaryContainer, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  gpsText: { color: Colors.primaryDark, fontWeight: '700', fontSize: 12 },
  input: { borderWidth: 1, borderColor: Colors.divider, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5, color: Colors.textPrimary },
  selectBox: { borderWidth: 1, borderColor: Colors.divider, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  selectLabel: { fontSize: 11, color: Colors.textSecondary },
  selectValue: { fontSize: 14.5, fontWeight: '600', color: Colors.textPrimary, marginTop: 2 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: Colors.surfaceVariant },
  choiceActive: { backgroundColor: Colors.primary },
  choiceText: { fontSize: 12.5, fontWeight: '600', color: Colors.textPrimary },
  choiceTextActive: { color: Colors.white },
  waterOpt: { padding: 12, borderRadius: 12, backgroundColor: Colors.surfaceVariant },
  saveBtn: { backgroundColor: Colors.primary, paddingVertical: 15, borderRadius: 16, alignItems: 'center' },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: Colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10 },
  pickerRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.divider },
  pickerText: { fontSize: 15, color: Colors.textPrimary },
  closeModalBtn: { alignItems: 'center', paddingVertical: 10 },
  closeModalText: { color: Colors.textSecondary, fontWeight: '600' },
});
