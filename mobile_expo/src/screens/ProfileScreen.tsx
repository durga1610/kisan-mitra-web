import React, { useLayoutEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { LanguageSelectorModal } from '../components/LanguageSelectorModal';
import { formatArea } from '../utils/farmArea';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { user, userProfile, selectedFarm, signOutUser, t } = useApp();
  const [langModalVisible, setLangModalVisible] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => navigation.navigate('Settings')}
          style={{ paddingHorizontal: 10 }}
        >
          <MaterialCommunityIcons name="cog-outline" size={24} color={Colors.white} />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const name = userProfile?.name || 'Farmer';
  const contactLine = userProfile?.phone?.trim() || user?.email || userProfile?.email || '';
  const state = selectedFarm?.state ?? 'India';
  const district = selectedFarm?.district ?? '';
  const village = selectedFarm?.village ?? '';
  const locationBadge = village
    ? `${village}, ${district}, ${state}`
    : district
    ? `${district}, ${state}`
    : state;

  const landArea = selectedFarm ? formatArea(selectedFarm.landArea) : '0';
  const preferredCount = String(selectedFarm?.preferredCrops.length ?? 0);
  const soilShort = selectedFarm?.soilType.split(' ')[0] || 'Alluvial';

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          {userProfile?.profileImageUrl ? (
            <Image source={{ uri: userProfile.profileImageUrl }} style={styles.avatarImg} />
          ) : (
            <MaterialCommunityIcons name="account" size={48} color={Colors.white} />
          )}
        </View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.contact}>{contactLine}</Text>
        <View style={styles.locPill}>
          <Text style={styles.locPillText}>{locationBadge}</Text>
        </View>
      </View>

      {/* Stats Row matching ProfileScreen in Flutter */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <MaterialCommunityIcons name="terrain" size={22} color={Colors.primary} />
          <Text style={styles.statVal}>{landArea}</Text>
          <Text style={styles.statLabel}>{t('Acres')}</Text>
        </View>
        <View style={styles.statCard}>
          <MaterialCommunityIcons name="grass" size={22} color={Colors.primary} />
          <Text style={styles.statVal}>{preferredCount}</Text>
          <Text style={styles.statLabel}>{t('Crops')}</Text>
        </View>
        <View style={styles.statCard}>
          <MaterialCommunityIcons name="layers-outline" size={22} color={Colors.primary} />
          <Text style={styles.statVal} numberOfLines={1}>
            {soilShort}
          </Text>
          <Text style={styles.statLabel}>{t('Soil')}</Text>
        </View>
      </View>

      {/* Menu Items matching ProfileScreen */}
      <TouchableOpacity
        style={styles.menuCard}
        onPress={() => navigation.navigate('EditProfile')}
      >
        <MaterialCommunityIcons name="account-outline" size={22} color={Colors.primary} />
        <Text style={styles.menuText}>{t('Personal Info')}</Text>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.menuCard}
        onPress={() => navigation.navigate('ManageFarms')}
      >
        <MaterialCommunityIcons name="tractor" size={22} color={Colors.primary} />
        <Text style={styles.menuText}>{t('Manage Fields')}</Text>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.menuCard} onPress={() => setLangModalVisible(true)}>
        <MaterialCommunityIcons name="translate" size={22} color={Colors.primary} />
        <Text style={styles.menuText}>{t('Language')}</Text>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.logoutCard} onPress={() => signOutUser()}>
        <MaterialCommunityIcons name="logout" size={22} color={Colors.error} />
        <Text style={styles.logoutText}>{t('Logout')}</Text>
      </TouchableOpacity>

      <LanguageSelectorModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  profileHeader: { alignItems: 'center', marginTop: 12, marginBottom: 24 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  avatarImg: { width: 96, height: 96 },
  name: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  contact: { fontSize: 14, color: Colors.textSecondary, marginTop: 4 },
  locPill: {
    backgroundColor: Colors.primaryContainer,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 8,
  },
  locPillText: { fontSize: 12, fontWeight: '500', color: Colors.primary },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  statVal: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary, marginTop: 6 },
  statLabel: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  menuText: { flex: 1, fontSize: 14.5, fontWeight: '600', color: Colors.textPrimary },
  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFEBEE',
    borderRadius: 14,
    padding: 16,
    marginTop: 8,
  },
  logoutText: { fontSize: 14.5, fontWeight: '700', color: Colors.error },
});
