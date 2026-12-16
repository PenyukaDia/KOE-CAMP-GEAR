import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

function formatHms(totalSeconds) {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const days = Math.floor(abs / 86400);
  const hrs = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const hms = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return days > 0 ? `${days}h ${hms}` : hms;
}

export default function OrderStopwatch({ targetIso, fallbackStr, label, mode = 'dp', onExpire }) {
  const [nowMs, setNowMs] = useState(Date.now());
  const expiredFiredRef = useRef(false);

  const rawTarget = targetIso || (fallbackStr ? fallbackStr.replace(' ', 'T') : '');
  const targetMs = rawTarget ? new Date(rawTarget).getTime() : NaN;
  const diffSec = isNaN(targetMs) ? null : Math.floor((targetMs - nowMs) / 1000);

  useEffect(() => {
    expiredFiredRef.current = false;
  }, [rawTarget]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (mode === 'dp' && diffSec !== null && diffSec <= 0 && !expiredFiredRef.current) {
      expiredFiredRef.current = true;
      onExpire?.();
    }
  }, [mode, diffSec, onExpire]);

  if (diffSec === null) return null;

  const isExpiredOrOver = diffSec <= 0;
  const display = mode === 'dp'
    ? (isExpiredOrOver ? '00:00:00 (Waktu Habis)' : formatHms(diffSec))
    : (isExpiredOrOver ? `+${formatHms(diffSec)} (Lewat)` : formatHms(diffSec));

  const tone = isExpiredOrOver
    ? styles.boxDanger
    : mode === 'dp'
      ? styles.boxWarn
      : styles.boxActive;

  const textTone = isExpiredOrOver
    ? styles.textDanger
    : mode === 'dp'
      ? styles.textWarn
      : styles.textActive;

  return (
    <View style={[styles.box, tone]}>
      <Text style={[styles.label, textTone]}>{label}</Text>
      <Text style={[styles.timer, textTone]}>⏱ {display}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginTop: 8, borderLeftWidth: 3,
  },
  boxWarn: { backgroundColor: '#fff3e0', borderLeftColor: '#e65100' },
  boxActive: { backgroundColor: '#e3f2fd', borderLeftColor: '#1565c0' },
  boxDanger: { backgroundColor: '#ffebee', borderLeftColor: '#c62828' },
  label: { fontSize: 12, fontWeight: '600' },
  timer: { fontSize: 14, fontWeight: 'bold', fontVariant: ['tabular-nums'] },
  textWarn: { color: '#bf360c' },
  textActive: { color: '#0d47a1' },
  textDanger: { color: '#b71c1c' },
});
