import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { bahayaUtama, kabRingkas, konsentrasi, profil } from '@/features/peta/Kawasan';
import { FeaturePopup } from '@/features/peta/HalamanPeta';
import { PrefsProvider } from '@/lib/Preferensi';
import type { KawasanKab, KawasanProps } from '@/lib/Tipe';
import { LAYERS, mockApi, reply, user } from './Bantuan';

const KAB: KawasanKab = {
  luasHa: 1000, tidakSesuai: 10,
  tutupan: { 'Permukiman dan Tempat Kegiatan': 100, Sawah: 400, Hutan: 500 },
  tinggi: { Banjir: 100, 'Multi-Bahaya': 200 },
  fasilitas: { Pendidikan: 20, Kesehatan: 10, PJU: 5 },
  jalan: { 'jalan-kabupaten': 30 },
};
const kw = (id: number, nama: string, grup: KawasanProps['grup'], p: Partial<KawasanProps> = {}): KawasanProps => ({
  id, nama, grup, zona: null, pola: null, luasHa: 100, tutupan: {}, tidakSesuai: null, polaHa: null, tinggi: {}, kalurahan: [], fasilitas: {}, jalan: {}, ...p,
});
// Alpha: permukiman 50% (LQ 5), banjir 40%, kalurahan berdata miskin 2026; Beta: tanpa data apa pun; Gamma: geosite kecil.
const ALPHA = kw(1, 'Alpha', 'kawasan-strategis', {
  zona: 'Zona A', pola: 'Kawasan Peruntukan Permukiman', luasHa: 120, tidakSesuai: 25,
  tutupan: { 'Permukiman dan Tempat Kegiatan': 50, Sawah: 50 }, tinggi: { Banjir: 40, 'Multi-Bahaya': 60 },
  kalurahan: [{ kalurahan: 'Wates', kecamatan: 'Wates', ha: 80, pctKal: 40, miskin: { 2025: 10, 2026: 12 } }, { kalurahan: 'Giri', kecamatan: 'Wates', ha: 20, pctKal: 5, miskin: {} }],
  fasilitas: { Kesehatan: 2, Pendidikan: 3 }, jalan: { 'jalan-kabupaten': 4 },
});
const BETA = kw(2, 'Beta', 'aerotropolis');
const GAMMA = kw(3, 'Gamma', 'geopark', { luasHa: 2, tutupan: { Hutan: 2, Tambak: 0.5 }, kalurahan: [{ kalurahan: 'Jatimulyo', kecamatan: 'Girimulyo', ha: 2, pctKal: 0.1, miskin: {} }] });
const sq = (i: number) => ({ type: 'Polygon', coordinates: [[[110 + i, -7.9], [110.1 + i, -7.9], [110.1 + i, -7.8], [110 + i, -7.9]]] });
const data = (kab: KawasanKab = KAB, ks = [ALPHA, BETA, GAMMA]) => ({ kabupaten: kab, kawasan: { type: 'FeatureCollection', features: ks.map((p, i) => ({ type: 'Feature', properties: p, geometry: sq(i) })) }, sumber: ['geopark', 'aerotropolis', 'batas-administrasi'] });

