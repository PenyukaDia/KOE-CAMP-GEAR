import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../api/client';
import ProductImage from '../../components/ProductImage';
import OrderStopwatch from '../../components/OrderStopwatch';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, PAGE_MAX_WIDTH } from '../../theme';

const STATUS_LIST = [
  'Menunggu Pembayaran',
  'Menunggu Pembayaran Tunai',
  'Menunggu Konfirmasi',
  'Sedang Disewa',
  'Selesai',
  'Dibatalkan',
  'Kedaluwarsa',
];

const STATUS_BADGES = {
  'Menunggu Pembayaran': { bg: '#FEF3C7', text: '#B45309' },
  'Menunggu Pembayaran Tunai': { bg: '#FEF3C7', text: '#B45309' },
  'Menunggu Konfirmasi': { bg: '#FFEDD5', text: '#C2410C' },
  'Sedang Disewa': { bg: '#DBEAFE', text: '#1D4ED8' },
  Selesai: { bg: '#DCFCE7', text: '#15803D' },
  Dibatalkan: { bg: '#FEE2E2', text: '#B91C1C' },
  Kedaluwarsa: { bg: '#E5E7EB', text: '#4B5563' },
};

const PAY_BADGES = {
  Lunas: { bg: '#DCFCE7', text: '#15803D' },
  'Menunggu Verifikasi': { bg: '#DBEAFE', text: '#1D4ED8' },
  'Belum Lunas': { bg: '#FEE2E2', text: '#B91C1C' },
};

