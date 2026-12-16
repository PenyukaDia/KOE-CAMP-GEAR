import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str || '')) return new Date();
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function CalendarDatePicker({ label, value, onChange, minDate, placeholder = 'Pick a date' }) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());

  const openCalendar = () => {
    const d = parseIsoDate(value);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setOpen(true);
  };

  const shiftMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  // Build 42-cell (6 weeks x 7 days) calendar matrix matching standard Sunday-start grid
  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const list = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      list.push({ date: d, iso: toIsoDate(d), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      list.push({ date: d, iso: toIsoDate(d), inMonth: true });
    }
    let nextDay = 1;
    while (list.length < 42) {
      const d = new Date(viewYear, viewMonth + 1, nextDay++);
      list.push({ date: d, iso: toIsoDate(d), inMonth: false });
    }
    return list;
  }, [viewYear, viewMonth]);

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity style={styles.trigger} onPress={openCalendar} activeOpacity={0.75}>
        <Text style={[styles.triggerText, !value && { color: '#999' }]}>
          {value || placeholder}
        </Text>
        <Text style={styles.calIcon}>📅</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.monthTitle}>
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <View style={styles.navArrows}>
                <TouchableOpacity style={styles.arrowBtn} onPress={() => shiftMonth(-1)}>
                  <Text style={styles.arrowText}>▲</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.arrowBtn} onPress={() => shiftMonth(1)}>
                  <Text style={styles.arrowText}>▼</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((wd) => (
                <Text key={wd} style={styles.weekText}>{wd}</Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((cell) => {
                const isSelected = cell.iso === value;
                const isDisabled = Boolean(minDate && cell.iso < minDate);
                return (
                  <TouchableOpacity
                    key={cell.iso}
                    style={styles.cell}
                    disabled={isDisabled}
                    onPress={() => {
                      onChange(cell.iso);
                      setOpen(false);
                    }}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isSelected && styles.daySelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          !cell.inMonth && styles.dayMuted,
                          isDisabled && styles.dayDisabled,
                          isSelected && styles.daySelectedText,
                        ]}
                      >
                        {cell.date.getDate()}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 10 },
  label: { fontSize: 13, fontWeight: 'bold', color: '#444', marginBottom: 6 },
  trigger: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderColor: '#d0d7de', borderRadius: 8, backgroundColor: '#fff',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  triggerText: { fontSize: 14, color: '#222', fontWeight: '500' },
  calIcon: { fontSize: 16, opacity: 0.75 },
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  card: {
    width: '100%', maxWidth: 320, backgroundColor: '#fff', borderRadius: 12,
    padding: 18, elevation: 6, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12,
  },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  monthTitle: { fontSize: 16, fontWeight: 'bold', color: '#222' },
  navArrows: { flexDirection: 'row', gap: 14 },
  arrowBtn: { padding: 4 },
  arrowText: { fontSize: 12, color: '#777' },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekText: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 'bold', color: '#333' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', alignItems: 'center', paddingVertical: 4 },
  dayCircle: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  daySelected: { backgroundColor: '#0b6bcb' },
  dayText: { fontSize: 13, color: '#222' },
  dayMuted: { color: '#aaa' },
  dayDisabled: { color: '#ddd' },
  daySelectedText: { color: '#fff', fontWeight: 'bold' },
});
