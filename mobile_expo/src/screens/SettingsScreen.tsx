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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { LanguageSelectorModal } from '../components/LanguageSelectorModal';
import { getFirebaseAuth } from '../services/firebaseClient';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { user, userProfile, language, signOutUser, deleteAccount, t } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [langModalVisible, setLangModalVisible] = useState(false);

  const [pwdModalVisible, setPwdModalVisible] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  const items = [
    {
      title: 'Edit Profile',
      icon: 'account-outline' as const,
      subtitle: userProfile?.name || '',
      onPress: () => navigation.navigate('EditProfile'),
    },
    {
      title: 'Change Password',
      icon: 'lock-outline' as const,
      subtitle: '',
      onPress: () => {
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
        setPwdModalVisible(true);
      },
    },
    {
      title: 'Language',
      icon: 'translate' as const,
      subtitle: language.toUpperCase(),
      onPress: () => setLangModalVisible(true),
    },
    {
      title: 'Help & Support',
      icon: 'lifebuoy' as const,
      subtitle: '',
      onPress: () => navigation.navigate('HelpSupport'),
    },
    {
      title: 'Privacy Policy',
      icon: 'shield-check-outline' as const,
      subtitle: '',
      onPress: () => navigation.navigate('PrivacyPolicy'),
    },
  ];

  const q = searchQuery.trim().toLowerCase();
  const filtered = q ? items.filter((i) => i.title.toLowerCase().includes(q)) : items;

  const handleChangePassword = async () => {
    if (!currentPwd || newPwd.length < 6) {
      Alert.alert('Validation', 'Min 6 chars required for new password.');
      return;
    }
    if (newPwd !== confirmPwd) {
      Alert.alert('Validation', 'Passwords do not match.');
      return;
    }
    const authUser = getFirebaseAuth().currentUser;
    if (!authUser || !authUser.email) return;

    setChangingPwd(true);
    try {
      const cred = EmailAuthProvider.credential(authUser.email, currentPwd);
      await reauthenticateWithCredential(authUser, cred);
      await updatePassword(authUser, newPwd);
      setPwdModalVisible(false);
      Alert.alert('Success', 'Password updated successfully!');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update password.');
    } finally {
      setChangingPwd(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(t('Logout'), t('Are you sure you want to log out of your account?'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Yes, Logout'), style: 'destructive', onPress: () => signOutUser() },
    ]);
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      t('Delete Account'),
      t(
        'This action cannot be undone. All your farm data, history, and preferences will be permanently removed.',
      ),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete Permanently'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount();
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Re-login required to delete account.');
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color={Colors.textHint} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search Settings..."
          placeholderTextColor={Colors.textHint}
          style={styles.searchInput}
        />
      </View>

      <Text style={styles.sectionTitle}>
        {q ? 'Search Results' : 'Account Settings'}
      </Text>

      <View style={styles.groupCard}>
        {filtered.map((item) => (
          <TouchableOpacity key={item.title} style={styles.row} onPress={item.onPress}>
            <MaterialCommunityIcons name={item.icon} size={22} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t(item.title)}</Text>
              {item.subtitle ? <Text style={styles.rowSub}>{item.subtitle}</Text> : null}
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
        <Text style={styles.logoutText}>{t('Logout')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.deleteBtn} onPress={confirmDeleteAccount}>
        <Text style={styles.deleteText}>{t('Delete Account')}</Text>
      </TouchableOpacity>

      <LanguageSelectorModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
      />

      <Modal
        visible={pwdModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPwdModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Password</Text>
            <TextInput
              value={currentPwd}
              onChangeText={setCurrentPwd}
              secureTextEntry
              placeholder="Current Password"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <TextInput
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
              placeholder="New Password"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <TextInput
              value={confirmPwd}
              onChangeText={setConfirmPwd}
              secureTextEntry
              placeholder="Confirm Password"
              placeholderTextColor={Colors.textHint}
              style={styles.input}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setPwdModalVisible(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleChangePassword}
                disabled={changingPwd}
              >
                {changingPwd ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.saveText}>Update</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 32 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E5E7EB',
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 18,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 14.5, color: Colors.textPrimary },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  groupCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 20,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  rowTitle: { fontSize: 14.5, fontWeight: '600', color: Colors.textPrimary },
  rowSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  logoutBtn: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.error,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  logoutText: { color: Colors.error, fontSize: 15.5, fontWeight: '700' },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
  },
  deleteText: { color: '#DC2626', fontSize: 15.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceVariant,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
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
  },
  saveText: { fontWeight: '700', color: Colors.white },
});
