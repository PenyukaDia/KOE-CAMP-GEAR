import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS, SHADOWS } from '../../theme';
import PressableScale from '../../components/PressableScale';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleRegister = async () => {
    setErrorMsg('');
    if (!name.trim() || !email.trim() || !password) {
      setErrorMsg('Nama, email, dan password wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password, phone.trim());
      Alert.alert('Berhasil', 'Akun berhasil dibuat! Silakan login.', [
        { text: 'OK', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Gagal mendaftar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.heroBand} />
      <View style={[styles.card, SHADOWS.modal]}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>AKUN PENYEWA BARU</Text>
        </View>
        <Text style={styles.title}>Buat Akun KOE.CAMPGEAR</Text>
        <Text style={styles.subtitle}>Mulai sewa perlengkapan campingmu dalam hitungan menit.</Text>

        {errorMsg !== '' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <Text style={styles.label}>Nama Lengkap</Text>
        <TextInput style={styles.input} placeholder="Nama lengkap" value={name} onChangeText={setName} />

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="nama@email.com"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Nomor HP / WhatsApp</Text>
        <TextInput
          style={styles.input}
          placeholder="0812xxxxxxxx"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Minimal 4 karakter"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <PressableScale style={styles.button} onPress={handleRegister} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Daftar Sekarang</Text>
          )}
        </PressableScale>

        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.link}>
            Sudah punya akun? <Text style={styles.linkBold}>Masuk</Text>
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
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, marginBottom: 10,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: COLORS.primary, letterSpacing: 1 },
  title: { fontSize: 23, fontWeight: '900', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, marginBottom: 20 },
  errorBox: {
    backgroundColor: COLORS.dangerSoft, borderRadius: 10, padding: 11, marginBottom: 14,
    borderWidth: 1, borderColor: '#FCA5A5',
  },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginBottom: 5 },
  input: {
    backgroundColor: COLORS.surfaceMuted, padding: 12, borderRadius: 10, marginBottom: 12,
    borderWidth: 1, borderColor: COLORS.borderStrong, fontSize: 14, color: COLORS.text,
  },
  button: {
    backgroundColor: COLORS.primary, paddingVertical: 15, borderRadius: 12,
    alignItems: 'center', marginTop: 6,
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  link: { color: COLORS.textSecondary, textAlign: 'center', marginTop: 18, fontSize: 13 },
  linkBold: { color: COLORS.primaryMid, fontWeight: '800' },
});
