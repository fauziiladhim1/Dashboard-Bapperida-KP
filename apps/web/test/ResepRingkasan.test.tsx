import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CustomKpi, Layer } from '@/lib/Tipe';
import { choose, LAYERS, mockApi, renderAt, user } from './Bantuan';

const kpi = (o: Partial<CustomKpi>): CustomKpi => ({ id: 1, label: 'KPI', layerSlug: 'pju', measure: 'count', sumField: null, byField: 'kode', by2Field: null, chart2: 'line', whereField: null, whereEq: null, unit: null, warn: false, chart: 'auto', sort: 'desc', topN: null, sortOrder: 100, ...o });
const BAHAYA: Layer = { ...LAYERS[5]!, sumber: 'InaRISK BNPB', style: { color: '#DC2626', classField: 'jenis_bahaya' }, fields: [{ key: 'jenis_bahaya', label: 'Jenis', type: 'text' }, { key: 'kelas', label: 'Kelas', type: 'text' }] };
const stat = (key: string | null, areaHa: number) => ({ key, count: 1, lengthKm: 0, areaHa, value: areaHa });

const routes = (put: unknown[]) => ({
  'GET /auth/me': { user: user('editor') },
  'GET /layers': [...LAYERS.filter((l) => l.slug !== 'potensi-bencana'), BAHAYA],
  'GET /kpi': [kpi({ id: 1, label: 'PJU donut', sort: 'asc' }), kpi({ id: 2, label: 'PJU penuh', sort: 'label', chart: 'treemap', topN: 3 })],
  // Tata letak tersimpan seperti server: GET mengembalikan PUT terakhir.
  'GET /kpi/layout': () => put.at(-1) ?? { cards: [{ key: 'kpi:1', span: 4, arrange: 'donut' }, { key: 'kpi:2', span: 6, arrange: 'panorama' }, { key: 'trend', span: 12, arrange: 'panorama' }] },
  'PUT /kpi/layout': (r: { body: unknown }) => { put.push(r.body); return r.body; },
  'POST /kpi': (r: { body: object }) => ({ ...kpi({}), ...r.body, id: 9 }),
  'PATCH /kpi/1': (r: { body: object }) => ({ ...kpi({ id: 1 }), ...r.body }),
  'GET /stats/timeseries': [{ tahun: 2025, miskin: 10, jalanKm: 100, jalanRusakKm: 5 }, { tahun: 2026, miskin: 12, jalanKm: 110, jalanRusakKm: 4 }],
  'GET /stats/ruas-jalan': [{ kecamatan: 'Wates', wilayah: 'Wates', tahun: 2026, ruas: 'Ruas X', baik: 1, sedang: 0, rusakRingan: 0, rusakBerat: 0 }],
  'GET /stats/layers/jalan-kabupaten': [],
  'GET /stats/layers/pju': [stat('A', 5), stat('B', 3)],
  'GET /stats/layers/batas-administrasi': [stat('Wates', 1000)],
  'GET /stats/layers/potensi-bencana': ({ url }: { url: string }) => (url.includes('by=tanggal_ambil') ? [stat('2026-03-01', 1), stat(null, 1)] : [stat('Longsor', 50), stat('Banjir', 80)]),
});

describe('Ringkasan: resep kartu bawaan & keterangan', () => {
  it('kartu bawaan diganti KPI dari resepnya (gaya ikut pindah); simpan tanpa ubah ukuran = tata letak tetap; topik tren di mode edit', async () => {
    const put: unknown[] = [];
    mockApi(routes(put));
    renderAt('/');
    // Keterangan bawah kartu bahaya: sumber & tanggal ambil data.
    expect(await screen.findByText(/Sumber: InaRISK BNPB, diambil/, {}, { timeout: 10000 })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit Ringkasan' }));
    // Topik tren diganti saat mengedit = tersimpan di tata letak.
    await choose('Analisis', 'Ruas Jalan');
    await waitFor(() => expect(put.at(-1)).toMatchObject({ cards: expect.arrayContaining([expect.objectContaining({ key: 'trend', topic: 'jalan' })]) }));

    // Tampilan kartu bawaan: Batal tanpa simpan; Simpan = judul baru di tata letak.
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Titik Penerangan Jalan Umum' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Titik Penerangan Jalan Umum' }));
    const title = await screen.findByLabelText('Judul Kartu');
    await userEvent.clear(title);
    await userEvent.type(title, 'Lampu Jalan');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(put.at(-1)).toMatchObject({ cards: expect.arrayContaining([expect.objectContaining({ key: 'pju', title: 'Lampu Jalan' })]) }));

    // KPI kustom tanpa perubahan ukuran/penempatan: tata letak tidak disimpan ulang.
    const before = put.length;
    await userEvent.click(screen.getByRole('button', { name: 'Ubah PJU donut' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah Data, Grafik & Tata Letak' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(put.length).toBe(before);

    // Kartu bawaan PJU: Tampilan -> resep -> KPI baru menggantikan posisinya; kartu bawaan disembunyikan.
    await userEvent.click(screen.getByRole('button', { name: 'Ubah Titik Penerangan Jalan Umum' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ubah Data, Grafik & Tata Letak' }));
    expect(await screen.findByText(/Kartu bawaan akan diganti KPI kustom/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(put.at(-1)).toMatchObject({ cards: expect.arrayContaining([
      expect.objectContaining({ key: 'kpi:9', hidden: false, title: 'Lampu Jalan' }), expect.objectContaining({ key: 'pju', hidden: true }),
    ]) }));
  }, 90_000);
});
