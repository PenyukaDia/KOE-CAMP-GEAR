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

export default function ManageProductsScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase().trim() === 'admin';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [description, setDescription] = useState('');
  const [variants, setVariants] = useState([]);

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
      if (previewUri && previewUri.startsWith('blob:')) {
        URL.revokeObjectURL(previewUri);
      }
    };
  }, [previewUri]);

  const fetchData = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('/products'),
        api.get('/categories'),
      ]);
      setProducts(prodRes.data);
      setCategories(catRes.data);
    } catch (e) {
      showToast('error', 'Gagal mengambil data barang.');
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
    if (previewUri && previewUri.startsWith('blob:')) {
      URL.revokeObjectURL(previewUri);
    }
    setSelectedFile(null);
    setPreviewUri('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openModal = (item = null) => {
    clearSelectedPhoto();
    setFormError('');
    if (item) {
      setEditingId(item.id);
      setName(item.name);
      setCategoryId(item.category_id);
      setPrice(String(item.price_per_day));
      setStock(String(item.stock));
      setDescription(item.description || '');
      setVariants(
        (item.variants || []).map((v) => ({
          id: v.id,
          label: v.label,
          stock: String(v.stock),
        }))
      );
      setExistingImageUrl(item.image_url || '');
    } else {
      setEditingId(null);
      setName('');
      setCategoryId(categories[0]?.id || null);
      setPrice('');
      setStock('5');
      setDescription('');
      setVariants([]);
      setExistingImageUrl('');
    }
    setModalVisible(true);
  };

  const addVariantRow = () => {
    setVariants((prev) => [...prev, { id: null, label: '', stock: '1' }]);
  };

  const updateVariantRow = (idx, field, val) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, [field]: val } : v)));
  };

  const removeVariantRow = (idx) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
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

    if (previewUri && previewUri.startsWith('blob:')) {
      URL.revokeObjectURL(previewUri);
    }
    setFormError('');
    setSelectedFile(file);
    setPreviewUri(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    setFormError('');
    const validVariants = variants
      .filter((v) => v.label.trim() !== '')
      .map((v) => ({ id: v.id, label: v.label.trim(), stock: Math.max(0, Number(v.stock || 0)) }));
    const effectiveStock = validVariants.length > 0
      ? validVariants.reduce((sum, v) => sum + v.stock, 0)
      : Number(stock || 0);

    if (!name.trim() || price === '' || Number(price) < 0 || effectiveStock < 0) {
      const msg = 'Nama barang, harga sewa, dan stok valid wajib diisi.';
      setFormError(msg);
      return;
    }

    const formData = new FormData();
    if (categoryId) formData.append('category_id', String(categoryId));
    formData.append('name', name.trim());
    formData.append('description', description.trim());
    formData.append('price_per_day', String(Number(price)));
    formData.append('stock', String(effectiveStock));
    formData.append('variants', JSON.stringify(validVariants));
    if (selectedFile) {
      formData.append('image', selectedFile, selectedFile.name);
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await api.post(`/products/${editingId}`, formData);
        showToast('success', res.data?.message || (selectedFile ? 'Barang dan foto berhasil diperbarui.' : 'Detail barang berhasil diperbarui.'));
      } else {
        const res = await api.post('/products', formData);
        showToast('success', res.data?.message || 'Barang baru berhasil ditambahkan.');
      }
      clearSelectedPhoto();
      setModalVisible(false);
      await fetchData();
    } catch (error) {
      const msg = error.response?.data?.message || 'Gagal menyimpan barang.';
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id, prodName) => {
    Alert.alert('Hapus Barang', `Yakin ingin menghapus "${prodName}" beserta fotonya?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await api.delete(`/products/${id}`);
            showToast('success', res.data?.message || `Barang "${prodName}" berhasil dihapus.`);
            fetchData();
          } catch (error) {
            const msg = error.response?.data?.message || 'Barang tidak bisa dihapus.';
            showToast('error', msg);
            Alert.alert('Gagal', msg);
          }
        },
      },
    ]);
  };

  if (!isAdmin) {
    return (
      <View style={styles.deniedBox}>
        <Text style={styles.deniedText}>Akses ditolak. Halaman ini khusus Admin.</Text>
      </View>
    );
  }

  const activePreviewSource = previewUri || existingImageUrl;

  return (
    <View style={styles.container}>
      <View style={styles.centerWrap}>
        {toast && (
          <View style={[styles.toast, toast.type === 'error' ? styles.toastError : styles.toastSuccess]}>
            <Text style={styles.toastText}>{toast.message}</Text>
          </View>
        )}

        <PressableScale style={styles.addBtn} onPress={() => openModal()}>
          <Text style={styles.addBtnText}>+ Tambah Barang Baru</Text>
        </PressableScale>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>Belum ada data barang.</Text>}
          renderItem={({ item }) => (
            <View style={[styles.card, SHADOWS.card]}>
              <ProductImage uri={item.image_url} style={styles.thumb} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.cat}>{item.category_name || 'Tanpa Kategori'}</Text>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  Rp {Number(item.price_per_day).toLocaleString('id-ID')}/hari • Stok: {item.stock}
                </Text>
                {item.variants?.length > 0 && (
                  <Text style={styles.variantSummary}>
                    Varian: {item.variants.map((v) => `${v.label} (${v.stock})`).join(' • ')}
                  </Text>
                )}
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.editBtn} onPress={() => openModal(item)}>
                    <Text style={styles.btnText}>Edit / Ganti Foto</Text>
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
            <Text style={styles.modalTitle}>{editingId ? 'Edit Barang & Foto' : 'Tambah Barang Baru'}</Text>

            {formError !== '' && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{formError}</Text>
              </View>
            )}

            <Text style={styles.label}>Preview Foto Barang (Rasio 4:3 seperti Katalog):</Text>
            <View style={styles.previewRow}>
              <ProductImage uri={activePreviewSource} style={styles.previewImg} aspectRatio={4 / 3} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.helperText}>
                  {selectedFile
                    ? `Foto baru: ${selectedFile.name} (${Math.ceil(selectedFile.size / 1024)} KB)`
                    : editingId && existingImageUrl
                      ? 'Menampilkan foto lama (opsional ganti foto)'
                      : 'Format JPG, JPEG, PNG, WEBP • Maks. 10MB'}
                </Text>

                {Platform.OS === 'web' && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      style={{ display: 'none' }}
                    />
                    <TouchableOpacity
                      style={styles.uploadBtn}
                      onPress={() => fileInputRef.current?.click()}
                    >
                      <Text style={styles.uploadBtnText}>
                        {editingId || selectedFile ? 'Ganti Foto Barang' : 'Pilih Foto Barang'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                {selectedFile && (
                  <TouchableOpacity style={styles.clearPhotoBtn} onPress={clearSelectedPhoto}>
                    <Text style={styles.clearPhotoText}>
                      {editingId ? 'Batalkan Ganti Foto' : 'Hapus Pilihan Foto'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <Text style={styles.label}>Pilih Kategori:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, categoryId === cat.id && styles.chipActive]}
                  onPress={() => setCategoryId(cat.id)}
                >
                  <Text style={[styles.chipText, categoryId === cat.id && { color: '#fff' }]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Nama Barang</Text>
            <TextInput style={styles.input} placeholder="Nama Alat Camping" value={name} onChangeText={setName} />

            <Text style={styles.label}>Harga Sewa / Hari (Rp)</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: 45000"
              keyboardType="numeric"
              value={price}
              onChangeText={setPrice}
            />

            <Text style={styles.label}>Stok Tersedia {variants.length > 0 ? '(Otomatis dari Total Varian)' : ''}</Text>
            <TextInput
              style={[styles.input, variants.length > 0 && { backgroundColor: '#f0f0f0', color: '#666' }]}
              placeholder="Jumlah Stok"
              keyboardType="numeric"
              editable={variants.length === 0}
              value={variants.length > 0 ? String(variants.reduce((s, v) => s + Math.max(0, Number(v.stock || 0)), 0)) : stock}
              onChangeText={setStock}
            />

            <View style={styles.variantHeader}>
              <Text style={styles.label}>Varian Ukuran / Tipe (Opsional)</Text>
              <TouchableOpacity style={styles.addVarBtn} onPress={addVariantRow}>
                <Text style={styles.addVarText}>+ Varian</Text>
              </TouchableOpacity>
            </View>
            {variants.map((v, idx) => (
              <View key={idx} style={styles.variantRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8 }]}
                  placeholder="Label (mis. M / L / XL)"
                  value={v.label}
                  onChangeText={(val) => updateVariantRow(idx, 'label', val)}
                />
                <TextInput
                  style={[styles.input, { width: 76, marginBottom: 0, marginRight: 8 }]}
                  placeholder="Stok"
                  keyboardType="numeric"
                  value={v.stock}
                  onChangeText={(val) => updateVariantRow(idx, 'stock', val)}
                />
                <TouchableOpacity style={styles.delVarBtn} onPress={() => removeVariantRow(idx)}>
                  <Text style={styles.btnText}>X</Text>
                </TouchableOpacity>
              </View>
            ))}

            <Text style={styles.label}>Deskripsi</Text>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
              placeholder="Deskripsi kondisi dan spesifikasi barang"
              multiline
              value={description}
              onChangeText={setDescription}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  clearSelectedPhoto();
                  setModalVisible(false);
                }}
                disabled={submitting}
              >
                <Text style={{ color: '#333', fontWeight: 'bold' }}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>Simpan</Text>
                )}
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
  deniedBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  deniedText: { color: COLORS.danger, fontWeight: 'bold', fontSize: 15 },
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
  cat: { fontSize: 11, color: COLORS.primaryMid, fontWeight: '800', textTransform: 'uppercase' },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  meta: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, fontVariant: ['tabular-nums'] },
  variantSummary: { fontSize: 11, color: COLORS.blue, fontWeight: '700', marginTop: 3 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBtn: { backgroundColor: COLORS.blue, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  delBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: 20 },
  modalBox: {
    backgroundColor: COLORS.surface, padding: 22, borderRadius: 16,
    maxWidth: 540, width: '100%', alignSelf: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '900', marginBottom: 14, color: COLORS.primary },
  errorBanner: { backgroundColor: COLORS.dangerSoft, borderWidth: 1, borderColor: '#FCA5A5', padding: 10, borderRadius: 10, marginBottom: 12 },
  errorBannerText: { color: COLORS.danger, fontSize: 13, fontWeight: '700' },
  previewRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 14, backgroundColor: COLORS.surfaceMuted,
    padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  previewImg: { width: 136, borderRadius: 10, backgroundColor: COLORS.primarySoft },
  helperText: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  uploadBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, alignSelf: 'flex-start' },
  uploadBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  clearPhotoBtn: { marginTop: 6, alignSelf: 'flex-start' },
  clearPhotoText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6, color: COLORS.text },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border, marginRight: 6 },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, color: COLORS.text, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 10, padding: 10, marginBottom: 12, backgroundColor: COLORS.surfaceMuted },
  variantHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  addVarBtn: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: COLORS.primaryBorder },
  addVarText: { color: COLORS.primary, fontSize: 12, fontWeight: '800' },
  variantRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  delVarBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16 },
  saveBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.primary, paddingHorizontal: 20, minWidth: 90, alignItems: 'center' },
});
