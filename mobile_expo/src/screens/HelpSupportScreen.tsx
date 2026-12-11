import React from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';

export const HelpSupportScreen: React.FC = () => {
  const { t } = useApp();

  const openUrl = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Info', t('Could not perform action.'));
      }
    } catch {
      Alert.alert('Info', t('Could not perform action.'));
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <MaterialCommunityIcons name="face-agent" size={64} color={Colors.primary} />
        <Text style={styles.heroTitle}>How can we help you?</Text>
        <Text style={styles.heroSub}>
          Our support team is available 24/7 to assist you with any issues related to farming or the
          app.
        </Text>
      </View>

      <Text style={styles.sectionHeading}>Contact Options</Text>

      <TouchableOpacity style={styles.tile} onPress={() => openUrl('tel:+9118001234567')}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="phone" size={22} color={Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.tileTitle}>Call Us</Text>
          <Text style={styles.tileSub}>+91 1800-123-4567</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.tile}
        onPress={() => openUrl('mailto:support@kisanmitra.com')}
      >
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="email" size={22} color={Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.tileTitle}>Email Support</Text>
          <Text style={styles.tileSub}>support@kisanmitra.com</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.tile}
        onPress={() => openUrl('https://wa.me/9118001234567')}
      >
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="chat" size={22} color={Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.tileTitle}>WhatsApp Chat</Text>
          <Text style={styles.tileSub}>Instant messaging support</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textHint} />
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 20, paddingBottom: 32 },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 24,
  },
  heroTitle: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, marginTop: 14 },
  heroSub: {
    fontSize: 13.5,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  sectionHeading: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 14 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  tileSub: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
});
