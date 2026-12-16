import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, useWindowDimensions
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../api/client';
import CalendarDatePicker from '../../components/CalendarDatePicker';
import { COLORS, SHADOWS, PAGE_MAX_WIDTH } from '../../theme';

const formatDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export default function ScheduleScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const [date, setDate] = useState(() => formatDate(0));
  const [pickupTime, setPickupTime] = useState('08:00');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchSchedule = useCallback(async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    setLoading(true);
    try {
      const res = await api.get('/schedule', { params: { date, pickup_time: pickupTime } });
      setData(res.data);
    } catch (e) {
      console.log('Schedule error:', e.message);
    } finally {
      setLoading(false);
    }
  }, [date, pickupTime]);

  useFocusEffect(
    useCallback(() => {
      fetchSchedule();
    }, [fetchSchedule])
  );

  const slots = data?.time_slots || ['07:00', '08:00', '09:00', '10:00', '13:00', '16:00'];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.filterCard, SHADOWS.card]}>
        <View style={isWide ? styles.filterTopWide : undefined}>
          <View style={isWide ? { width: 260, marginRight: 16 } : undefined}>
            <Text style={styles.label}>Tanggal Sewa</Text>
            <View style={styles.quickRow}>
              {[
                ['Hari Ini', 0],
                ['Besok', 1],
                ['+2 Hari', 2],
              ].map(([lbl, off]) => {
                const val = formatDate(off);
                const active = date === val;
                return (
                  <TouchableOpacity
                    key={lbl}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDate(val)}
                  >
                    <Text style={[styles.chipText, active && { color: '#fff' }]}>{lbl}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <CalendarDatePicker value={date} onChange={setDate} placeholder="Pilih Tanggal" />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Jam Ambil</Text>
            <View style={styles.slotWrap}>
              {slots.map((slot) => {
                const active = pickupTime === slot;
                return (
                  <TouchableOpacity
                    key={slot}
                    style={[styles.slotChip, active && styles.chipActive]}
                    onPress={() => setPickupTime(slot)}
                  >
                    <Text style={[styles.chipText, active && { color: '#fff' }]}>{slot}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <>
          <Text style={styles.sectionTitle}>Ketersediaan Paket · {date} ({pickupTime})</Text>
          <View style={[styles.grid, isWide && styles.gridWide]}>
            {(data?.bundles || []).map((b) => {
              const ok = b.available_qty > 0;
              return (
                <View key={b.id} style={[styles.rowCard, SHADOWS.card, isWide && styles.halfCard, !ok && styles.rowWarn]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{b.name}</Text>
                    <Text style={styles.itemSub}>
                      {(b.items || []).map((it) => `${it.quantity}x ${it.product_name}`).join(' • ')}
                    </Text>
                    {!ok && b.shortages?.length > 0 && (
                      <Text style={styles.shortageText}>
                        Penuh mulai {pickupTime}:{' '}
                        {b.shortages.map((s) => `${s.product_name} kurang ${s.missing} (sisa ${s.available}/${s.needed})`).join(', ')}
                      </Text>
                    )}
                  </View>
                  <View style={[styles.badge, ok ? styles.badgeOk : styles.badgeFull]}>
                    <Text style={[styles.badgeText, { color: ok ? COLORS.primary : COLORS.danger }]}>
                      {ok ? `Tersedia (${b.available_qty})` : 'Penuh'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Ketersediaan Alat · {date} ({pickupTime})</Text>
          <View style={[styles.grid, isWide && styles.gridWide]}>
            {(data?.products || []).map((p) => {
              const avail = p.available_stock ?? p.stock;
              const ok = avail > 0;
              return (
                <View key={p.id} style={[styles.rowCard, SHADOWS.card, isWide && styles.halfCard]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{p.name}</Text>
                    {p.variants?.length > 0 ? (
                      <Text style={styles.itemSub}>
                        {p.variants.map((v) => `${v.label}: ${v.available_stock} unit`).join(' • ')}
                      </Text>
                    ) : (
                      <Text style={styles.itemSub}>Total milik toko: {p.stock} unit</Text>
                    )}
                  </View>
                  <View style={[styles.badge, ok ? styles.badgeOk : styles.badgeFull]}>
                    <Text style={[styles.badgeText, { color: ok ? COLORS.primary : COLORS.danger }]}>
                      {ok ? `Tersedia (${avail})` : 'Penuh'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: {
    maxWidth: PAGE_MAX_WIDTH, width: '100%', alignSelf: 'center', padding: 16, paddingBottom: 32,
  },
  filterCard: {
    backgroundColor: COLORS.surface, padding: 18, borderRadius: 16,
    marginBottom: 18, borderWidth: 1, borderColor: COLORS.border,
  },
  filterTopWide: { flexDirection: 'row', alignItems: 'flex-start' },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border,
  },
  slotWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: COLORS.primary, marginBottom: 10, marginTop: 6 },
  grid: { gap: 10, marginBottom: 14 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  rowCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface,
    padding: 14, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
  },
  halfCard: { width: '49.2%' },
  rowWarn: { borderLeftWidth: 4, borderLeftColor: COLORS.danger },
  itemName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  itemSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  shortageText: { fontSize: 12, color: COLORS.danger, fontWeight: '700', marginTop: 5 },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, marginLeft: 10 },
  badgeOk: { backgroundColor: COLORS.primarySoft },
  badgeFull: { backgroundColor: COLORS.dangerSoft },
  badgeText: { fontSize: 11, fontWeight: '800' },
});
