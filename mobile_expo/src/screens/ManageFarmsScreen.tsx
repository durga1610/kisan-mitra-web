import React from 'react';
import {
  Alert,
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
import { formatArea } from '../utils/farmArea';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const ManageFarmsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { farms, selectedFarm, selectFarm, deleteFarm, t } = useApp();

  const handleDelete = (farmId: string, name: string) => {
    Alert.alert('Delete Field?', `Are you sure you want to delete "${name}"?`, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => deleteFarm(farmId),
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        {farms.length === 0 ? (
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="terrain" size={56} color={Colors.textHint} />
            <Text style={styles.emptyText}>No fields added yet.</Text>
          </View>
        ) : (
          farms.map((farm) => {
            const isSelected = farm.id === selectedFarm?.id;
            return (
              <TouchableOpacity
                key={farm.id}
                style={[styles.card, isSelected && styles.cardActive]}
                onPress={() => selectFarm(farm.id)}
              >
                <View style={styles.row}>
                  <View style={styles.iconCircle}>
                    <MaterialCommunityIcons name="terrain" size={24} color={Colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.farmName}>{farm.name || 'Unnamed Field'}</Text>
                    <Text style={styles.farmLoc}>
                      {[farm.village, farm.district, farm.state].filter(Boolean).join(', ')}
                    </Text>
                    <Text style={styles.farmMeta}>
                      {formatArea(farm.landArea)} Acres • {farm.soilType}
                    </Text>
                  </View>
                  <View style={styles.actions}>
                    <TouchableOpacity
                      onPress={() => navigation.navigate('EditFarm', { farmId: farm.id })}
                      style={styles.actionBtn}
                    >
                      <MaterialCommunityIcons name="pencil" size={18} color={Colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDelete(farm.id, farm.name)}
                      style={styles.actionBtn}
                    >
                      <MaterialCommunityIcons name="delete-outline" size={18} color={Colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('EditFarm', {})}
      >
        <MaterialCommunityIcons name="plus" size={20} color={Colors.white} />
        <Text style={styles.fabText}>Add Field</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 90 },
  emptyBox: { alignItems: 'center', marginTop: 48, gap: 12 },
  emptyText: { fontSize: 15, color: Colors.textSecondary },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cardActive: { borderColor: Colors.primary, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  farmName: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  farmLoc: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  farmMeta: { fontSize: 12, color: Colors.primaryDark, fontWeight: '600', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 4 },
  actionBtn: { padding: 8 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 28,
    elevation: 4,
  },
  fabText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
});