describe('profil kawasan', () => {
  it('pangsa, LQ, % bahaya per luas di kabupaten, kerapatan, pembanding kabupaten', () => {
    const p = profil(ALPHA, KAB);
    expect(p.inHa).toBe(100);
    expect(p.tutupan[0]).toMatchObject({ kelas: 'Permukiman dan Tempat Kegiatan', pct: 50, lq: 5 });
    expect([p.permukiman, p.multi, p.kerapatan, p.kabKerapatan]).toEqual([50, 60, 4, 3]);
    expect(p.bahaya.map((b) => [b.jenis, b.pct, b.kabPct])).toEqual([['Multi-Bahaya', 60, 20], ['Banjir', 40, 10]]);
    expect(p.fasilitas.map((f) => [f.jenis, f.n, f.per1000])).toEqual([['Pendidikan', 3, 30], ['Kesehatan', 2, 20], ['PJU', 0, 0]]);
    expect(konsentrasi(p)).toMatchObject({ kelas: 'Permukiman dan Tempat Kegiatan' });
    expect(bahayaUtama(p)).toMatchObject({ jenis: 'Banjir' });
    // Tanpa irisan kabupaten / kelas tak ada di kabupaten: pembagi nol = 0, LQ null.
    const kosong = profil(kw(9, 'X', 'geopark', { tutupan: { Tambak: 1 }, tinggi: { 'Multi-Bahaya': 1, Tsunami: 1 } }), KAB);
    expect([kosong.inHa, kosong.kerapatan, kosong.tutupan[0]!.lq, kosong.bahaya[0]!.pct]).toEqual([0, 0, null, 0]);
    expect([konsentrasi(kosong), bahayaUtama(kosong), kosong.permukiman]).toEqual([null, null, 0]);
    expect(kabRingkas({ luasHa: 0, tidakSesuai: null, tutupan: {}, tinggi: {}, fasilitas: {}, jalan: {} })).toEqual({ permukiman: 0, multi: 0, kerapatan: 0 });
  });
});

describe('Temuan kawasan di popup peta', () => {
  const popup = (slug: string, id: string, kawasan: unknown = data()) => {
    mockApi({ 'GET /auth/me': { user: user('viewer') }, 'GET /stats/kawasan': kawasan,
      [`GET /features/${id}`]: { type: 'Feature', id, media: [], properties: { nama: 'X' }, geometry: { type: 'Polygon', coordinates: [] } } });
    const layer = { ...LAYERS[0]!, slug, name: 'Kawasan' };
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
      <FeaturePopup selected={{ id, layer, lng: 110, lat: -7.8 }} onClose={vi.fn()} />
    </MemoryRouter></PrefsProvider></QueryClientProvider>);
  };

  it('kawasan strategis: pola ruang, LQ, bahaya dibanding kabupaten', async () => {
    popup('kawasan-strategis', '1');
    const s = await screen.findByRole('region', { name: 'Temuan overlay kawasan' });
    expect(await screen.findByText('25% luas penggunaan lahan di kawasan ini tidak sesuai pola ruang (kabupaten: 10%).')).toBeInTheDocument();
    expect(s).toHaveTextContent('Tutupan Permukiman dan Tempat Kegiatan paling terkonsentrasi di sini: 50% luas kawasan, LQ 5 terhadap kabupaten.');
    expect(s).toHaveTextContent('Bahaya tinggi terluas: Banjir, 40% luas kawasan (kabupaten: 10%).');
  });

  it('kabupaten tanpa angka pola ruang & tutupan sebaran rata: pembanding t.a., tanpa konsentrasi', async () => {
    const rata = kw(1, 'Rata', 'kawasan-strategis', { tidakSesuai: 5, tutupan: { 'Permukiman dan Tempat Kegiatan': 10, Sawah: 40, Hutan: 50 } });
    popup('kawasan-strategis', '1', data({ ...KAB, tidakSesuai: null }, [rata]));
    expect(await screen.findByText('5% luas penggunaan lahan di kawasan ini tidak sesuai pola ruang (kabupaten: Tidak ada data).')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Temuan overlay kawasan' })).toHaveTextContent(/^.*Komposisi tutupan lahan tidak jauh berbeda dari rata-rata kabupaten/);
  });

  it('geosite: catatan ketelitian angka', async () => {
    popup('geopark', '3');
    expect(await screen.findByText(/^Geosite hanya beberapa hektare/)).toBeInTheDocument();
  });

  it('bukan layer kawasan: bagian temuan tidak tampil', async () => {
    popup('jalan-kabupaten', '1');
    expect(await screen.findByText('X')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Temuan overlay kawasan' })).not.toBeInTheDocument();
  });

  it('API galat: bagian temuan hilang', async () => {
    popup('aerotropolis', '2', reply(500, { error: 'x' }));
    expect(await screen.findByText('X')).toBeInTheDocument();
    // Kueri dicoba ulang sekali sebelum galat; sesudahnya bagian temuan dibuang, popup atribut tetap.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Temuan overlay kawasan' })).not.toBeInTheDocument(), { timeout: 5000 });
  });
});
