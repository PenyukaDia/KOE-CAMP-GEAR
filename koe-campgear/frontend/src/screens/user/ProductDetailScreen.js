import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator, useWindowDimensions
} from 'react-native';
import { useCart } from '../../context/CartContext';
import api from '../../api/client';
import ProductImage from '../../components/ProductImage';
import CalendarDatePicker from '../../components/CalendarDatePicker';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS } from '../../theme';

const formatDate = (d) => d.toISOString().split('T')[0];

export default function ProductDetailScreen({ route, navigation }) {
  const { product } = route.params;
  const { addToCart } = useCart();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const hasVariants = (product.variants || []).length > 0;
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [checkDate, setCheckDate] = useState(formatDate(new Date()));
  const [slotInfo, setSlotInfo] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const canCheckSchedule = !hasVariants || Boolean(selectedVariant);

  useEffect(() => {
    if (!canCheckSchedule || !/^\d{4}-\d{2}-\d{2}$/.test(checkDate)) {
      setSlotInfo([]);
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    api
      .get('/schedule', {
        params: {
          date: checkDate,
          product_id: product.id,
          variant_id: selectedVariant?.id || undefined,
        },
      })
      .then((res) => {
        if (!cancelled) setSlotInfo(res.data?.slot_status || []);
      })
      .catch(() => {
        if (!cancelled) setSlotInfo([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canCheckSchedule, checkDate, product.id, selectedVariant]);

  const activeStock = hasVariants
    ? (selectedVariant ? (selectedVariant.available_stock ?? selectedVariant.stock) : 0)
    : (product.available_stock ?? product.stock);

  const activePrice = Number(selectedVariant?.price_override ?? product.price_per_day);

  const handleAdd = () => {
    if (hasVariants && !selectedVariant) {
      return Alert.alert('Pilih Varian', 'Pilih ukuran/varian terlebih dahulu.');
    }
    if (activeStock <= 0) {
      return Alert.alert('Stok Habis', 'Maaf, varian/barang ini sedang tidak tersedia.');
    }
    addToCart(product, 1, selectedVariant);
    const label = selectedVariant ? `${product.name} (${selectedVariant.label})` : product.name;
    Alert.alert('Ditambahkan', `${label} masuk ke keranjang.`, [
      { text: 'Lanjut Belanja' },
      { text: 'Lihat Keranjang', onPress: () => navigation.navigate('UserTabs', { screen: 'Keranjang' }) },
    ]);
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
      <View style={[styles.card, SHADOWS.card, isWide && styles.cardWide]}>
        <View style={isWide ? styles.leftCol : undefined}>
          <ProductImage
            uri={product.image_url}
            style={isWide ? styles.imageWide : styles.image}
            aspectRatio={isWide ? undefined : 4 / 3}
          />
        </View>

        <View style={[styles.content, isWide && { flex: 1 }]}>
          <View style={styles.catBadge}>
            <Text style={styles.category}>{product.category_name || 'Alat Camping'}</Text>
          </View>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.price}>Rp {activePrice.toLocaleString('id-ID')} <Text style={styles.perDay}>/ hari</Text></Text>

          {hasVariants ? (
            <View style={styles.box}>
              <Text style={styles.sectionTitle}>Pilih Varian / Ukuran</Text>
              <View style={styles.varRow}>
                {product.variants.map((v) => {
                  const active = selectedVariant?.id === v.id;
                  const avail = v.available_stock ?? v.stock;
                  return (
                    <TouchableOpacity
                      key={v.id}
                      style={[styles.varChip, active && styles.varChipActive]}
                      onPress={() => setSelectedVariant(v)}
                    >
                      <Text style={[styles.varText, active && { color: '#fff' }]}>
                        {v.label} · {avail} unit
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {!selectedVariant && (
                <Text style={styles.helperNote}>Tanggal dan jam ketersediaan muncul setelah ukuran dipilih.</Text>
              )}
            </View>
          ) : (
            <View style={styles.stockPill}>
              <View style={[styles.dot, { backgroundColor: activeStock > 0 ? COLORS.primaryMid : COLORS.danger }]} />
              <Text style={[styles.stock, { color: activeStock > 0 ? COLORS.primaryMid : COLORS.danger }]}>
                Stok Tersedia Hari Ini: {activeStock} unit
              </Text>
            </View>
          )}

          {canCheckSchedule && (
            <View style={styles.scheduleBox}>
              <Text style={styles.sectionTitle}>Cek Ketersediaan Tanggal & Jam Ambil</Text>
              <CalendarDatePicker value={checkDate} onChange={setCheckDate} placeholder="Pilih Tanggal" />
              {loadingSlots ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <View style={styles.slotGrid}>
                  {slotInfo.slice(0, 8).map((s) => (
                    <View
                      key={s.time}
                      style={[styles.slotPill, s.available ? styles.slotAvail : styles.slotFull]}
                    >
                      <Text style={[styles.slotTime, !s.available && { color: COLORS.danger }]}>{s.time}</Text>
                      <Text style={styles.slotDesc}>{s.available ? `${s.available_qty} unit` : 'Penuh'}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          <Text style={styles.sectionTitle}>Deskripsi Perlengkapan</Text>
          <Text style={styles.desc}>{product.description || 'Tidak ada deskripsi tambahan.'}</Text>

          <PressableScale
            style={[styles.button, (!canCheckSchedule || activeStock <= 0) && styles.buttonDisabled]}
            onPress={handleAdd}
            disabled={!canCheckSchedule || activeStock <= 0}
          >
            <Text style={styles.buttonText}>
              {!canCheckSchedule
                ? 'Pilih Varian Terlebih Dahulu'
                : activeStock > 0
                  ? '+ Tambah ke Keranjang'
                  : 'Stok Habis'}
            </Text>
          </PressableScale>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.bg },
  pageContent: { padding: 16, paddingBottom: 36, alignItems: 'center' },
  card: {
    width: '100%', maxWidth: 960, backgroundColor: COLORS.surface,
    borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border,
  },
  cardWide: { flexDirection: 'row', alignItems: 'stretch' },
  leftCol: { width: 400, backgroundColor: COLORS.surfaceMuted },
  image: { width: '100%', height: 280, backgroundColor: '#E8EFE9' },
  imageWide: { width: '100%', height: '100%', minHeight: 420, backgroundColor: '#E8EFE9' },
  content: { padding: 24 },
  catBadge: {
    alignSelf: 'flex-start', backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99,
  },
  category: { fontSize: 11, color: COLORS.primary, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  name: { fontSize: 24, fontWeight: '900', color: COLORS.text, marginTop: 10 },
  price: { fontSize: 22, fontWeight: '900', color: COLORS.primaryMid, marginTop: 8, fontVariant: ['tabular-nums'] },
  perDay: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  stockPill: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stock: { fontSize: 13, fontWeight: '700' },
  box: { marginTop: 16 },
  varRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  varChip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.borderStrong,
  },
  varChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  varText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  helperNote: { fontSize: 12, color: COLORS.amber, marginTop: 8, fontWeight: '600' },
  scheduleBox: {
    marginTop: 18, backgroundColor: COLORS.surfaceMuted, padding: 14,
    borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotPill: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8, minWidth: 74, alignItems: 'center' },
  slotAvail: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder },
  slotFull: { backgroundColor: COLORS.dangerSoft, borderWidth: 1, borderColor: '#FCA5A5' },
  slotTime: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  slotDesc: { fontSize: 10, color: COLORS.textSecondary, marginTop: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '800', marginTop: 16, marginBottom: 6, color: COLORS.text },
  desc: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 22 },
  button: {
    backgroundColor: COLORS.primary, paddingVertical: 15, borderRadius: 12,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { backgroundColor: '#9CA3AF' },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