export default function ManageOrdersScreen() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [proofModalUrl, setProofModalUrl] = useState('');

  const fetchOrders = useCallback(async () => {
    try {
      const res = await api.get('/bookings');
      setOrders(res.data);
    } catch {
      Alert.alert('Error', 'Gagal mengambil daftar pesanan.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders])
  );

  const updateStatus = async (orderId, newStatus) => {
    try {
      await api.put(`/bookings/${orderId}/status`, { status: newStatus });
      Alert.alert('Sukses', `Status pesanan #${orderId} diubah ke "${newStatus}".`);
      fetchOrders();
    } catch (error) {
      Alert.alert('Gagal', error.response?.data?.message || 'Gagal mengubah status.');
    }
  };

  const verifyPayment = async (orderId) => {
    try {
      const res = await api.put(`/bookings/${orderId}/verify-payment`);
      Alert.alert('Pembayaran Diverifikasi', res.data?.message || `Pesanan #${orderId} ditandai Lunas.`);
      fetchOrders();
    } catch (error) {
      Alert.alert('Gagal', error.response?.data?.message || 'Gagal memverifikasi pembayaran.');
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />;
  }

  return (
    <View style={styles.container}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={orders}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchOrders(); }} />
        }
        ListEmptyComponent={<Text style={styles.empty}>Belum ada pesanan masuk.</Text>}
        renderItem={({ item }) => {
          const badge = STATUS_BADGES[item.status] || STATUS_BADGES['Menunggu Konfirmasi'];
          const payBadge = PAY_BADGES[item.status_pembayaran] || PAY_BADGES['Belum Lunas'];
          const method = item.metode_pembayaran || 'QRIS';
          const proofUrl = item.bukti_bayar || item.payment_proof_url;
          const isPaid = item.status_pembayaran === 'Lunas';

          return (
            <View style={[styles.card, SHADOWS.card]}>
              <View style={styles.row}>
                <Text style={styles.orderId}>Pesanan #{item.id} · {item.user_name}</Text>
                <View style={styles.badgesWrap}>
                  <View style={[styles.statusPill, { backgroundColor: method === 'Cash' ? '#E0F2FE' : '#F3E8FF' }]}>
                    <Text style={[styles.statusBadge, { color: method === 'Cash' ? '#0369A1' : '#6D28D9' }]}>
                      {method === 'Cash' ? '💵 Cash' : '📱 QRIS'}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: payBadge.bg }]}>
                    <Text style={[styles.statusBadge, { color: payBadge.text }]}>
                      {item.status_pembayaran || 'Belum Lunas'}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusBadge, { color: badge.text }]}>{item.status}</Text>
                  </View>
                </View>
              </View>

              <Text style={styles.sub}>
                📞 {item.user_phone || '-'} · 📅 {item.start_date?.split('T')[0]} ({item.pickup_time || '08:00'}) s/d {item.end_date?.split('T')[0]}
              </Text>

              {item.status === 'Menunggu Pembayaran' && (
                <OrderStopwatch
                  targetIso={item.payment_deadline_iso}
                  fallbackStr={item.payment_deadline}
                  label="Batas Bayar DP"
                  mode="dp"
                  onExpire={fetchOrders}
                />
              )}
              {item.status === 'Sedang Disewa' && (
                <OrderStopwatch
                  targetIso={item.end_at_iso}
                  label="Waktu Sewa Berjalan"
                  mode="rental"
                />
              )}

              <View style={styles.itemsBox}>
                {item.items?.map((bi) => (
                  <Text key={bi.id} style={styles.itemText}>• {bi.product_name} ({bi.quantity}x)</Text>
                ))}
              </View>

              <Text style={styles.total}>
                Total: Rp {Number(item.total_price).toLocaleString('id-ID')} · DP: Rp {Number(item.dp_amount || 0).toLocaleString('id-ID')}
                {item.cash_paid ? ` · Tunai: Rp ${Number(item.cash_paid).toLocaleString('id-ID')}` : ''}
              </Text>

              {/* Payment proof + one-click verify */}
              <View style={styles.payActionRow}>
                {proofUrl ? (
                  <TouchableOpacity style={styles.proofRow} onPress={() => setProofModalUrl(proofUrl)}>
                    <ProductImage uri={proofUrl} style={styles.proofImg} aspectRatio={1} />
                    <Text style={styles.proofLabel}>🔍 Lihat Bukti QRIS</Text>
                  </TouchableOpacity>
                ) : null}

                {!isPaid && (
                  <PressableScale style={styles.verifyBtn} onPress={() => verifyPayment(item.id)}>
                    <Text style={styles.verifyBtnText}>✓ Tandai Lunas / Verifikasi Pembayaran</Text>
                  </PressableScale>
                )}
              </View>

              <Text style={styles.changeLabel}>Ubah Status Pesanan:</Text>
              <View style={styles.statusRow}>
                {STATUS_LIST.map((st) => {
                  const active = item.status === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[styles.stBtn, active && styles.stBtnActive]}
                      onPress={() => updateStatus(item.id, st)}
                      disabled={active}
                    >
                      <Text style={[styles.stBtnText, active && { color: '#fff' }]}>{st}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        }}
      />

      {/* Modal Preview Bukti Transfer QRIS */}
      <Modal visible={Boolean(proofModalUrl)} transparent animationType="fade" onRequestClose={() => setProofModalUrl('')}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setProofModalUrl('')}>
          <TouchableOpacity activeOpacity={1} style={[styles.modalCard, SHADOWS.modal]}>
            <Text style={styles.modalTitle}>Bukti Pembayaran QRIS</Text>
            <ProductImage uri={proofModalUrl} style={styles.modalProofImg} resizeMode="contain" />
            <PressableScale style={styles.closeBtn} onPress={() => setProofModalUrl('')}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>Tutup</Text>
            </PressableScale>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  listContent: { maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32 },
  empty: { textAlign: 'center', marginTop: 48, color: COLORS.textMuted },
  card: {
    backgroundColor: COLORS.surface, padding: 18, borderRadius: 16,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  orderId: { fontWeight: '900', fontSize: 16, color: COLORS.text },
  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  statusBadge: { fontSize: 11, fontWeight: '800' },
  sub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6, fontWeight: '600' },
  itemsBox: {
    marginVertical: 10, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border,
  },
  itemText: { fontSize: 13, color: COLORS.text, fontWeight: '600', marginBottom: 2 },
  total: { fontSize: 15, fontWeight: '900', color: COLORS.primaryMid, marginBottom: 10, fontVariant: ['tabular-nums'] },
  payActionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  proofRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primarySoft, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: COLORS.primaryBorder },
  proofImg: { width: 42, height: 42, borderRadius: 8, marginRight: 8 },
  proofLabel: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  verifyBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  verifyBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  changeLabel: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary, marginBottom: 8 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stBtn: {
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border,
  },
  stBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  stBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { backgroundColor: COLORS.surface, padding: 20, borderRadius: 16, width: '100%', maxWidth: 420 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.primary, marginBottom: 12 },
  modalProofImg: { width: '100%', height: 340, borderRadius: 12, marginBottom: 14, backgroundColor: '#fff' },
  closeBtn: { backgroundColor: COLORS.primary, padding: 12, borderRadius: 10, alignItems: 'center' },
});
