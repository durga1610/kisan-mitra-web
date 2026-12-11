import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

export const EditProfileScreen: React.FC = () => {
  const navigation = useNavigation();
  const { user, userProfile, saveUserProfile, t } = useApp();

  const [name, setName] = useState(userProfile?.name ?? '');
  const [email, setEmail] = useState(userProfile?.email ?? user?.email ?? '');
  const [phone, setPhone] = useState(userProfile?.phone ?? '');
  const [location, setLocation] = useState(userProfile?.location ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Validation', 'Name is required');
      return;
    }
    if (email.trim() && !email.includes('@')) {
      Alert.alert('Validation', 'Valid email address required');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      Alert.alert('Validation', 'Valid 10-digit phone number required');
      return;
    }
    if (!location.trim()) {
      Alert.alert('Validation', 'Location is required');
      return;
    }

    setSaving(true);
    try {
      await saveUserProfile({
        name: name.trim(),
        email: email.trim(),
        phone: cleanPhone,
        location: location.trim(),
      });
      Alert.alert('Success', t('Profile updated successfully!'));
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Error', `Error: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.avatarWrap}>
        <View style={styles.avatar}>
          <MaterialCommunityIcons name="account" size={56} color={Colors.textHint} />
        </View>
      </View>

      <Text style={styles.sectionTitle}>Personal Information</Text>

      <Text style={styles.label}>Full Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Enter your name"
        placeholderTextColor={Colors.textHint}
        style={styles.input}
      />

      <Text style={styles.label}>Email Address</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="Enter your email"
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

      <Text style={styles.label}>Location</Text>
      <TextInput
        value={location}
        onChangeText={setLocation}
        placeholder="City, State"
        placeholderTextColor={Colors.textHint}
        style={styles.input}
      />

      <TouchableOpacity
        style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.saveText}>Save Changes</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 20, paddingBottom: 32 },
  avatarWrap: { alignItems: 'center', marginVertical: 14 },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6 },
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
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 14,
  },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
});
