import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput, Modal, ScrollView,
  StyleSheet, Alert, ActivityIndicator, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { validateImageFile } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ProductImage from '../../components/ProductImage';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, PAGE_MAX_WIDTH } from '../../theme';

export default function ManageBundlesScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase().trim() === 'admin';

  const [bundles, setBundles] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [selectedItems, setSelectedItems] = useState({}); // { [productId]: qty }

  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUri, setPreviewUri] = useState('');
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((type, message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (previewUri && previewUri.startsWith('blob:')) URL.revokeObjectURL(previewUri);
    };
  }, [previewUri]);

  const fetchData = useCallback(async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        api.get('/bundles', { params: { all: 1 } }),
        api.get('/products'),
      ]);
      setBundles(bRes.data);
      setProducts(pRes.data);
    } catch {
      showToast('error', 'Gagal memuat data paket.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      if (isAdmin) fetchData();
    }, [isAdmin, fetchData])
  );

  const clearSelectedPhoto = () => {
    if (previewUri && previewUri.startsWith('blob:')) URL.revokeObjectURL(previewUri);
    setSelectedFile(null);
    setPreviewUri('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openModal = (bundle = null) => {
    clearSelectedPhoto();
    setFormError('');
    if (bundle) {
      setEditingId(bundle.id);
      setName(bundle.name);
      setPrice(String(bundle.price_per_day));
      setDescription(bundle.description || '');
      const map = {};
      (bundle.items || []).forEach((it) => {
        map[it.product_id] = it.quantity;
      });
      setSelectedItems(map);
      setExistingImageUrl(bundle.image_url || '');
    } else {
      setEditingId(null);
      setName('');
      setPrice('');
      setDescription('');
      setSelectedItems({});
      setExistingImageUrl('');
    }
    setModalVisible(true);
  };

  const adjustItemQty = (productId, delta) => {
    setSelectedItems((prev) => {
      const next = Math.max(0, (prev[productId] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[productId];
      else copy[productId] = next;
      return copy;
    });
  };

  const handleFileChange = (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      setFormError(err);
      showToast('error', err);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (previewUri && previewUri.startsWith('blob:')) URL.revokeObjectURL(previewUri);
    setFormError('');
    setSelectedFile(file);
    setPreviewUri(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    setFormError('');
    const items = Object.entries(selectedItems)
      .filter(([, qty]) => qty > 0)
      .map(([product_id, quantity]) => ({ product_id: Number(product_id), quantity }));

    if (!name.trim() || price === '' || Number(price) < 0 || items.length === 0) {
      setFormError('Nama paket, harga sewa, dan minimal 1 alat penyusun wajib diisi.');
      return;
    }

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('description', description.trim());
    formData.append('price_per_day', String(Number(price)));
    formData.append('items', JSON.stringify(items));
    if (selectedFile) {
      formData.append('image', selectedFile, selectedFile.name);
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await api.post(`/bundles/${editingId}`, formData);
        showToast('success', res.data?.message || 'Paket diperbarui.');
      } else {
        const res = await api.post('/bundles', formData);
        showToast('success', res.data?.message || 'Paket ditambahkan.');
      }
      clearSelectedPhoto();
      setModalVisible(false);
      await fetchData();
    } catch (error) {
      const msg = error.response?.data?.message || 'Gagal menyimpan paket.';
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id, bName) => {
    Alert.alert('Hapus Paket', `Yakin ingin menghapus paket "${bName}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await api.delete(`/bundles/${id}`);
            showToast('success', res.data?.message || 'Paket dihapus.');
            fetchData();
          } catch (error) {
            showToast('error', error.response?.data?.message || 'Gagal menghapus paket.');
          }
        },
      },
    ]);
  };

  if (!isAdmin) return null;

  return (
    <View style={styles.container}>
      <View style={styles.centerWrap}>
        {toast && (
          <View style={[styles.toast, toast.type === 'error' ? styles.toastError : styles.toastSuccess]}>
            <Text style={styles.toastText}>{toast.message}</Text>
          </View>
        )}

        <PressableScale style={styles.addBtn} onPress={() => openModal()}>
          <Text style={styles.addBtnText}>+ Tambah Paket Bundling</Text>
        </PressableScale>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={bundles}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>Belum ada paket bundling.</Text>}
          renderItem={({ item }) => (
            <View style={[styles.card, SHADOWS.card]}>
              <ProductImage uri={item.image_url} style={styles.thumb} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.price}>Rp {Number(item.price_per_day).toLocaleString('id-ID')}/hari</Text>
                <Text style={styles.itemsText}>
                  {(item.items || []).map((it) => `${it.quantity}x ${it.product_name}`).join(' • ')}
                </Text>
                <Text style={[styles.avail, { color: item.available_qty > 0 ? '#2e7d32' : '#c62828' }]}>
                  {item.available_qty > 0
                    ? `Hari ini tersedia: ${item.available_qty} paket`
                    : `Kurang: ${(item.shortages || []).map((s) => `${s.product_name} (-${s.missing})`).join(', ') || 'Stok kosong'}`}
                </Text>
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.editBtn} onPress={() => openModal(item)}>
                    <Text style={styles.btnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(item.id, item.name)}>
                    <Text style={styles.btnText}>Hapus</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        />
      )}

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalBox}>
            <Text style={styles.modalTitle}>{editingId ? 'Edit Paket Bundling' : 'Tambah Paket Baru'}</Text>

            {formError !== '' && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{formError}</Text>
              </View>
            )}

            <View style={styles.previewRow}>
              <ProductImage uri={previewUri || existingImageUrl} style={styles.previewImg} aspectRatio={4 / 3} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.helperText}>Foto Paket (JPG/PNG/WEBP, maks 10MB)</Text>
                {Platform.OS === 'web' && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      style={{ display: 'none' }}
                    />
                    <TouchableOpacity style={styles.uploadBtn} onPress={() => fileInputRef.current?.click()}>
                      <Text style={styles.uploadBtnText}>{editingId || selectedFile ? 'Ganti Foto' : 'Pilih Foto'}</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>

            <Text style={styles.label}>Nama Paket</Text>
            <TextInput style={styles.input} placeholder="Contoh: Paket Camping Berdua" value={name} onChangeText={setName} />

            <Text style={styles.label}>Harga Paket / Hari (Rp)</Text>
            <TextInput style={styles.input} placeholder="Contoh: 75000" keyboardType="numeric" value={price} onChangeText={setPrice} />

            <Text style={styles.label}>Deskripsi</Text>
            <TextInput style={styles.input} placeholder="Keterangan paket" value={description} onChangeText={setDescription} />

            <Text style={styles.label}>Isi Alat Penyusun Paket:</Text>
            {products.map((p) => {
              const qty = selectedItems[p.id] || 0;
              return (
                <View key={p.id} style={styles.pickRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickName}>{p.name}</Text>
                    <Text style={styles.pickStock}>Stok total: {p.stock}</Text>
                  </View>
                  <View style={styles.qtyRow}>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => adjustItemQty(p.id, -1)}>
                      <Text style={styles.qtyBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{qty}</Text>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => adjustItemQty(p.id, 1)}>
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { clearSelectedPhoto(); setModalVisible(false); }}
                disabled={submitting}
              >
                <Text style={{ color: '#333', fontWeight: 'bold' }}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={submitting}>
                {submitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>Simpan</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  centerWrap: { maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  listContent: { maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32 },
  toast: { marginBottom: 12, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10 },
  toastSuccess: { backgroundColor: COLORS.primary },
  toastError: { backgroundColor: COLORS.danger },
  toastText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  addBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 4 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  empty: { textAlign: 'center', marginTop: 36, color: COLORS.textMuted },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, padding: 14,
    borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  thumb: { width: 82, height: 82, borderRadius: 10, backgroundColor: COLORS.primarySoft },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  price: { fontSize: 13, color: COLORS.primaryMid, fontWeight: '800', marginTop: 2 },
  itemsText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  avail: { fontSize: 11, fontWeight: '700', marginTop: 3 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBtn: { backgroundColor: COLORS.blue, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  delBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: 20 },
  modalBox: { backgroundColor: COLORS.surface, padding: 22, borderRadius: 16, maxWidth: 540, width: '100%', alignSelf: 'center' },
  modalTitle: { fontSize: 18, fontWeight: '900', marginBottom: 14, color: COLORS.primary },
  errorBanner: { backgroundColor: COLORS.dangerSoft, borderWidth: 1, borderColor: '#FCA5A5', padding: 10, borderRadius: 10, marginBottom: 12 },
  errorBannerText: { color: COLORS.danger, fontSize: 13, fontWeight: '700' },
  previewRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, backgroundColor: COLORS.surfaceMuted, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  previewImg: { width: 132, borderRadius: 10 },
  helperText: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  uploadBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignSelf: 'flex-start' },
  uploadBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6, color: COLORS.text },
  input: { borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 10, padding: 10, marginBottom: 12, backgroundColor: COLORS.surfaceMuted },
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: COLORS.border },
  pickName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  pickStock: { fontSize: 11, color: COLORS.textMuted },
  qtyRow: { flexDirection: 'row', alignItems: 'center' },
  qtyBtn: { backgroundColor: COLORS.primarySoft, width: 30, height: 30, borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.primaryBorder },
  qtyBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  qtyVal: { marginHorizontal: 10, fontWeight: '800', fontSize: 14, minWidth: 16, textAlign: 'center' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  cancelBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16 },
  saveBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.primary, paddingHorizontal: 20 },
});
