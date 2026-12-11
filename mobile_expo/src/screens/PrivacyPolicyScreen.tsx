import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';

const POLICY_SECTIONS = [
  {
    title: '1. INTRODUCTION',
    content:
      'Kisan Mitra values your privacy and is committed to protecting your personal information, farm records, and agricultural data. This policy explains how we handle your data.',
  },
  {
    title: '2. INFORMATION WE COLLECT',
    content:
      'We collect the following data to provide better services:\n• Name, Email, and Phone number\n• Farm location and Crop information\n• Soil and weather preferences\n• Device information and Usage analytics',
  },
  {
    title: '3. HOW WE USE YOUR DATA',
    content:
      'Your data helps us offer:\n• Personalized farming recommendations\n• Weather alerts & Market price notifications\n• Crop management insights\n• App improvements & Customer support',
  },
  {
    title: '4. DATA SECURITY',
    content:
      'We employ industry-standard measures including:\n• Encrypted storage\n• Secure cloud systems\n• Access protection\n• Authentication security',
  },
  {
    title: '5. DATA SHARING POLICY',
    content:
      'We never sell personal data. We only share data with trusted third-party services when strictly necessary to provide features, or as required for legal compliance.',
  },
  {
    title: '6. LOCATION SERVICES',
    content:
      'Location data is utilized exclusively for:\n• Weather forecasts\n• Nearby mandi prices\n• Local farming recommendations',
  },
  {
    title: '7. USER RIGHTS',
    content:
      'You retain full control over your data. You can:\n• View your data\n• Edit your profile\n• Delete your account\n• Request data removal',
  },
  {
    title: '8. COOKIES & ANALYTICS',
    content:
      'We use basic analytics for:\n• Performance monitoring\n• User experience improvements\n• Application usage analytics',
  },
  {
    title: "9. CHILDREN'S PRIVACY",
    content:
      'Kisan Mitra is intended for adult farmers. Our app is not intended for children under 13.',
  },
  {
    title: '10. POLICY UPDATES',
    content:
      'We may update this policy periodically. Users will be notified within the app for any important changes.',
  },
];

export const PrivacyPolicyScreen: React.FC = () => {
  const [query, setQuery] = useState('');

  const filtered = query.trim()
    ? POLICY_SECTIONS.filter(
        (s) =>
          s.title.toLowerCase().includes(query.toLowerCase()) ||
          s.content.toLowerCase().includes(query.toLowerCase()),
      )
    : POLICY_SECTIONS;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color={Colors.textHint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search Privacy Policy..."
          placeholderTextColor={Colors.textHint}
          style={styles.searchInput}
        />
      </View>

      {filtered.map((s) => (
        <View key={s.title} style={styles.card}>
          <Text style={styles.title}>{s.title}</Text>
          <Text style={styles.body}>{s.content}</Text>
        </View>
      ))}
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
    backgroundColor: Colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: Colors.textPrimary },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  title: { fontSize: 14.5, fontWeight: '700', color: Colors.primaryDark, marginBottom: 6 },
  body: { fontSize: 13.5, color: Colors.textSecondary, lineHeight: 20 },
});
