import React, { useState, useCallback } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity, Alert,
  StyleSheet, ActivityIndicator, RefreshControl, useWindowDimensions
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import ProductImage from '../../components/ProductImage';
import PressableScale from '../../components/PressableScale';
import { COLORS, SHADOWS, PAGE_MAX_WIDTH } from '../../theme';

export default function HomeScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { addToCart } = useCart();
  const { width } = useWindowDimensions();

  const prodCols = width >= 920 ? 3 : width >= 600 ? 2 : 1;
  const bundleCols = width >= 720 ? 2 : 1;
  const isWide = width >= 720;

  const [activeTab, setActiveTab] = useState('produk');
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const params = {};
      if (selectedCategory) params.category_id = selectedCategory;
      if (search.trim()) params.search = search.trim();
      const [catRes, prodRes, bunRes] = await Promise.all([
        api.get('/categories'),
        api.get('/products', { params }),
        api.get('/bundles'),
      ]);
      setCategories([{ id: null, name: 'Semua' }, ...catRes.data]);
      setProducts(prodRes.data);
      setBundles(bunRes.data);
    } catch (e) {
      console.log('Error fetch catalog:', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCategory, search]);

  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [fetchAll])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchAll();
  };

  const handleAddBundle = (bundle) => {
    if ((bundle.available_qty ?? 0) <= 0) {
      const detail = (bundle.shortages || [])
        .map((s) => `${s.product_name} kurang ${s.missing} (sisa ${s.available}/${s.needed})`)
        .join('\n');
      return Alert.alert('Paket Belum Tersedia', detail || 'Stok alat penyusun paket sedang habis.');
    }
    addToCart({ ...bundle, isBundle: true }, 1);
    Alert.alert('Paket Ditambahkan', `${bundle.name} masuk ke keranjang.`, [
      { text: 'Lanjut' },
      { text: 'Lihat Keranjang', onPress: () => navigation.navigate('Keranjang') },
    ]);
  };

  const renderProduct = ({ item }) => {
    const avail = item.available_stock ?? item.stock;
    const hasVariants = item.variants?.length > 0;
    return (
      <View style={[styles.gridItem, prodCols > 1 && { flex: 1 / prodCols, maxWidth: `${100 / prodCols}%` }]}>
        <PressableScale
          style={[styles.card, SHADOWS.card]}
          onPress={() => navigation.navigate('ProductDetail', { product: item })}
        >
          <View style={styles.imageWrap}>
            <ProductImage uri={item.image_url} style={styles.cardImage} aspectRatio={4 / 3} hoverZoom />
            <View style={styles.catFloat}>
              <Text style={styles.catFloatText}>{item.category_name || 'Umum'}</Text>
            </View>
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>Rp {Number(item.price_per_day).toLocaleString('id-ID')}</Text>
              <Text style={styles.perDay}> / hari</Text>
            </View>
            {hasVariants ? (
              <View style={styles.varList}>
                {item.variants.map((v) => (
                  <View key={v.id} style={styles.varTag}>
                    <Text style={styles.varTagText}>{v.label}: {v.available_stock ?? v.stock}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.statusRow}>
                <View style={[styles.dot, { backgroundColor: avail > 0 ? COLORS.primaryMid : COLORS.danger }]} />
                <Text style={[styles.stock, { color: avail > 0 ? COLORS.primaryMid : COLORS.danger }]}>
                  {avail > 0 ? `Tersedia ${avail} unit` : 'Penuh Hari Ini'}
                </Text>
              </View>
            )}
          </View>
        </PressableScale>
      </View>
    );
  };

  const filteredBundles = bundles.filter((b) =>
    !search.trim() || b.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const renderBundle = ({ item }) => {
    const avail = item.available_qty ?? 0;
    return (
      <View style={[styles.gridItem, bundleCols > 1 && { flex: 1 / bundleCols, maxWidth: `${100 / bundleCols}%` }]}>
        <View style={[styles.bundleCard, SHADOWS.card]}>
          <View style={styles.imageWrap}>
            <ProductImage uri={item.image_url} style={styles.bundleImage} aspectRatio={4 / 3} hoverZoom />
            <View style={styles.amberFloat}>
              <Text style={styles.amberFloatText}>PAKET HEMAT</Text>
            </View>
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.productName}>{item.name}</Text>
            <View style={styles.bundleChecklist}>
              {(item.items || []).map((it) => (
                <Text key={it.id} style={styles.bundleItemLine}>
                  ✓ {it.quantity}x {it.product_name}
                </Text>
              ))}
            </View>
            <View style={styles.bundleFoot}>
              <View>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>Rp {Number(item.price_per_day).toLocaleString('id-ID')}</Text>
                  <Text style={styles.perDay}> / hari</Text>
                </View>
                <Text style={[styles.stock, { color: avail > 0 ? COLORS.primaryMid : COLORS.danger, marginTop: 2 }]}>
                  {avail > 0
                    ? `Tersedia ${avail} paket`
                    : `Kurang: ${(item.shortages || []).map((s) => `${s.product_name} (-${s.missing})`).join(', ') || 'Stok habis'}`}
                </Text>
              </View>
              <PressableScale
                style={[styles.bundleAddBtn, avail <= 0 && { backgroundColor: '#9CA3AF' }]}
                onPress={() => handleAddBundle(item)}
              >
                <Text style={styles.bundleAddText}>+ Sewa Paket</Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Hero Top Bar */}
      <View style={styles.heroHeader}>
        <View style={styles.heroInner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ALAT CAMPING & PENDAKIAN</Text>
            <Text style={styles.brand}>KOE.CAMPGEAR</Text>
            <Text style={styles.greeting}>Selamat datang, {user?.name}</Text>
          </View>
          <PressableScale onPress={logout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Keluar</Text>
          </PressableScale>
        </View>
      </View>

      {/* Toolbar & Controls */}
      <View style={styles.centerWrap}>
        <View style={[styles.toolbar, isWide && styles.toolbarWide]}>
          <View style={[styles.segRow, isWide && { width: 320, marginBottom: 0 }]}>
            <PressableScale
              style={[styles.segBtn, activeTab === 'produk' && styles.segBtnActive]}
              onPress={() => setActiveTab('produk')}
            >
              <Text style={[styles.segText, activeTab === 'produk' && styles.segTextActive]}>Produk Satuan</Text>
            </PressableScale>
            <PressableScale
              style={[styles.segBtn, activeTab === 'paket' && styles.segBtnActive]}
              onPress={() => setActiveTab('paket')}
            >
              <Text style={[styles.segText, activeTab === 'paket' && styles.segTextActive]}>
                Paket ({bundles.length})
              </Text>
            </PressableScale>
          </View>

          <TextInput
            style={[styles.searchInput, isWide && { flex: 1, marginBottom: 0 }]}
            placeholder={activeTab === 'produk' ? 'Cari tenda, jaket, carrier, kompor...' : 'Cari paket camping...'}
            placeholderTextColor="#9CA3AF"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {activeTab === 'produk' && (
          <View style={{ height: 48, marginBottom: 4 }}>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={categories}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingHorizontal: 16, alignItems: 'center', gap: 8 }}
              renderItem={({ item }) => {
                const active = selectedCategory === item.id;
                return (
                  <TouchableOpacity
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => setSelectedCategory(item.id)}
                  >
                    <Text style={[styles.catText, active && styles.catTextActive]}>{item.name}</Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />
      ) : activeTab === 'produk' ? (
        <FlatList
          key={`prod-${prodCols}`}
          numColumns={prodCols}
          data={products}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderProduct}
          style={{ flex: 1 }}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={<Text style={styles.empty}>Alat camping tidak ditemukan.</Text>}
        />
      ) : (
        <FlatList
          key={`bun-${bundleCols}`}
          numColumns={bundleCols}
          data={filteredBundles}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderBundle}
          style={{ flex: 1 }}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={<Text style={styles.empty}>Belum ada paket tersedia.</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  heroHeader: {
    backgroundColor: COLORS.primary, paddingTop: 22, paddingBottom: 20, paddingHorizontal: 16,
  },
  heroInner: {
    maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center',
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  eyebrow: { color: '#99C7B4', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  brand: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: -0.4, marginTop: 2 },
  greeting: { color: '#D1E7DD', fontSize: 13, marginTop: 2 },
  logoutBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  logoutText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  centerWrap: { maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center' },
  toolbar: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  toolbarWide: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  segRow: {
    flexDirection: 'row', backgroundColor: '#E3EAE4', borderRadius: 12, padding: 4, marginBottom: 2,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.primary },
  segText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  segTextActive: { color: '#fff' },
  searchInput: {
    backgroundColor: COLORS.surface, paddingHorizontal: 14, paddingVertical: 11,
    borderRadius: 12, borderWidth: 1, borderColor: COLORS.borderStrong, fontSize: 14, color: COLORS.text,
    marginBottom: 8,
  },
  catChip: {
    paddingHorizontal: 15, paddingVertical: 8, borderRadius: 99,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
  },
  catChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  catText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  catTextActive: { color: '#fff' },
  listContent: {
    maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center',
    paddingHorizontal: 10, paddingTop: 6, paddingBottom: 32,
  },
  gridItem: { padding: 6, width: '100%' },
  card: {
    backgroundColor: COLORS.surface, borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border,
  },
  bundleCard: {
    backgroundColor: COLORS.surface, borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.primaryBorder,
  },
  imageWrap: { position: 'relative' },
  cardImage: { width: '100%' },
  bundleImage: { width: '100%' },
  catFloat: {
    position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(15, 61, 46, 0.86)',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99,
  },
  catFloatText: { color: '#fff', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  amberFloat: {
    position: 'absolute', top: 10, left: 10, backgroundColor: COLORS.amber,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99,
  },
  amberFloatText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  cardBody: { padding: 14 },
  productName: { fontSize: 15, fontWeight: '800', color: COLORS.text, lineHeight: 21 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  price: { fontSize: 16, fontWeight: '900', color: COLORS.primaryMid, fontVariant: ['tabular-nums'] },
  perDay: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  varList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  varTag: {
    backgroundColor: COLORS.blueSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  varTagText: { fontSize: 11, fontWeight: '700', color: COLORS.blue },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stock: { fontSize: 12, fontWeight: '700' },
  bundleChecklist: { marginTop: 8, backgroundColor: COLORS.surfaceMuted, padding: 10, borderRadius: 10 },
  bundleItemLine: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600', marginBottom: 2 },
  bundleFoot: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, gap: 10,
  },
  bundleAddBtn: {
    backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10,
  },
  bundleAddText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  empty: { textAlign: 'center', marginTop: 48, color: COLORS.textMuted, fontSize: 14 },
});
