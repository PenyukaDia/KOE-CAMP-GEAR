import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'web' ? 'http://localhost:8000/api' : 'http://192.168.1.15:8000/api');

export const BASE_URL = API_URL.replace(/\/api\/?$/, '');

export const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23E6F2EC'/%3E%3Cpath d='M80 220 L165 100 L225 175 L265 130 L320 220 Z' fill='%2381C784'/%3E%3Ccircle cx='275' cy='85' r='24' fill='%23A5D6A7'/%3E%3Ctext x='200' y='262' text-anchor='middle' font-family='sans-serif' font-size='16' font-weight='bold' fill='%230F3D2E'%3EKOE.CAMPGEAR%3C/text%3E%3C/svg%3E";

function buildDefaultQrisSvg() {
  // Deterministic 21x21 QR matrix + 1D barcode strip so QRIS always shows a crisp QR & barcode offline
  const size = 21;
  const cell = 9;
  const ox = 65;
  const oy = 72;
  const inFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  let modules = '';
  // Three QR finder squares
  [[0, 0], [0, size - 7], [size - 7, 0]].forEach(([fr, fc]) => {
    const x = ox + fc * cell;
    const y = oy + fr * cell;
    modules += `<rect x='${x}' y='${y}' width='${7 * cell}' height='${7 * cell}' fill='#111827'/>`;
    modules += `<rect x='${x + cell}' y='${y + cell}' width='${5 * cell}' height='${5 * cell}' fill='#FFFFFF'/>`;
    modules += `<rect x='${x + 2 * cell}' y='${y + 2 * cell}' width='${3 * cell}' height='${3 * cell}' fill='#111827'/>`;
  });

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (inFinder(r, c)) continue;
      if (r === 7 || c === 7) continue;
      const on = ((r * 7 + c * 13 + (r ^ c) * 5) % 11) < 5 || (r === 6 && c % 2 === 0) || (c === 6 && r % 2 === 0);
      if (on) {
        modules += `<rect x='${ox + c * cell}' y='${oy + r * cell}' width='${cell}' height='${cell}' fill='#111827'/>`;
      }
    }
  }

  // 1D Barcode strip below QR matrix
  const widths = [2, 1, 3, 1, 2, 2, 1, 3, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2, 1, 2, 2, 3, 1, 2, 1, 3, 2];
  let bx = 56;
  let bars = '';
  widths.forEach((w, idx) => {
    const bw = w * 2;
    if (idx % 2 === 0) {
      bars += `<rect x='${bx}' y='282' width='${bw}' height='34' fill='#111827'/>`;
    }
    bx += bw + 1.5;
  });

  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='360' viewBox='0 0 320 360'>` +
    `<rect width='320' height='360' rx='16' fill='#FFFFFF' stroke='#CBD5CE' stroke-width='2'/>` +
    `<rect x='0' y='0' width='320' height='54' rx='14' fill='#0F3D2E'/>` +
    `<text x='160' y='26' text-anchor='middle' font-family='sans-serif' font-size='16' font-weight='bold' fill='#FFFFFF'>QRIS · KOE.CAMPGEAR</text>` +
    `<text x='160' y='43' text-anchor='middle' font-family='sans-serif' font-size='10' fill='#D1E7DD'>NMID: ID1026000001234</text>` +
    modules +
    bars +
    `<text x='160' y='330' text-anchor='middle' font-family='monospace' font-size='11' font-weight='bold' fill='#111827'>* KOE-QRIS-2026 *</text>` +
    `<text x='160' y='347' text-anchor='middle' font-family='sans-serif' font-size='10' fill='#4B5563'>GoPay · OVO · DANA · ShopeePay · m-Banking</text>` +
    `</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_QRIS_IMAGE = buildDefaultQrisSvg();

export function resolveImageUrl(url) {
  const clean = typeof url === 'string' ? url.trim() : '';
  if (!clean) return PLACEHOLDER_IMAGE;
  if (/^(https?:|blob:|data:)/i.test(clean)) return clean;
  return `${BASE_URL}${clean.startsWith('/') ? clean : `/${clean}`}`;
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function validateImageFile(file) {
  if (!file) return 'File tidak ditemukan.';
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.includes(mime) || !ALLOWED_IMAGE_EXT.test(file.name || '')) {
    return 'Format foto harus JPG, JPEG, PNG, atau WEBP.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Ukuran foto melebihi batas maksimal 10MB.';
  }
  return null;
}

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Otomatis sisipkan token JWT di setiap request jika user sudah login
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Let the browser/runtime set multipart boundary automatically for FormData uploads
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

export default api;