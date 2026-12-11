import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { formatArea } from '../utils/farmArea';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { user, userProfile, farms, selectedFarm, selectFarm, signOutUser } = useApp();

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of Kisan Mitra?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOutUser() },
    ]);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <MaterialCommunityIcons name="account" size={38} color={Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{userProfile?.name || user?.displayName || 'Kisan Farmer'}</Text>
          <Text style={styles.meta}>{user?.email || userProfile?.email || ''}</Text>
          {!!userProfile?.phone && <Text style={styles.meta}>{userProfile.phone}</Text>}
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>My Farm Fields ({farms.length})</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('ProfileSetup', { addFieldMode: true })}
        >
          <Text style={styles.addBtnText}>+ Add Field</Text>
        </TouchableOpacity>
      </View>

      {farms.map((farm) => {
        const isCurrent = selectedFarm?.id === farm.id;
        return (
          <TouchableOpacity
            key={farm.id}
            style={[styles.farmCard, isCurrent && styles.farmCardActive]}
            onPress={() => selectFarm(farm.id)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.farmName}>{farm.name}</Text>
              <Text style={styles.farmDetails}>
                {farm.village ? `${farm.village}, ` : ''}
                {farm.district}, {farm.state}
              </Text>
              <Text style={styles.farmMeta}>
                {formatArea(farm.landArea)} Ac • {farm.soilType} • {farm.waterAvailability}
              </Text>
            </View>
            {isCurrent && (
              <MaterialCommunityIcons name="check-circle" size={22} color={Colors.primary} />
            )}
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut}>
        <MaterialCommunityIcons name="logout" size={20} color={Colors.error} />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  meta: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16.5, fontWeight: '800', color: Colors.textPrimary },
  addBtn: { backgroundColor: Colors.primaryContainer, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  addBtnText: { color: Colors.primaryDark, fontWeight: '700', fontSize: 13 },
  farmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  farmCardActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryContainer },
  farmName: { fontSize: 15.5, fontWeight: '700', color: Colors.textPrimary },
  farmDetails: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  farmMeta: { fontSize: 12, color: Colors.primaryDark, fontWeight: '600', marginTop: 4 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#FFEBEE',
  },
  logoutText: { color: Colors.error, fontWeight: '700', fontSize: 15 },
});
