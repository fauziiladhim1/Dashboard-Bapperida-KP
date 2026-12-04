import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { prioritas } from '@/features/prioritas/PrioritasPage';
import { LAYERS, mockApi, renderAt, user } from './utils';

const TS = [
  { tahun: 2024, kecamatan: 'Wates', miskin: 100, jalanKm: 10, jalanRusakKm: 5 },
  { tahun: 2025, kecamatan: 'Wates', miskin: 300, jalanKm: 0, jalanRusakKm: 0 },
  { tahun: 2025, kecamatan: 'Sentolo', miskin: 100, jalanKm: 10, jalanRusakKm: 1 },
  { tahun: 2026, kecamatan: 'Sentolo', miskin: 900, jalanKm: 0, jalanRusakKm: 0 },
];
const row = (kecamatan: string, key: string | null, count: number) => ({ kecamatan, key, count, lengthKm: 0, areaHa: 0 });
const TINGGI = [row('Wates', 'Banjir', 4), row('Wates', 'Multi-Bahaya', 9), row('Sentolo', 'Banjir', 1)];
const KAL = [row('Wates', null, 2), row('Sentolo', null, 2), row('Temon', null, 0)];

describe('prioritas()', () => {
  it('memakai tahun berdata terakhir <= tahun, mengecualikan bahaya gabungan, dan menormalisasi min–max', () => {
    const [a, b, c] = prioritas(TS, TINGGI, KAL, 2025, 'Multi-Bahaya');
    expect(a).toMatchObject({ kecamatan: 'Wates', miskin: { v: 300, tahun: 2025, n: 1 }, jalan: { v: 50, tahun: 2024, n: 1 }, bahaya: { v: 2, n: 1 }, skor: 100 });
    expect(b).toMatchObject({ kecamatan: 'Sentolo', miskin: { v: 100, n: 0 }, jalan: { v: 10, n: 0 }, skor: 0 });
    // Tanpa data apa pun: skor 0, semua indikator kosong.
    expect(c).toEqual({ kecamatan: 'Temon', miskin: null, jalan: null, bahaya: null, skor: 0 });
    // Tanpa tahun: data terbaru dipakai; nilai sama semua -> normalisasi 0.
    expect(prioritas(TS, [], [row('Sentolo', null, 1)], undefined, '')[0]).toMatchObject({ miskin: { v: 900, tahun: 2026, n: 0 }, bahaya: { v: 0 } });
  });
});

describe('Halaman Prioritas Wilayah', () => {
  it('menampilkan peringkat dengan tautan ke ringkasan kecamatan', async () => {
    mockApi({
      'GET /auth/me': { user: user('viewer') }, 'GET /layers': LAYERS, 'GET /stats/timeseries': [{ tahun: 2025, miskin: 1 }],
      'GET /stats/timeseries/kecamatan': TS, 'GET /stats/layers/potensi-bencana/kecamatan': TINGGI, 'GET /stats/layers/batas-administrasi/kecamatan': [...KAL, row('Kokap', null, 0)],
    });
    renderAt('/prioritas');
    const link = await screen.findByRole('link', { name: 'Buka ringkasan Kecamatan Wates' });
    expect(link.getAttribute('href')).toBe('/?kec=Wates&tahun=2026');
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]!).getByText('Wates')).toBeTruthy();
    expect(within(rows[3]!).getAllByText('—')).toHaveLength(3);
  });

  it('tanpa tahun berdata & pengaturan belum ada: tautan tanpa tahun; data tertunda = memuat', async () => {
    const never = () => new Promise(() => undefined);
    mockApi({
      'GET /auth/me': { user: user('viewer') }, 'GET /layers': [], 'GET /stats/timeseries': [], 'GET /settings': never,
      'GET /stats/timeseries/kecamatan': [], 'GET /stats/layers/potensi-bencana/kecamatan': [], 'GET /stats/layers/batas-administrasi/kecamatan': KAL,
    });
    renderAt('/prioritas');
    expect((await screen.findByRole('link', { name: 'Buka ringkasan Kecamatan Wates' })).getAttribute('href')).toBe('/?kec=Wates');
  });

  it('data tertunda: pesan memuat', async () => {
    mockApi({ 'GET /auth/me': { user: user('viewer') }, 'GET /layers': [], 'GET /stats/timeseries': [], 'GET /stats/timeseries/kecamatan': () => new Promise(() => undefined) });
    renderAt('/prioritas');
    expect(await screen.findByText('Memuat…')).toBeTruthy();
  });

  it('kosong: belum ada data', async () => {
    mockApi({
      'GET /auth/me': { user: user('viewer') }, 'GET /layers': [], 'GET /stats/timeseries': [],
      'GET /stats/timeseries/kecamatan': [], 'GET /stats/layers/potensi-bencana/kecamatan': [], 'GET /stats/layers/batas-administrasi/kecamatan': [],
    });
    renderAt('/prioritas');
    expect(await screen.findByText('Belum ada data wilayah.')).toBeTruthy();
  });
});
