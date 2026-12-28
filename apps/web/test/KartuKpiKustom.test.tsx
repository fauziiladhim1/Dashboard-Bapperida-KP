import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { CardStyleProvider, type CardStyle } from '@/components/common/GayaKartu';
import { CustomKpiCard } from '@/features/overview/KpiKustom';
import { PrefsProvider } from '@/lib/Preferensi';
import type { CustomKpi, StatRow } from '@/lib/Tipe';
import { LAYERS, mockApi } from './Bantuan';

const kpi = (o: Partial<CustomKpi>): CustomKpi => ({ id: 1, label: 'KPI Uji', layerSlug: 'pju', measure: 'count', sumField: null, byField: null, by2Field: null, chart2: 'line', whereField: null, whereEq: null, unit: null, warn: false, chart: 'auto', sort: 'desc', topN: null, sortOrder: 100, ...o });
const row = (key: string | null, count: number, extra: Partial<StatRow> = {}): StatRow => ({ key, count, lengthKm: 0, areaHa: count * 2, value: count, ...extra });
const BY: Record<string, StatRow[]> = {
  kode: [row('A', 5), row('B', 3), row('C', 0), row(null, 2)],
  tahun: [row('2024', 4), row('2025', 6), row('2026', 5)],
  kondisi: [row('Menyala', 7), row('Mati', 2)],
};
const PJU = LAYERS[4]!; // pju, kelas warna = kondisi

const card = (k: Partial<CustomKpi>, style: CardStyle = {}, tahun?: number) => {
  const calls = mockApi({ 'GET /stats/layers/pju': ({ url }: { url: string }) => {
    const p = new URLSearchParams(url.split('?')[1]);
    return p.get('nogroup') ? [row(null, 9, { value: 4.5 })] : BY[p.get('by') ?? ''] ?? [row(null, 9)];
  } });
  return { calls, ...render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter><CardStyleProvider value={style}>
    <CustomKpiCard k={kpi(k)} layer={PJU} tahun={tahun} to={(s) => `/peta?layer=${s}`} />
  </CardStyleProvider></MemoryRouter></PrefsProvider></QueryClientProvider>) };
};

describe('kartu KPI kustom: bentuk grafik, templat, pembanding tahunan', () => {
  it('kolom terkecil + grafik kedua batang per tahun; naik = buruk untuk KPI peringatan', async () => {
    card({ byField: 'kode', chart: 'column', sort: 'asc', warn: true, by2Field: 'tahun', chart2: 'bar' }, {}, 2025);
    expect(await screen.findByText('Terkecil per Kode')).toBeInTheDocument();
    expect(await screen.findByText('Per tahun')).toBeInTheDocument();
    expect(await screen.findByText(/\+2 \(\+50%\) dibanding 2024/)).toBeInTheDocument();
  });

  it('kolom & tabel urutan bawaan (terbanyak)', async () => {
    const { unmount } = card({ byField: 'kode', chart: 'column' });
    expect(await screen.findByText('Terbanyak per Kode')).toBeInTheDocument();
    unmount();
    card({ byField: 'kode', chart: 'table' });
    expect(await screen.findByText('Terbanyak per Kode')).toBeInTheDocument();
  });

  it('treemap urut abjad + judul legenda dari Tampilan kartu', async () => {
    card({ byField: 'kode', chart: 'treemap', sort: 'label' }, { legend: 'Sebaran {by}' });
    expect(await screen.findByText('Sebaran Kode')).toBeInTheDocument();
  });

  it('templat Grafik Penuh: treemap pola ruang dengan keterangan dari Tampilan kartu', async () => {
    card({ byField: 'kode', chart: 'treemap', unit: 'unit' }, { arrange: 'panorama', sub: '{n} kode, terbesar {kelas}' });
    expect(await screen.findByText('2 kode, terbesar A')).toBeInTheDocument();
  });

  it('tabel rata-rata: angka utama dari query tanpa rincian', async () => {
    const { calls } = card({ byField: 'kode', chart: 'table', measure: 'avg', sumField: 'daya_watt', sort: 'label' });
    expect(await screen.findByText('Per Kode')).toBeInTheDocument();
    expect(calls.some((c) => /agg=avg.*nogroup=1/.test(c.url))).toBe(true);
  });

  it('garis per tahun: angka utama = titik terakhir s.d. tahun global; turun = buruk untuk KPI biasa', async () => {
    card({ byField: 'tahun', chart: 'line' }, {}, 2026);
    expect(await screen.findByText('PJU, 2026')).toBeInTheDocument();
    expect(await screen.findByText(/-1 \(-17%\) dibanding 2025/)).toBeInTheDocument();
  });

  it('garis dengan kunci bukan tahun: angka utama = total, subjudul tanpa titik terakhir abjad, sumbu x memakai label', async () => {
    const { container } = card({ byField: 'kode', chart: 'line' }, {}, 2026);
    await waitFor(() => expect(container.querySelector('polyline')).not.toBeNull());
    // Angka utama = AnimatedNumber (jsdom tetap 0): dicek lewat subjudul. Kode lama menulis "PJU, B" (titik terakhir abjad).
    expect(screen.getByText('PJU')).toBeInTheDocument();
    expect(screen.queryByText(/^PJU, /)).toBeNull();
    expect(container.querySelector('.text-subtle.tabular-nums')).toHaveTextContent(/^Tanpa Kelas.*B$/);
  });

  it('templat Sorotan: grafik kedua garis atau batang', async () => {
    const { unmount } = card({ byField: 'kode', by2Field: 'tahun', chart2: 'line' }, { arrange: 'hero' });
    expect(await screen.findByText('Per tahun')).toBeInTheDocument();
    unmount();
    card({ byField: 'kode', by2Field: 'tahun', chart2: 'bar', warn: true }, { arrange: 'hero' });
    expect(await screen.findByText('Per tahun')).toBeInTheDocument();
  });

  it('templat Donut + Tabel: per kelas warna layer; luas tanpa label Total di tengah; keterangan bawaan/kustom', async () => {
    const { unmount } = card({ byField: 'kondisi' }, { arrange: 'donut' });
    expect(await screen.findByText('2 kelas terluas dari 2 kelas; sisanya digabung di Lainnya')).toBeInTheDocument();
    unmount();
    card({ byField: 'kondisi', measure: 'area_ha', topN: 1 }, { arrange: 'donut', sub: 'Terluas {kelas}' });
    expect(await screen.findByText('Terluas Menyala')).toBeInTheDocument();
  });

  it('donut untuk rata-rata diganti batang; kategori kosong = Tanpa Kelas', async () => {
    card({ byField: 'kode', chart: 'donut', measure: 'max', sumField: 'daya_watt' });
    expect(await screen.findByText('Terbanyak per Kode')).toBeInTheDocument();
  });
});
