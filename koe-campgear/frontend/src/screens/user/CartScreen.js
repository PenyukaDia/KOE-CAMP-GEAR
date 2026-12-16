import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet,
  Alert, ActivityIndicator, ScrollView, Modal, Platform
} from 'react-native';
import { useCart } from '../../context/CartContext';
import api, { DEFAULT_QRIS_IMAGE, resolveImageUrl, validateImageFile } from '../../api/client';
import ProductImage from '../../components/ProductImage';
import CalendarDatePicker from '../../components/CalendarDatePicker';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, NARROW_MAX_WIDTH } from '../../theme';

function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function todayIso() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function CartScreen({ navigation }) {
  const { cart, updateQuantity, removeFromCart, clearCart } = useCart();

  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => addDaysIso(todayIso(), 1));
  const [pickupTime, setPickupTime] = useState('08:00');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState('QRIS'); // 'Cash' | 'QRIS'
  const [cashInput, setCashInput] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [qrisModalOpen, setQrisModalOpen] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [editingQtyKey, setEditingQtyKey] = useState(null);
  const [durationModalOpen, setDurationModalOpen] = useState(false);
  const proofInputRef = useRef(null);

  const [rules, setRules] = useState({
    dp_percent: 50,
    dp_deadline_minutes: 60,
    require_approval_without_dp: false,
    qris_image_url: '',
    time_slots: ['07:00', '08:00', '09:00', '10:00', '12:00', '14:00', '16:00'],
  });

  useEffect(() => {
    api.get('/booking-rules').then((res) => {
      if (res.data) {
        setRules(res.data);
        if (res.data.time_slots?.length && !res.data.time_slots.includes(pickupTime)) {
          setPickupTime(res.data.time_slots[0]);
        }
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (proofPreview && proofPreview.startsWith('blob:')) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  const calculateDays = () => {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s) || isNaN(e) || e < s) return 0;
    return Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)));
  };

  const totalDays = calculateDays();
  const totalTools = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalPerDay = cart.reduce((sum, item) => sum + Number(item.price_per_day) * item.quantity, 0);
  const grandTotal = totalPerDay * totalDays;
  const dpAmount = Math.round(grandTotal * ((rules.dp_percent || 50) / 100));
  const qrisTargetAmount = rules.require_approval_without_dp ? grandTotal : dpAmount;

  const cashNumeric = Number(String(cashInput).replace(/[^0-9]/g, '') || 0);
  const cashChange = cashNumeric - grandTotal;

  const qrisImageSource = rules.qris_image_url
    ? resolveImageUrl(rules.qris_image_url)
    : DEFAULT_QRIS_IMAGE;

  const handleStartChange = (newStart) => {
    setStartDate(newStart);
    if (endDate < newStart) setEndDate(addDaysIso(newStart, 1));
  };

  const handleDurationPick = (days) => {
    setEndDate(addDaysIso(startDate, days));
    setDurationModalOpen(false);
  };

  const handleCopyNominal = () => {
    const val = String(qrisTargetAmount);
    if (Platform.OS === 'web' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2000);
  };

  const handleDownloadQris = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = qrisImageSource;
    a.download = 'qris-koe-campgear.png';
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleProofChange = (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setErrorMsg(err);
      Alert.alert('File Tidak Valid', err);
      if (proofInputRef.current) proofInputRef.current.value = '';
      return;
    }
    if (proofPreview && proofPreview.startsWith('blob:')) URL.revokeObjectURL(proofPreview);
    setErrorMsg('');
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  };

  const clearProof = () => {
    if (proofPreview && proofPreview.startsWith('blob:')) URL.revokeObjectURL(proofPreview);
    setProofFile(null);
    setProofPreview('');
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setErrorMsg('');
    if (totalDays <= 0) {
      return Alert.alert('Tanggal Tidak Valid', 'Pastikan tanggal kembali tidak sebelum tanggal mulai.');
    }

    setSubmitting(true);
    try {
      const itemsPayload = cart.map((item) => ({
        product_id: item.product_id || null,
        variant_id: item.variant_id || null,
        bundle_id: item.bundle_id || null,
        quantity: item.quantity,
      }));

      const formData = new FormData();
      formData.append('start_date', startDate);
      formData.append('end_date', endDate);
      formData.append('pickup_time', pickupTime);
      formData.append('notes', notes);
      formData.append('metode_pembayaran', paymentMethod);
      if (paymentMethod === 'Cash' && cashNumeric > 0) {
        formData.append('cash_paid', String(cashNumeric));
      }
      formData.append('items', JSON.stringify(itemsPayload));
      if (paymentMethod === 'QRIS' && proofFile) {
        formData.append('proof', proofFile, proofFile.name);
      }

      const res = await api.post('/bookings', formData);
      clearCart();
      clearProof();
      Alert.alert('Pesanan Berhasil!', res.data?.message || 'Pesanan dibuat.', [
        { text: 'Lihat Riwayat', onPress: () => navigation.navigate('Riwayat') },
      ]);
    } catch (error) {
      const msg = error.response?.data?.message || 'Terjadi kesalahan saat membuat pesanan.';
      setErrorMsg(msg);
      Alert.alert('Gagal Booking', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>🛒</Text>
        <Text style={styles.emptyTitle}>Keranjang masih kosong</Text>
        <Text style={styles.emptySub}>Pilih tenda, paket, atau perlengkapan camping di Katalog.</Text>
        <PressableScale style={styles.browseBtn} onPress={() => navigation.navigate('Katalog')}>
          <Text style={styles.browseBtnText}>Jelajahi Katalog</Text>
        </PressableScale>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={cart}
        keyExtractor={(item) => item.cartKey || String(item.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const key = item.cartKey || item.id;
          const unitPrice = Number(item.price_per_day);
          const subtotal = unitPrice * item.quantity;
          const isEditingQty = editingQtyKey === key;

          return (
            <View style={[styles.itemRow, SHADOWS.card]}>
              <ProductImage uri={item.image_url} style={styles.thumb} aspectRatio={1} />
              <View style={styles.itemBody}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemFormula}>
                  [ {item.quantity} Alat x Rp {unitPrice.toLocaleString('id-ID')} = Rp {subtotal.toLocaleString('id-ID')} ]
                </Text>

                {isEditingQty ? (
                  <View style={styles.qtyEditRow}>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQuantity(key, -1)}>
                      <Text style={styles.qtyBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{item.quantity}</Text>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQuantity(key, 1)}>
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.doneQtyBtn} onPress={() => setEditingQtyKey(null)}>
                      <Text style={styles.doneQtyText}>Selesai</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={styles.outlineBtn} onPress={() => setDetailItem(item)}>
                      <Text style={styles.outlineBtnText}>Lihat Detail</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.outlineBtn} onPress={() => setEditingQtyKey(key)}>
                      <Text style={styles.outlineBtnText}>Ubah Jml</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.outlineBtn, styles.delOutline]}
                      onPress={() => removeFromCart(key)}
                    >
                      <Text style={[styles.outlineBtnText, { color: COLORS.danger }]}>Hapus</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          <View>
            {/* Summary Table matching Image 1 */}
            <View style={[styles.summaryCard, SHADOWS.card]}>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Total Alat</Text>
                <Text style={styles.tableValue}>{totalTools}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Total Harga</Text>
                <Text style={styles.tableValue}>Rp {totalPerDay.toLocaleString('id-ID')}</Text>
              </View>
              <TouchableOpacity style={styles.tableRow} onPress={() => setDurationModalOpen(true)}>
                <Text style={styles.tableLabel}>Lama Penyewaan</Text>
                <Text style={[styles.tableValue, { color: COLORS.blue }]}>{totalDays} Hari ▾</Text>
              </TouchableOpacity>
              <View style={[styles.tableRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.tableLabel}>Total Harga Akhir</Text>
                <Text style={[styles.tableValue, { color: COLORS.primaryMid, fontWeight: '900', fontSize: 16 }]}>
                  Rp {grandTotal.toLocaleString('id-ID')}
                </Text>
              </View>
            </View>

            {/* Calendar Dates & Pickup Slot */}
            <View style={[styles.scheduleCard, SHADOWS.card]}>
              {errorMsg !== '' && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              )}

              <View style={styles.dateGrid}>
                <View style={{ flex: 1 }}>
                  <CalendarDatePicker label="Tanggal Mulai" value={startDate} onChange={handleStartChange} />
                </View>
                <View style={{ width: 12 }} />
                <View style={{ flex: 1 }}>
                  <CalendarDatePicker label="Tanggal Kembali" value={endDate} minDate={startDate} onChange={setEndDate} />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Jam Ambil</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {(rules.time_slots || ['08:00']).map((slot) => {
                  const active = pickupTime === slot;
                  return (
                    <TouchableOpacity
                      key={slot}
                      style={[styles.slotChip, active && styles.slotChipActive]}
                      onPress={() => setPickupTime(slot)}
                    >
                      <Text style={[styles.slotText, active && { color: '#fff' }]}>{slot}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.fieldLabel}>Catatan Tambahan (Opsional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: Ambil jam 08.00 pagi"
                placeholderTextColor="#9CA3AF"
                value={notes}
                onChangeText={setNotes}
              />
            </View>

            {/* Metode Pembayaran: Radio Cards Cash & QRIS */}
            <View style={[styles.scheduleCard, SHADOWS.card]}>
              <Text style={styles.sectionTitle}>Metode Pembayaran</Text>
              <View style={styles.payCardsRow}>
                <PressableScale
                  style={[styles.payCard, paymentMethod === 'Cash' && styles.payCardActive]}
                  onPress={() => setPaymentMethod('Cash')}
                >
                  <View style={styles.radioRow}>
                    <View style={[styles.radioOuter, paymentMethod === 'Cash' && styles.radioOuterActive]}>
                      {paymentMethod === 'Cash' && <View style={styles.radioInner} />}
                    </View>
                    <Text style={styles.payCardTitle}>💵 Cash / Tunai</Text>
                  </View>
                  <Text style={styles.payCardSub}>Bayar di tempat saat ambil alat / kasir</Text>
                </PressableScale>

                <PressableScale
                  style={[styles.payCard, paymentMethod === 'QRIS' && styles.payCardActive]}
                  onPress={() => setPaymentMethod('QRIS')}
                >
                  <View style={styles.radioRow}>
                    <View style={[styles.radioOuter, paymentMethod === 'QRIS' && styles.radioOuterActive]}>
                      {paymentMethod === 'QRIS' && <View style={styles.radioInner} />}
                    </View>
                    <Text style={styles.payCardTitle}>📱 QRIS All Payment</Text>
                  </View>
                  <Text style={styles.payCardSub}>GoPay · OVO · DANA · ShopeePay · m-Banking</Text>
                </PressableScale>
              </View>

              {paymentMethod === 'Cash' ? (
                <View style={styles.payDetailBox}>
                  <Text style={styles.cashInfo}>
                    Instruksi: Tunjukkan ID Pesanan di kasir KOE.CAMPGEAR dan bayar tunai sebesar{' '}
                    <Text style={{ fontWeight: '900' }}>Rp {grandTotal.toLocaleString('id-ID')}</Text> saat pengambilan alat.
                  </Text>
                  <Text style={styles.fieldLabel}>Uang Tunai yang Dibayarkan (Rp, opsional)</Text>
                  <TextInput
                    style={[styles.input, { marginBottom: 6 }]}
                    placeholder="Contoh: 300000"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                    value={cashInput}
                    onChangeText={setCashInput}
                  />
                  {cashNumeric > 0 && (
                    <Text style={[styles.changeText, { color: cashChange >= 0 ? COLORS.primaryMid : COLORS.danger }]}>
                      {cashChange >= 0
                        ? `Estimasi Kembalian: Rp ${cashChange.toLocaleString('id-ID')}`
                        : `Kurang bayar: Rp ${Math.abs(cashChange).toLocaleString('id-ID')}`}
                    </Text>
                  )}
                </View>
              ) : (
                <View style={styles.payDetailBox}>
                  <View style={styles.qrisTopRow}>
                    <TouchableOpacity onPress={() => setQrisModalOpen(true)} style={styles.qrisThumbWrap}>
                      <ProductImage uri={qrisImageSource} style={styles.qrisThumb} resizeMode="contain" />
                    </TouchableOpacity>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <Text style={styles.qrisHeading}>
                        {rules.require_approval_without_dp ? 'Nominal Pembayaran:' : `Nominal DP (${rules.dp_percent}%):`}
                      </Text>
                      <Text style={styles.qrisNominal}>Rp {qrisTargetAmount.toLocaleString('id-ID')}</Text>
                      <Text style={styles.qrisSub}>
                        Total sewa: Rp {grandTotal.toLocaleString('id-ID')} · Batas waktu: {rules.dp_deadline_minutes} menit
                      </Text>

                      <View style={styles.qrisActions}>
                        <TouchableOpacity style={styles.qrisBtn} onPress={handleCopyNominal}>
                          <Text style={styles.qrisBtnText}>{copiedMsg ? '✓ Tersalin!' : 'Salin Nominal'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.qrisBtn} onPress={() => setQrisModalOpen(true)}>
                          <Text style={styles.qrisBtnText}>Perbesar QRIS</Text>
                        </TouchableOpacity>
                        {Platform.OS === 'web' && (
                          <TouchableOpacity style={styles.qrisBtn} onPress={handleDownloadQris}>
                            <Text style={styles.qrisBtnText}>Download</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.proofUploadBox}>
                    <Text style={styles.fieldLabel}>Upload Bukti Pembayaran QRIS (JPG/PNG/WEBP, maks 10MB)</Text>
                    {Platform.OS === 'web' && (
                      <input
                        ref={proofInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handleProofChange}
                        style={{ display: 'none' }}
                      />
                    )}
                    {proofPreview ? (
                      <View style={styles.proofPreviewRow}>
                        <ProductImage uri={proofPreview} style={styles.proofPreviewImg} aspectRatio={1} />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.proofFileName} numberOfLines={1}>{proofFile?.name}</Text>
                          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                            <TouchableOpacity onPress={() => proofInputRef.current?.click()}>
                              <Text style={styles.linkBlue}>Ganti Bukti</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={clearProof}>
                              <Text style={styles.linkRed}>Hapus</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    ) : (
                      <PressableScale
                        style={styles.uploadProofBtn}
                        onPress={() => proofInputRef.current?.click()}
                      >
                        <Text style={styles.uploadProofText}>+ Pilih Foto Bukti Transfer QRIS</Text>
                      </PressableScale>
                    )}
                    <Text style={styles.proofHint}>
                      Opsional langsung di sini, atau bisa diunggah di menu Pesanan Saya sebelum waktu habis.
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        }
      />

      {/* Sticky Bottom Bar matching Image 1 */}
      <View style={styles.bottomBarWrap}>
        <View style={styles.bottomBar}>
          <View style={styles.formulaPill}>
            <Text style={styles.formulaPillText} numberOfLines={1}>
              Rp {totalPerDay.toLocaleString('id-ID')} x {totalDays} Hari = Rp {grandTotal.toLocaleString('id-ID')}
            </Text>
          </View>
          <PressableScale style={styles.sewaBtn} onPress={handleCheckout} disabled={submitting}>
            {submitting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.sewaBtnText}>Sewa</Text>
            )}
          </PressableScale>
        </View>
      </View>

      {/* Modal Perbesar QRIS */}
      <Modal visible={qrisModalOpen} transparent animationType="fade" onRequestClose={() => setQrisModalOpen(false)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setQrisModalOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.detailBox, SHADOWS.modal]}>
            <Text style={styles.modalTitle}>Scan QRIS KOE.CAMPGEAR</Text>
            <ProductImage uri={qrisImageSource} style={styles.qrisLargeImg} resizeMode="contain" />
            <Text style={styles.qrisLargeAmt}>Nominal: Rp {qrisTargetAmount.toLocaleString('id-ID')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {Platform.OS === 'web' && (
                <PressableScale style={[styles.closeDetailBtn, { flex: 1, backgroundColor: COLORS.blue }]} onPress={handleDownloadQris}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Download QRIS</Text>
                </PressableScale>
              )}
              <PressableScale style={[styles.closeDetailBtn, { flex: 1 }]} onPress={() => setQrisModalOpen(false)}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Tutup</Text>
              </PressableScale>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Modal Lama Penyewaan */}
      <Modal visible={durationModalOpen} transparent animationType="fade" onRequestClose={() => setDurationModalOpen(false)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setDurationModalOpen(false)}>
          <View style={[styles.durationBox, SHADOWS.modal]}>
            <Text style={styles.modalTitle}>Pilih Lama Penyewaan</Text>
            <View style={styles.durationGrid}>
              {[1, 2, 3, 4, 5, 6, 7, 10, 14].map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[styles.durChip, totalDays === d && styles.durChipActive]}
                  onPress={() => handleDurationPick(d)}
                >
                  <Text style={[styles.durChipText, totalDays === d && { color: '#fff' }]}>{d} Hari</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal Lihat Detail Item */}
      <Modal visible={Boolean(detailItem)} transparent animationType="fade" onRequestClose={() => setDetailItem(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setDetailItem(null)}>
          <TouchableOpacity activeOpacity={1} style={[styles.detailBox, SHADOWS.modal]}>
            {detailItem && (
              <>
                <ProductImage uri={detailItem.image_url} style={styles.detailImg} aspectRatio={4 / 3} />
                <Text style={styles.modalTitle}>{detailItem.name}</Text>
                <Text style={styles.detailPrice}>
                  Rp {Number(detailItem.price_per_day).toLocaleString('id-ID')} / hari · Jumlah: {detailItem.quantity}
                </Text>
                {detailItem.bundle_items?.length > 0 && (
                  <View style={styles.bundleBox}>
                    <Text style={styles.bundleHeading}>Isi Paket:</Text>
                    {detailItem.bundle_items.map((bi, idx) => (
                      <Text key={idx} style={styles.bundleLine}>✓ {bi.quantity}x {bi.product_name}</Text>
                    ))}
                  </View>
                )}
                <PressableScale style={styles.closeDetailBtn} onPress={() => setDetailItem(null)}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Tutup</Text>
                </PressableScale>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  listContent: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 24 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg, padding: 24 },
  emptyIcon: { fontSize: 44, marginBottom: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, textAlign: 'center', marginBottom: 18 },
  browseBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  browseBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  itemRow: {
    flexDirection: 'row', backgroundColor: COLORS.surface, padding: 14, borderRadius: 14,
    marginBottom: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  thumb: { width: 80, height: 80, borderRadius: 10 },
  itemBody: { flex: 1, marginLeft: 14 },
  itemName: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  itemFormula: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, marginBottom: 10, fontVariant: ['tabular-nums'] },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  outlineBtn: {
    borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 8,
    paddingHorizontal: 11, paddingVertical: 6, backgroundColor: COLORS.surfaceMuted,
  },
  delOutline: { borderColor: '#FCA5A5', backgroundColor: COLORS.dangerSoft },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  qtyEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    backgroundColor: COLORS.primarySoft, width: 32, height: 32, borderRadius: 8,
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.primaryBorder,
  },
  qtyBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  qtyVal: { fontSize: 15, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  doneQtyBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, marginLeft: 4 },
  doneQtyText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  summaryCard: {
    backgroundColor: COLORS.surface, marginTop: 6, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  tableLabel: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  tableValue: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '700', fontVariant: ['tabular-nums'] },
  scheduleCard: {
    backgroundColor: COLORS.surface, marginTop: 12, padding: 16, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: COLORS.primary, marginBottom: 10 },
  dateGrid: { flexDirection: 'row', alignItems: 'flex-start' },
  errorBox: { backgroundColor: COLORS.dangerSoft, padding: 11, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: '#FCA5A5' },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  slotChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border, marginRight: 8,
  },
  slotChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  slotText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  input: {
    borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 10, padding: 11,
    marginBottom: 12, backgroundColor: COLORS.surfaceMuted, fontSize: 14, color: COLORS.text,
  },
  payCardsRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 12 },
  payCard: {
    flex: 1, minWidth: 210, padding: 14, borderRadius: 12,
    borderWidth: 1.5, borderColor: COLORS.borderStrong, backgroundColor: COLORS.surfaceMuted,
  },
  payCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  radioOuter: {
    width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: COLORS.textMuted,
    justifyContent: 'center', alignItems: 'center',
  },
  radioOuterActive: { borderColor: COLORS.primary },
  radioInner: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.primary },
  payCardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  payCardSub: { fontSize: 11, color: COLORS.textSecondary, marginLeft: 26 },
  payDetailBox: {
    backgroundColor: COLORS.surfaceMuted, padding: 14, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.border,
  },
  cashInfo: { fontSize: 13, color: COLORS.text, lineHeight: 19, marginBottom: 12 },
  changeText: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  qrisTopRow: { flexDirection: 'row', alignItems: 'center' },
  qrisThumbWrap: { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  qrisThumb: { width: 104, height: 116, backgroundColor: '#fff' },
  qrisHeading: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  qrisNominal: { fontSize: 20, fontWeight: '900', color: COLORS.primary, marginTop: 2, fontVariant: ['tabular-nums'] },
  qrisSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
  qrisActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  qrisBtn: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.primaryBorder,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  },
  qrisBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  proofUploadBox: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  uploadProofBtn: {
    backgroundColor: COLORS.primary, paddingVertical: 11, paddingHorizontal: 14,
    borderRadius: 10, alignItems: 'center', alignSelf: 'flex-start',
  },
  uploadProofText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  proofPreviewRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  proofPreviewImg: { width: 58, height: 58, borderRadius: 8 },
  proofFileName: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  linkBlue: { fontSize: 12, fontWeight: '800', color: COLORS.blue },
  linkRed: { fontSize: 12, fontWeight: '800', color: COLORS.danger },
  proofHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 8 },
  bottomBarWrap: { backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 10, paddingHorizontal: 16 },
  bottomBar: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10 },
  formulaPill: {
    flex: 1, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder,
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
  },
  formulaPillText: { color: COLORS.primary, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sewaBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 26, paddingVertical: 13, borderRadius: 10, minWidth: 94, alignItems: 'center' },
  sewaBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  durationBox: { backgroundColor: COLORS.surface, padding: 20, borderRadius: 16, width: '100%', maxWidth: 340 },
  durationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  durChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border },
  durChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  durChipText: { fontWeight: '700', fontSize: 13, color: COLORS.text },
  detailBox: { backgroundColor: COLORS.surface, padding: 20, borderRadius: 16, width: '100%', maxWidth: 380 },
  detailImg: { width: '100%', borderRadius: 12, marginBottom: 12 },
  qrisLargeImg: { width: '100%', height: 320, borderRadius: 12, marginBottom: 12, backgroundColor: '#fff' },
  qrisLargeAmt: { fontSize: 16, fontWeight: '900', color: COLORS.primary, textAlign: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  detailPrice: { fontSize: 14, color: COLORS.primaryMid, fontWeight: '800', marginBottom: 10 },
  bundleBox: { backgroundColor: COLORS.surfaceMuted, padding: 12, borderRadius: 10, marginBottom: 12 },
  bundleHeading: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  bundleLine: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 2 },
  closeDetailBtn: { backgroundColor: COLORS.primary, padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 4 },
});
