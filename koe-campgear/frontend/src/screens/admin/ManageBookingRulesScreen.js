import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, TextInput, ScrollView, Switch, StyleSheet, ActivityIndicator, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { DEFAULT_QRIS_IMAGE, resolveImageUrl, validateImageFile } from '../../api/client';
import ProductImage from '../../components/ProductImage';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, NARROW_MAX_WIDTH } from '../../theme';

export default function ManageBookingRulesScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQris, setUploadingQris] = useState(false);
  const [toast, setToast] = useState(null);

  const [slotInterval, setSlotInterval] = useState('1');
  const [minLead, setMinLead] = useState('2');
  const [maxDays, setMaxDays] = useState('90');
  const [dpPercent, setDpPercent] = useState('50');
  const [dpDeadline, setDpDeadline] = useState('60');
  const [noDpApproval, setNoDpApproval] = useState(false);
  const [qrisUrl, setQrisUrl] = useState('');

  const qrisInputRef = useRef(null);

  const loadRules = async () => {
    try {
      const res = await api.get('/booking-rules');
      const r = res.data;
      setSlotInterval(String(r.slot_interval_hours ?? 1));
      setMinLead(String(r.min_lead_hours ?? 2));
      setMaxDays(String(r.max_advance_days ?? 90));
      setDpPercent(String(r.dp_percent ?? 50));
      setDpDeadline(String(r.dp_deadline_minutes ?? 60));
      setNoDpApproval(Boolean(r.require_approval_without_dp));
      setQrisUrl(r.qris_image_url || '');
    } catch {
      setToast({ type: 'error', message: 'Gagal memuat aturan booking.' });
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { loadRules(); }, []));

  const handleQrisUpload = async (event) => {
    const file = event?.target?.files?.[0];
    if (qrisInputRef.current) qrisInputRef.current.value = '';
    if (!file) return;

    const err = validateImageFile(file);
    if (err) {
      setToast({ type: 'error', message: err });
      return;
    }

    setUploadingQris(true);
    setToast(null);
    try {
      const fd = new FormData();
      fd.append('qris', file, file.name);
      const res = await api.post('/booking-rules/qris', fd);
      setQrisUrl(res.data?.qris_image_url || '');
      setToast({ type: 'success', message: res.data?.message || 'Gambar QRIS diperbarui.' });
    } catch (error) {
      setToast({ type: 'error', message: error.response?.data?.message || 'Gagal upload QRIS.' });
    } finally {
      setUploadingQris(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await api.put('/booking-rules', {
        slot_interval_hours: Number(slotInterval || 1),
        min_lead_hours: Number(minLead || 0),
        max_advance_days: Number(maxDays || 90),
        dp_percent: Number(dpPercent || 50),
        dp_deadline_minutes: Number(dpDeadline || 60),
        require_approval_without_dp: noDpApproval,
      });
      setToast({ type: 'success', message: res.data?.message || 'Aturan booking disimpan.' });
    } catch (error) {
      setToast({ type: 'error', message: error.response?.data?.message || 'Gagal menyimpan aturan.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#2e7d32" style={{ marginTop: 40 }} />;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toast && (
        <View style={[styles.toast, toast.type === 'error' ? styles.toastError : styles.toastSuccess]}>
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}

      <View style={[styles.card, SHADOWS.card]}>
        <Text style={styles.sectionTitle}>Waktu Booking</Text>

        <Text style={styles.label}>Interval Jam Ambil (jam)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={slotInterval} onChangeText={setSlotInterval} />

        <Text style={styles.label}>Booking Paling Cepat (jam sebelumnya)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={minLead} onChangeText={setMinLead} />

        <Text style={styles.label}>Booking Paling Jauh (hari ke depan)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={maxDays} onChangeText={setMaxDays} />
      </View>

      <View style={[styles.card, SHADOWS.card]}>
        <Text style={styles.sectionTitle}>Pembayaran DP & Batas Waktu</Text>

        <Text style={styles.label}>Persentase DP (%)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={dpPercent} onChangeText={setDpPercent} />

        <Text style={styles.label}>Batas Waktu Bayar DP (menit)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={dpDeadline} onChangeText={setDpDeadline} />
        <Text style={styles.hint}>
          Unit ditahan selama durasi ini. Lewat dari batas waktu tanpa DP, booking otomatis kedaluwarsa dan unit bisa dibooking lagi.
        </Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.label}>Setujui Dulu Booking Tanpa DP</Text>
            <Text style={styles.hint}>Jika aktif, pesanan langsung masuk konfirmasi admin tanpa batas waktu DP.</Text>
          </View>
          <Switch value={noDpApproval} onValueChange={setNoDpApproval} trackColor={{ true: '#81C784' }} thumbColor={noDpApproval ? COLORS.primary : '#f4f3f4'} />
        </View>
      </View>

      <View style={[styles.card, SHADOWS.card]}>
        <Text style={styles.sectionTitle}>Kode QRIS Toko</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <ProductImage
            uri={qrisUrl ? resolveImageUrl(qrisUrl) : DEFAULT_QRIS_IMAGE}
            style={{ width: 110, height: 124, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border }}
            resizeMode="contain"
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.hint}>
              Gambar QRIS ini tampil otomatis saat pelanggan memilih metode pembayaran QRIS di Keranjang.
            </Text>
            {Platform.OS === 'web' && (
              <>
                <input
                  ref={qrisInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleQrisUpload}
                  style={{ display: 'none' }}
                />
                <PressableScale
                  style={[styles.saveBtn, { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10 }]}
                  onPress={() => qrisInputRef.current?.click()}
                  disabled={uploadingQris}
                >
                  <Text style={styles.saveBtnText}>{uploadingQris ? 'Mengunggah...' : 'Ganti Foto QRIS'}</Text>
                </PressableScale>
              </>
            )}
          </View>
        </View>
      </View>

      <PressableScale style={styles.saveBtn} onPress={handleSave} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Simpan Aturan Booking</Text>}
      </PressableScale>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32 },
  toast: { padding: 12, borderRadius: 10, marginBottom: 12 },
  toastSuccess: { backgroundColor: COLORS.primary },
  toastError: { backgroundColor: COLORS.danger },
  toastText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: COLORS.surface, padding: 18, borderRadius: 16,
    marginBottom: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: COLORS.primary, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 5 },
  input: { borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 10, padding: 11, marginBottom: 12, backgroundColor: COLORS.surfaceMuted },
  hint: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 12, lineHeight: 17 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  saveBtn: { backgroundColor: COLORS.primary, padding: 15, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
