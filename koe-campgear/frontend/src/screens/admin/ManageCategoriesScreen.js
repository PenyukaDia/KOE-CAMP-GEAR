import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput, Modal,
  StyleSheet, Alert, ActivityIndicator
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../api/client';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, NARROW_MAX_WIDTH } from '../../theme';

export default function ManageCategoriesScreen() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const fetchCategories = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch {
      Alert.alert('Error', 'Gagal mengambil data kategori.');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [])
  );

  const openModal = (cat = null) => {
    if (cat) {
      setEditingId(cat.id);
      setName(cat.name);
      setDescription(cat.description || '');
    } else {
      setEditingId(null);
      setName('');
      setDescription('');
    }
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return Alert.alert('Perhatian', 'Nama kategori wajib diisi.');
    try {
      if (editingId) {
        await api.put(`/categories/${editingId}`, { name: name.trim(), description: description.trim() });
      } else {
        await api.post('/categories', { name: name.trim(), description: description.trim() });
      }
      setModalVisible(false);
      fetchCategories();
    } catch (error) {
      Alert.alert('Gagal', error.response?.data?.message || 'Gagal menyimpan kategori.');
    }
  };

  const handleDelete = (id, catName) => {
    Alert.alert('Hapus Kategori', `Yakin ingin menghapus "${catName}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/categories/${id}`);
            fetchCategories();
          } catch {
            Alert.alert('Gagal', 'Tidak bisa menghapus kategori.');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.centerWrap}>
        <PressableScale style={styles.addBtn} onPress={() => openModal()}>
          <Text style={styles.addBtnText}>+ Tambah Kategori Baru</Text>
        </PressableScale>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.card, SHADOWS.card]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.desc}>{item.description || '-'}</Text>
              </View>
              <View style={styles.actions}>
                <TouchableOpacity style={styles.editBtn} onPress={() => openModal(item)}>
                  <Text style={styles.btnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(item.id, item.name)}>
                  <Text style={styles.btnText}>Hapus</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalBox, SHADOWS.modal]}>
            <Text style={styles.modalTitle}>{editingId ? 'Edit Kategori' : 'Tambah Kategori'}</Text>
            <TextInput
              style={styles.input}
              placeholder="Nama Kategori (misal: Hammock)"
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={styles.input}
              placeholder="Deskripsi singkat"
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={{ color: COLORS.text, fontWeight: '700' }}>Batal</Text>
              </TouchableOpacity>
              <PressableScale style={styles.saveBtn} onPress={handleSave}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Simpan</Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  centerWrap: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },
  listContent: { maxWidth: NARROW_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32 },
  addBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 4 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    padding: 16, borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  name: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  desc: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  actions: { flexDirection: 'row', gap: 8 },
  editBtn: { backgroundColor: COLORS.blue, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  delBtn: { backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  modalBg: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: 20 },
  modalBox: { backgroundColor: COLORS.surface, padding: 22, borderRadius: 16, maxWidth: 420, width: '100%', alignSelf: 'center' },
  modalTitle: { fontSize: 18, fontWeight: '900', marginBottom: 14, color: COLORS.primary },
  input: { borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 10, padding: 11, marginBottom: 12, backgroundColor: COLORS.surfaceMuted },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancelBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16 },
  saveBtn: { padding: 11, borderRadius: 10, backgroundColor: COLORS.primary, paddingHorizontal: 20 },
});
