import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS, SHADOWS } from '../../theme';
import PressableScale from '../../components/PressableScale';

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Email dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Gagal terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.heroBand} />
      <View style={[styles.card, SHADOWS.modal]}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>OUTDOOR GEAR RENTAL</Text>
        </View>
        <Text style={styles.brand}>KOE.CAMPGEAR</Text>
        <Text style={styles.subtitle}>
          Masuk untuk menyewa tenda, paket pendakian, dan perlengkapan camping siap berangkat.
        </Text>

        {errorMsg !== '' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="nama@email.com"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="••••••••"
          placeholderTextColor="#9CA3AF"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <PressableScale style={styles.button} onPress={handleLogin} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Masuk ke Aplikasi</Text>
          )}
        </PressableScale>

        <View style={styles.demoBox}>
          <Text style={styles.demoTitle}>Akun Cepat (Demo):</Text>
          <View style={styles.demoRow}>
            <TouchableOpacity
              style={styles.demoChip}
              onPress={() => { setEmail('user@koe.com'); setPassword('user123'); setErrorMsg(''); }}
            >
              <Text style={styles.demoChipText}>Penyewa (user@koe.com)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.demoChip}
              onPress={() => { setEmail('admin@koe.com'); setPassword('admin123'); setErrorMsg(''); }}
            >
              <Text style={styles.demoChipText}>Admin (admin@koe.com)</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity onPress={() => navigation.navigate('Register')}>
          <Text style={styles.link}>
            Belum punya akun? <Text style={styles.linkBold}>Daftar di sini</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1, justifyContent: 'center', alignItems: 'center',
    padding: 24, backgroundColor: COLORS.bg,
  },
  heroBand: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 220,
    backgroundColor: COLORS.primary,
  },
  card: {
    width: '100%', maxWidth: 440, backgroundColor: COLORS.surface,
    borderRadius: 20, padding: 28, borderWidth: 1, borderColor: COLORS.border,
  },
  badge: {
    alignSelf: 'flex-start', backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, marginBottom: 12,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: COLORS.primary, letterSpacing: 1 },
  brand: { fontSize: 28, fontWeight: '900', color: COLORS.primary, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, marginBottom: 22, lineHeight: 19 },
  errorBox: {
    backgroundColor: COLORS.dangerSoft, borderRadius: 10, padding: 11, marginBottom: 14,
    borderWidth: 1, borderColor: '#FCA5A5',
  },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.surfaceMuted, padding: 13, borderRadius: 10, marginBottom: 14,
    borderWidth: 1, borderColor: COLORS.borderStrong, fontSize: 14, color: COLORS.text,
  },
  button: {
    backgroundColor: COLORS.primary, paddingVertical: 15, borderRadius: 12,
    alignItems: 'center', marginTop: 4,
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  demoBox: {
    marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  demoTitle: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginBottom: 8 },
  demoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoChip: {
    backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  demoChipText: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  link: { color: COLORS.textSecondary, textAlign: 'center', marginTop: 20, fontSize: 13 },
  linkBold: { color: COLORS.primaryMid, fontWeight: '800' },
});
