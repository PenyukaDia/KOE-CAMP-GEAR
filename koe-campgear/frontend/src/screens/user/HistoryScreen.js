import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, Alert, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { validateImageFile } from '../../api/client';
import ProductImage from '../../components/ProductImage';
import OrderStopwatch from '../../components/OrderStopwatch';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, NARROW_MAX_WIDTH } from '../../theme';

const STATUS_BADGES = {
  'Menunggu Pembayaran': { bg: '#FEF3C7', text: '#B45309' },
  'Menunggu Pembayaran Tunai': { bg: '#FEF3C7', text: '#B45309' },
  'Menunggu Konfirmasi': { bg: '#FFEDD5', text: '#C2410C' },
  'Sedang Disewa': { bg: '#DBEAFE', text: '#1D4ED8' },
  Selesai: { bg: '#DCFCE7', text: '#15803D' },
  Dibatalkan: { bg: '#FEE2E2', text: '#B91C1C' },
  Kedaluwarsa: { bg: '#E5E7EB', text: '#4B5563' },
};

const PAY_STATUS_BADGES = {
  Lunas: { bg: '#DCFCE7', text: '#15803D' },
  'Menunggu Verifikasi': { bg: '#DBEAFE', text: '#1D4ED8' },
  'Belum Lunas': { bg: '#FEE2E2', text: '#B91C1C' },
};

export default function HistoryScreen() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);

  const fileInputRef = useRef(null);
  const activeBookingIdRef = useRef(null);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await api.get('/bookings/my');
      setBookings(res.data);
    } catch (e) {
      console.log('Error fetch history:', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory])
  );

  const submitDp = async (bookingId, file = null) => {
    setUploadingId(bookingId);
    try {
      const formData = new FormData();
      if (file) formData.append('proof', file, file.name);
      const res = await api.post(`/bookings/${bookingId}/pay-dp`, formData);
      Alert.alert('DP Berhasil Dikirim', res.data?.message || 'Menunggu verifikasi Admin.');
      fetchHistory();
    } catch (error) {
      Alert.alert('Gagal', error.response?.data?.message || 'Gagal mengirim bukti DP.');
      fetchHistory();
    } finally {
      setUploadingId(null);
    }
  };

  const handlePayDpClick = (bookingId) => {
    if (Platform.OS === 'web') {
      activeBookingIdRef.current = bookingId;
      fileInputRef.current?.click();
    } else {
      submitDp(bookingId, null);
    }
  };

  const handleFileChange = (event) => {
    const file = event?.target?.files?.[0];
    const bookingId = activeBookingIdRef.current;
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file || !bookingId) return;

    const err = validateImageFile(file);
    if (err) {
      Alert.alert('File Tidak Valid', err);
      return;
    }
    submitDp(bookingId, file);
  };

  const handleCancel = (bookingId) => {
    Alert.alert('Batalkan Pesanan', `Yakin ingin membatalkan Pesanan #${bookingId}?`, [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Batalkan',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await api.post(`/bookings/${bookingId}/cancel`);
            Alert.alert('Dibatalkan', res.data?.message || 'Pesanan dibatalkan.');
            fetchHistory();
          } catch (error) {
            Alert.alert('Gagal', error.response?.data?.message || 'Tidak bisa membatalkan.');
          }
        },
      },
    ]);
  };

  if (loading) {
    return <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />;
  }

  return (
    <View style={styles.container}>
      {Platform.OS === 'web' && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      )}

      <FlatList
        contentContainerStyle={styles.listContent}
        data={bookings}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); fetchHistory(); }}
          />
        }
        ListEmptyComponent={<Text style={styles.empty}>Belum ada riwayat sewa.</Text>}
        renderItem={({ item }) => {
          const isWaitDp = item.status === 'Menunggu Pembayaran';
          const isCashPending = item.status === 'Menunggu Pembayaran Tunai';
          const isRenting = item.status === 'Sedang Disewa';
          const canCancel = isWaitDp || isCashPending || item.status === 'Menunggu Konfirmasi';
          const badge = STATUS_BADGES[item.status] || STATUS_BADGES['Menunggu Konfirmasi'];
          const payBadge = PAY_STATUS_BADGES[item.status_pembayaran] || PAY_STATUS_BADGES['Belum Lunas'];

          return (
            <View style={[styles.card, SHADOWS.card]}>
              <View style={styles.row}>
                <Text style={styles.orderId}>Pesanan #{item.id}</Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <View style={[styles.statusPill, { backgroundColor: item.metode_pembayaran === 'Cash' ? '#E0F2FE' : '#F3E8FF' }]}>
                    <Text style={[styles.statusText, { color: item.metode_pembayaran === 'Cash' ? '#0369A1' : '#6D28D9' }]}>
                      {item.metode_pembayaran || 'QRIS'}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: payBadge.bg }]}>
                    <Text style={[styles.statusText, { color: payBadge.text }]}>
                      {item.status_pembayaran || 'Belum Lunas'}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusText, { color: badge.text }]}>{item.status}</Text>
                  </View>
                </View>
              </View>

              <Text style={styles.dates}>
                📅 {item.start_date?.split('T')[0]} ({item.pickup_time || '08:00'}) s/d {item.end_date?.split('T')[0]}
              </Text>

              {isWaitDp && (
                <View style={styles.dpBox}>
                  <Text style={styles.dpText}>
                    DP Wajib: Rp {Number(item.dp_amount || 0).toLocaleString('id-ID')}
                  </Text>
                  <OrderStopwatch
                    targetIso={item.payment_deadline_iso}
                    fallbackStr={item.payment_deadline}
                    label="Batas Bayar DP"
                    mode="dp"
                    onExpire={fetchHistory}
                  />
                </View>
              )}

              {isCashPending && (
                <View style={styles.dpBox}>
                  <Text style={styles.dpText}>
                    Bayar Tunai di Kasir: Rp {Number(item.total_price || 0).toLocaleString('id-ID')}
                  </Text>
                </View>
              )}

              {isRenting && (
                <OrderStopwatch
                  targetIso={item.end_at_iso}
                  label="Sisa Waktu Sewa"
                  mode="rental"
                />
              )}

              <View style={styles.itemsBox}>
                {item.items?.map((bi) => (
                  <Text key={bi.id} style={styles.itemText}>
                    • {bi.product_name} ({bi.quantity}x)
                  </Text>
                ))}
              </View>

              {item.payment_proof_url ? (
                <View style={styles.proofRow}>
                  <ProductImage uri={item.payment_proof_url} style={styles.proofThumb} />
                  <Text style={styles.proofText}>✓ Bukti DP sudah diunggah</Text>
                </View>
              ) : null}

              <View style={styles.footRow}>
                <Text style={styles.total}>
                  Total: Rp {Number(item.total_price).toLocaleString('id-ID')}
                </Text>
                <View style={styles.actionRow}>
                  {isWaitDp && (
                    <PressableScale
                      style={styles.payBtn}
                      onPress={() => handlePayDpClick(item.id)}
                      disabled={uploadingId === item.id}
                    >
                      <Text style={styles.btnText}>
                        {uploadingId === item.id ? 'Mengirim...' : 'Upload Bukti DP'}
                      </Text>
                    </PressableScale>
                  )}
                  {canCancel && (
                    <PressableScale style={styles.cancelBtn} onPress={() => handleCancel(item.id)}>
                      <Text style={styles.btnText}>Batalkan</Text>
                    </PressableScale>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  listContent: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32 },
  empty: { textAlign: 'center', marginTop: 48, color: COLORS.textMuted, fontSize: 14 },
  card: {
    backgroundColor: COLORS.surface, padding: 18, borderRadius: 16,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontWeight: '900', fontSize: 16, color: COLORS.text },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  statusText: { fontWeight: '800', fontSize: 11 },
  dates: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, fontWeight: '600' },
  dpBox: {
    backgroundColor: COLORS.amberSoft, padding: 12, borderRadius: 10,
    marginTop: 10, borderWidth: 1, borderColor: COLORS.amberBorder,
  },
  dpText: { fontSize: 13, fontWeight: '800', color: COLORS.amber },
  itemsBox: {
    marginVertical: 12, paddingVertical: 10,
    borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border,
  },
  itemText: { fontSize: 13, color: COLORS.text, marginBottom: 3, fontWeight: '600' },
  proofRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 10,
    backgroundColor: COLORS.primarySoft, padding: 8, borderRadius: 10,
  },
  proofThumb: { width: 44, height: 44, borderRadius: 8, marginRight: 10 },
  proofText: { fontSize: 12, color: COLORS.primary, fontWeight: '800' },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  total: { fontSize: 17, fontWeight: '900', color: COLORS.primaryMid, fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', gap: 8 },
  payBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  cancelBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
