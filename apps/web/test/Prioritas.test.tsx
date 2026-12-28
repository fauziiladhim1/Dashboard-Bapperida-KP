import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cutOf, quantiles, classOf, indikator, klassen, lisa, moran, PRESETS, quadrant, skor, spasial, type Prio } from '@/features/prioritas/Perhitungan';
import type { KalProps } from '@/lib/Tipe';
import { modeKec } from '@/features/prioritas/KomponenBersama';
import { choose, LAYERS, mockApi, renderAt, SETTINGS, user } from './Bantuan';
import { fakeMap, mapState } from './TiruanPeta';

const ATURAN = SETTINGS.prioritas;

const kal = (kalurahan: string, kecamatan: string, p: Partial<KalProps>): KalProps =>
  ({ kalurahan, kecamatan, luasHa: 100, miskin: {}, tinggi: {}, jalanKm: 0, rusakKm: 0, kumuhHa: 0, tetangga: [], faskesKm: null, sekolahKm: null, permukimanHa: 0, tidakSesuai: null, fasilitas: {}, ...p });
// Alpha: miskin naik 50%, jalan 50% rusak, bahaya 0,5 (Multi-Bahaya = gabungan, diabaikan), kumuh 2 ha; 2024 tidak sebanding.
// Beta turun 10%; Gamma naik 50%, ruas < 1 km (tanpa data jalan); Delta tanpa luas & data; Eps tahun dasar 0 (tanpa tren).
const KAL = [
  kal('Alpha', 'K1', { miskin: { 2024: 5, 2025: 100, 2026: 150 }, tinggi: { Banjir: 50, 'Multi-Bahaya': 90 }, jalanKm: 10, rusakKm: 5, kumuhHa: 2, tetangga: ['Beta', 'Gamma'], faskesKm: 1, sekolahKm: 0.4, tidakSesuai: 12.5, fasilitas: { Kesehatan: 1 } }),
  kal('Beta', 'K1', { miskin: { 2025: 100, 2026: 90 }, tinggi: { Banjir: 40 }, jalanKm: 10, rusakKm: 0, tetangga: ['Alpha', 'Gamma'], faskesKm: 3 }),
  kal('Gamma', 'K2', { miskin: { 2025: 20, 2026: 30 }, tinggi: { Banjir: 60 }, jalanKm: 0.5, rusakKm: 0.5, tetangga: ['Alpha', 'Beta', 'Delta', 'Luar'] }),
  kal('Delta', 'K2', { luasHa: 0, tetangga: ['Gamma'] }),
  kal('Eps', 'K3', { luasHa: 50, miskin: { 2025: 0, 2026: 10 } }),
];
const square = (i: number) => ({ type: 'Polygon', coordinates: [[[110 + i, -7.9], [110.1 + i, -7.9], [110.1 + i, -7.8], [110 + i, -7.9]]] });
const fc = (rows: KalProps[]) => ({ type: 'FeatureCollection', sumber: ['batas-administrasi', 'jalan-kabupaten', 'penggunaan-lahan'], features: rows.map((p, i) => ({ type: 'Feature', properties: p, geometry: square(i) })) });

describe('indikator(), skor(), klassen(), lisa()', () => {
  it('tahun berdata terakhir, tren hanya dari tahun sebanding, jalan minimal 1 km, bahaya per luas tanpa gabungan', () => {
    const rows = indikator(KAL, 2026, 'Multi-Bahaya', ATURAN);
    expect(rows[0]).toMatchObject({ miskin: { v: 150, tahun: 2026, n: 1 }, tren: { dari: 2025, ke: 2026, a: 100, b: 150, pct: 50 }, jalan: { v: 50, n: 1 }, bahaya: { v: 0.5 } });
    expect(rows[2]).toMatchObject({ jalan: null, bahaya: { v: 0.6, n: 1 } });
    expect(rows[3]).toMatchObject({ miskin: null, tren: null, jalan: null, bahaya: null, akses: null });
    expect([rows[0]!.akses, rows[1]!.akses]).toEqual([{ v: 1, n: 0 }, { v: 3, n: 1 }]);
    expect(quantiles([5, 1, 4, 2, 3, 6])).toEqual([2, 3, 4, 5]);
    // Ambang masalah: rata-rata + 1 SD populasi; kosong = tanpa ambang; seragam = tak ada yang melewati.
    expect(cutOf([2, 4, 4, 4, 5, 5, 7, 9])).toBe(7);
    expect(cutOf([])).toBeUndefined();
    expect(cutOf([3, 3])).toBe(3);
    expect(rows[4]).toMatchObject({ miskin: { v: 10 }, tren: null, bahaya: { v: 0 } });
    // 2025: tahun sebelumnya 2024 tidak sebanding, tanpa tren; tanpa tahun = data terbaru; nilai sama semua -> n 0.
    expect(indikator(KAL, 2025, '', ATURAN)[0]).toMatchObject({ miskin: { v: 100, tahun: 2025 }, tren: null, bahaya: { v: 1.4 } });
    expect(indikator([KAL[1]!], undefined, '', ATURAN)[0]).toMatchObject({ miskin: { v: 90, n: 0 } });
    // Aturan data dari pengaturan DB, bukan konstanta: tahun sebanding 2026 = tanpa tren, ruas minimum 0,4 km = Gamma berdata.
    expect(indikator(KAL, 2026, '', { miskinSebanding: 2026, minJalanKm: 0.4 }).map((r) => [r.tren, r.jalan?.v ?? null])).toMatchObject([[null, 50], [null, 0], [null, 100], [null, null], [null, null]]);

    const s = skor(rows, PRESETS.seimbang);
    expect(s.map((r) => [r.kalurahan, r.rank, Math.round(r.skor)])).toEqual([['Alpha', 1, 71], ['Gamma', 2, 57], ['Beta', 3, 56], ['Delta', 4, 0], ['Eps', 5, 0]]);
    expect(skor(rows, PRESETS.kemiskinan).map((r) => r.kalurahan).slice(0, 3)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect([classOf(0), classOf(59), classOf(100)]).toEqual(['#fef0d9', '#fc8d59', '#b30000']);

    // Klassen: rata-rata jiwa miskin 90, laju kabupaten 270/220 - 1 = +22,7%.
    const k = klassen(rows);
    expect([k.avg, Math.round(k.kab * 10) / 10]).toEqual([90, 22.7]);
    expect(Object.fromEntries(k.q)).toEqual({ Alpha: 1, Beta: 4, Gamma: 2 });
    expect([quadrant(2, 2, 1, 1), quadrant(0, 2, 1, 1), quadrant(0, 0, 1, 1), quadrant(2, 0, 1, 1)]).toEqual([1, 2, 3, 4]);
  });

  it('LISA: klaster tinggi/rendah dan pencilan nyata, tanpa tetangga atau tanpa variasi = tidak signifikan', () => {
    const node = (kalurahan: string, s: number, tetangga: string[]) => ({ kalurahan, skor: s, tetangga }) as unknown as Prio;
    const H = Array.from({ length: 10 }, (_, i) => `H${i}`);
    const L = Array.from({ length: 20 }, (_, i) => `L${i}`);
    const rows = [
      ...H.map((k) => node(k, 100, [...H.filter((x) => x !== k), ...(k === 'H0' ? ['Y'] : [])])),
      ...L.map((k) => node(k, 0, [...L.filter((x) => x !== k), ...(k === 'L0' ? ['X'] : [])])),
      node('X', 100, L.slice(0, 12)), node('Y', 0, H.slice(0, 9)), node('Z', 50, []),
    ];
    const r = lisa(rows);
    expect(['H1', 'L1', 'X', 'Y', 'Z'].map((k) => r.get(k)!.c)).toEqual(['HH', 'LL', 'HL', 'LH', 'ns']);
    expect(r.get('H1')!.p).toBeLessThan(0.05);
    expect(r.get('Z')!.p).toBe(1);
    expect(lisa([node('A', 5, ['B']), node('B', 5, ['A'])]).get('A')).toEqual({ c: 'ns', p: 1 });
  });
});

const routes = (data: unknown = fc(KAL), extra: Record<string, unknown> = {}) => ({
  'GET /auth/me': { user: user('viewer') }, 'GET /layers': LAYERS,
  'GET /stats/timeseries': [{ tahun: 2025, miskin: 1 }, { tahun: 2026, miskin: 1 }], 'GET /stats/prioritas': data, 'GET /stats/kecamatan': ['K1', 'K2', 'K3'], ...extra,
});
const csvOf = async (create: ReturnType<typeof vi.spyOn>) => (create.mock.calls[0]![0] as Blob).text();

describe('moran()', () => {
  it('Moran I: mengelompok, berselang-seling, acak; kurang data / tanpa variasi / tanpa tetangga = null', () => {
    const line = (vs: (number | null)[]) => vs.map((v, i) => ({ kalurahan: `K${i}`, tetangga: [i - 1, i + 1].filter((j) => j >= 0 && j < vs.length).map((j) => `K${j}`), v }));
    const cl = moran(line([1, 1, 1, 1, 1, 9, 9, 9, 9, 9]))!;
    expect(cl.I).toBeGreaterThan(0.5);
    expect(cl.p).toBeLessThan(0.05);
    expect(cl.e).toBeCloseTo(-1 / 9, 10);
    const ds = moran(line([1, 9, 1, 9, 1, 9, 1, 9, 1, 9]))!;
    expect(ds.I).toBeLessThan(-0.5);
    expect(ds.p).toBeLessThan(0.05);
    expect(moran(line([1, 5, 2, 4, 3]))!.p).toBeGreaterThan(0.05);
    expect(moran(line([1, 2, null]))).toBeNull();
    expect(moran(line([3, 3, 3, 3]))).toBeNull();
    expect(moran([1, 2, 3].map((v, i) => ({ kalurahan: `K${i}`, tetangga: [], v })))).toBeNull();
  });

});

describe('Halaman Pengembangan Wilayah', () => {
  afterEach(() => vi.restoreAllMocks());
  const view = () => screen.getByRole('button', { name: /Tampilan peta/ });
  const pola = () => document.getElementById('prio-pola')!;
  const names = () => screen.getAllByRole('button', { name: /^Pilih Kalurahan / }).map((b) => b.getAttribute('aria-label')!.split(',')[0]!.replace('Pilih Kalurahan ', ''));
  // Kartu kondisi wilayah = dt pertama dengan label itu (rincian teknis metodologi memakai label yang sama).
  const dd = (label: string) => screen.getAllByText(label, { selector: 'dt' })[0]!.nextSibling;
  // Kartu KPI hasil analisis (kartu Ringkasan): dicari lewat tombol judulnya ("Petakan …" atau "Lihat …").

  it('hasil analisis + pintasannya, profil, tampilan peta, bobot setara, pilih dari daftar & peta, CSV', async () => {
    mockApi(routes());
    renderAt('/prioritas?tahun=2026');
    expect(await screen.findByRole('heading', { name: 'Alpha', level: 2 })).toBeInTheDocument();
    // Tiga tab (peta & profil bawaan); tabel rinci & metode di halaman sendiri, tahun ikut di tautannya.
    expect(screen.getAllByRole('tab').map((e) => e.textContent)).toEqual(['Peta', 'Permasalahan', 'Pola spasial']);
    expect(screen.getByRole('link', { name: 'Data dan metode' })).toHaveAttribute('href', '/prioritas/metode?tahun=2026');
    expect(screen.getByText('Kecamatan K1, peringkat 1 dari 5')).toBeInTheDocument();
    expect(screen.getByText(/^Uji kepekaan bobot: peringkat (tetap 1|1–\d)/)).toBeInTheDocument();
    expect(screen.getByText('100 jiwa (2025) menjadi 150 jiwa (2026), +50%. Laju kabupaten +22,7%.')).toBeInTheDocument();
    expect(screen.getAllByText('Kawasan kumuh', { selector: 'dt' }).at(-1)!.nextSibling).toHaveTextContent('2 ha');
    expect(dd('Faskes')).toHaveTextContent('1');
    expect(dd('Tidak sesuai pola ruang')).toHaveTextContent('12,5%');
    expect(screen.getByTitle(/^p = \d,\d{3}$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buka ringkasan Kecamatan K1' })).toHaveAttribute('href', '/?kec=K1&tahun=2026');
    expect(screen.getByRole('link', { name: 'Lihat di peta' })).toHaveAttribute('href', '/peta?kec=K1&tahun=2026');
    // Tanpa kartu angka di atas peta: hasil analisis dibaca dari peta, profil, dan tabel.
    expect(screen.queryByRole('button', { name: /^Petakan / })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Temuan utama' })).not.toBeInTheDocument();
    expect(document.getElementById('prio-pola')).not.toBeInTheDocument();

    // Tampilan peta: legenda berganti dan menghitung kalurahan per kelas.
    await choose(/Tampilan peta/, 'Skor');
    expect(within(document.getElementById('prio-peta')!).getByText('Skor prioritas')).toBeInTheDocument();
    await choose(/Tampilan peta/, 'Klassen');
    expect(screen.getByText('Tipologi Klassen kemiskinan 2025 ke 2026')).toBeInTheDocument();
    await choose(/Tampilan peta/, 'Klaster');
    expect(screen.getByText('Klaster skor (LISA, p ≤ 0,05)')).toBeInTheDocument();
    expect(screen.getAllByText('Tidak signifikan').length).toBeGreaterThan(0);
    await choose(/Tampilan peta/, 'Tidak sesuai pola ruang');
    expect(screen.getByText('Tidak sesuai pola ruang, kelas kuantil')).toBeInTheDocument();
    expect(screen.getAllByText('≤ 12,5%').length).toBe(1);
    await choose(/Tampilan peta/, 'Jarak ke faskes');
    expect(screen.getAllByText('> 1 km').length).toBeGreaterThan(0);
    await choose(/Tampilan peta/, 'Skor');

    // Bobot setara saja (baca saja), dengan dasarnya; tanpa pemilih skenario.
    expect(screen.getByText(/^Keempat indikator berbobot setara\. Bobot setara adalah baku/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Skenario bobot/ })).not.toBeInTheDocument();
    // Tanpa slider: opasitas tetap dan bobot bebas tidak disediakan.
    expect(screen.queryAllByRole('slider')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'geo:Beta' }));
    expect(screen.getByRole('heading', { name: 'Beta', level: 2 })).toBeInTheDocument();
    expect(screen.getByText(/^Kecamatan K1, peringkat [2-5] dari 5$/)).toBeInTheDocument();
    expect(screen.getAllByText('IV Membaik').length).toBeGreaterThan(0);

    // Peta: klik kalurahan tanpa data apa pun; arahkan kursor = keterangan singkat.
    await userEvent.click(screen.getByRole('button', { name: 'geo:Delta' }));
    expect(screen.getByRole('heading', { name: 'Delta', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Tidak ada data dua tahun yang sebanding')).toBeInTheDocument();
    expect(screen.getByText('Tidak ada indikator yang lebih dari satu simpangan baku di atas rata-rata.')).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'geo:Gamma' }));
    expect(screen.getByText(/^Kecamatan K2, skor \d+, peringkat \d$/)).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByRole('button', { name: 'geo:Gamma' }));
    expect(screen.queryByText(/Kecamatan K2, skor/)).not.toBeInTheDocument();

    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    await userEvent.click(screen.getByRole('button', { name: 'Unduh CSV' }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('prioritas-kalurahan-2026.csv');
    const lines = (await csvOf(create)).split('\n');
    expect(lines[0]).toMatch(/^No,/);
    expect(lines[1]).toMatch(/^1,Alpha,K1,150,50,50,0\.5,1,0\.4,12\.5,2,\d+,I,ns,2,25,25,25,25$/);
    expect(lines[4]).toBe('4,Delta,K2,,,,,,,,0,0,,ns,0,25,25,25,25');
  }, 60000); // ponytail: tes integrasi terpanjang; worker paralel melambatkannya >30 dtk

  it('tipologi Klassen: titik sebar memilih kalurahan, legenda kuadran berisi jumlah (tanpa daftar nama ganda)', async () => {
    mockApi(routes());
    renderAt('/prioritas?tab=pola');
    // Memilih titik membuka tab peta & profil kalurahan itu.
    await userEvent.click(await screen.findByRole('button', { name: 'Gamma, II Rawan meningkat' }));
    expect(screen.getByRole('heading', { name: 'Gamma', level: 2 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Pola spasial' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Alpha, I Kantong kemiskinan' }), { key: 'Enter' });
    expect(screen.getByRole('heading', { name: 'Alpha', level: 2 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Pola spasial' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Beta, IV Membaik' }), { key: 'Tab' });
    expect(screen.getByRole('tab', { name: 'Pola spasial' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('region', { name: 'II Rawan meningkat' })).not.toBeInTheDocument();
    expect(screen.getAllByText('II Rawan meningkat').find((e) => e.closest('li'))!.closest('li')).toHaveTextContent(/^II Rawan meningkat\d+ kalurahanJiwa miskin di bawah rata-rata, tetapi perubahannya lebih buruk dari laju kabupaten: cegah sejak dini\.$/);
  });

  it('data wilayah: urutkan per kolom (kosong di bawah), cari nama, saring kecamatan', async () => {
    mockApi(routes());
    renderAt('/prioritas/metode');
    await screen.findByRole('button', { name: /Pilih Kalurahan Alpha/ });
    expect(screen.getByRole('heading', { name: 'Data dan Metode Pengembangan Wilayah', level: 1 })).toBeInTheDocument();
    expect(names()).toEqual(['Alpha', 'Gamma', 'Beta', 'Delta', 'Eps']);
    const miskin = within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Jiwa miskin/ });
    await userEvent.click(miskin);
    expect(miskin).toHaveAttribute('aria-sort', 'descending');
    expect(names().at(-1)).toBe('Delta');
    expect(names()[0]).toBe('Alpha');
    await userEvent.click(miskin);
    expect(miskin).toHaveAttribute('aria-sort', 'ascending');
    expect(names().at(-1)).toBe('Delta');
    await userEvent.click(within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Kalurahan/ }));
    expect(names()).toEqual(['Alpha', 'Beta', 'Delta', 'Eps', 'Gamma']);
    await userEvent.click(within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Kalurahan/ }));
    expect(names()[0]).toBe('Gamma');
    await userEvent.click(within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Jumlah masalah/ }));
    expect(names()[0]).toBe('Alpha');
    // Nilai kosong (Gamma, Delta, Eps tanpa data jalan) tetap di bawah.
    await userEvent.click(within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Jalan tidak mantap/ }));
    expect(names().slice(-3).sort()).toEqual(['Delta', 'Eps', 'Gamma']);
    await userEvent.click(within(screen.getByRole('grid', { name: 'Daftar kalurahan' })).getByRole('columnheader', { name: /^Skor/ }));
    expect(names()[0]).toBe('Alpha');
    expect(screen.getAllByText('t.a.').length).toBeGreaterThan(0);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Cari kalurahan' }), 'gam');
    expect(names()).toEqual(['Gamma']);
    expect(screen.getByText('1 dari 5 kalurahan')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Cari kalurahan' }), 'zz');
    expect(screen.getByText('Tidak ada kalurahan yang cocok.')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Cari kalurahan' }));

    await choose(/Filter Kecamatan/, 'K2');
    expect(names()).toEqual(['Gamma', 'Delta']);
    await choose(/Filter Kecamatan/, 'Semua Kecamatan');
    expect(names()).toHaveLength(5);
    // Memilih kalurahan membuka profilnya di halaman utama.
    await userEvent.click(screen.getByRole('button', { name: /^Pilih Kalurahan Gamma,/ }));
    expect(await screen.findByRole('heading', { name: 'Gamma', level: 2 })).toBeInTheDocument();
  });

  it('rekap kecamatan: klik = saring daftar, klik lagi = lepas', async () => {
    mockApi(routes());
    renderAt('/prioritas/metode');
    const k2 = () => screen.getByRole('button', { name: /^Kecamatan K2: rata-rata skor/ });
    await userEvent.click(await screen.findByRole('button', { name: /^Kecamatan K2: rata-rata skor/ }));
    expect(k2()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 dari 5 kalurahan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pilih Kalurahan Alpha/ })).not.toBeInTheDocument();
    await userEvent.click(k2());
    expect(k2()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('5 dari 5 kalurahan')).toBeInTheDocument();
  });

  it('tautan ?kal= & ?kec= membuka profil; banding lewat kotak centang, maksimal 4', async () => {
    mockApi(routes(fc([...KAL, kal('Zeta', 'K3', {}), kal('Eta', 'K3', {})])));
    const first = renderAt('/prioritas?kal=Beta&kec=K1');
    expect(await screen.findByRole('heading', { name: 'Beta', level: 2 })).toBeInTheDocument();
    first.unmount();
    renderAt('/prioritas/metode?kec=K1');
    expect(await screen.findByText('2 dari 7 kalurahan')).toBeInTheDocument();
    await choose(/Filter Kecamatan/, 'Semua Kecamatan');
    expect(screen.queryByRole('heading', { name: 'Banding kalurahan' })).not.toBeInTheDocument();
    for (const name of ['Beta', 'Alpha', 'Gamma', 'Delta']) await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^Bandingkan ${name}\\b`) }));
    await userEvent.click(screen.getByRole('checkbox', { name: /^Bandingkan Eps\b/ }));
    expect(screen.getByRole('checkbox', { name: /^Bandingkan Beta\b/ })).not.toBeChecked();
    // Maksimal 4: Beta (paling awal) tergeser; Eps lepas lewat kotak centang.
    await userEvent.click(screen.getByRole('checkbox', { name: /^Bandingkan Eps\b/ }));
    const table = screen.getByRole('heading', { name: 'Banding kalurahan' }).closest('.card')!.querySelector('table')!;
    expect(table.querySelectorAll('thead th')).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'Hapus Beta dari banding' })).not.toBeInTheDocument();
    expect(table).toHaveTextContent('Tidak ada data');
    for (const name of ['Gamma', 'Delta']) await userEvent.click(screen.getByRole('button', { name: `Hapus ${name} dari banding` }));
    expect(screen.getByRole('checkbox', { name: /^Bandingkan Gamma\b/ })).not.toBeChecked();
    await userEvent.click(within(table).getByRole('button', { name: 'Alpha' }));
    expect(await screen.findByRole('heading', { name: 'Alpha', level: 2 })).toBeInTheDocument();
  });

  it('bobot sesuai rujukan: hanya setara (baku), tanpa pemilih skenario & bobot bebas', async () => {
    mockApi(routes());
    renderAt('/prioritas');
    await screen.findByRole('heading', { name: 'Alpha', level: 2 });
    const bobot = () => within(screen.getByRole('list', { name: 'Bobot indikator' })).getAllByText(/^\d+%$/).map((e) => e.textContent);
    expect(bobot()).toEqual(['25%', '25%', '25%', '25%']);
    expect(screen.queryByRole('button', { name: /Skenario bobot/ })).not.toBeInTheDocument();
    expect(Object.values(PRESETS).every((w) => Object.values(w).reduce((x, y) => x + y, 0) === 100)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Atur bobot' })).not.toBeInTheDocument();
  });

  it('LISA + Moran di jalur sinkron (tanpa Worker) sama dengan perhitungan langsung', () => {
    const rows = skor(indikator(KAL, 2026, 'Multi-Bahaya', ATURAN), PRESETS.seimbang);
    const sp = spasial(rows);
    expect([...sp.li]).toEqual([...lisa(rows)]);
    expect(sp.mo).toEqual(moran(rows.map((r) => ({ kalurahan: r.kalurahan, tetangga: r.tetangga, v: r.miskin?.v ?? null }))));
  });

  it('tanpa tahun & tanpa tren: tautan tanpa tahun, tanpa sebar Klassen, legenda tanpa tahun', async () => {
    mockApi(routes(fc([KAL[4]!]), { 'GET /layers': [], 'GET /stats/timeseries': [] }));
    renderAt('/prioritas');
    expect((await screen.findByRole('link', { name: 'Buka ringkasan Kecamatan K3' })).getAttribute('href')).toBe('/?kec=K3');
    await choose(/Tampilan peta/, 'Klassen');
    expect(screen.getByText('Tipologi Klassen kemiskinan ke')).toBeInTheDocument();
    // Satu titik: sebar Klassen tidak digambar; Moran tidak bisa diuji.
    await userEvent.click(screen.getByRole('tab', { name: 'Pola spasial' }));
    expect(screen.queryByRole('group', { name: /Tipologi Klassen/ })).not.toBeInTheDocument();
    expect(within(pola()).getByText(/^Jumlah jiwa miskin tidak mengelompok/)).toBeInTheDocument();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    await userEvent.click(screen.getByRole('button', { name: 'Unduh CSV' }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('prioritas-kalurahan.csv');
  });

  it('sebar Klassen: nilai sama semua jatuh di tengah sumbu', async () => {
    const same = (k: string) => kal(k, 'K1', { miskin: { 2025: 10, 2026: 10 } });
    mockApi(routes(fc([...'PQRSTUVWXYZ'].map(same))));
    renderAt('/prioritas?tab=pola');
    const p = await screen.findByRole('button', { name: 'P, I Kantong kemiskinan' });
    expect(p.querySelector('circle')!.getAttribute('cx')).toBe(screen.getByRole('button', { name: 'Q, I Kantong kemiskinan' }).querySelector('circle')!.getAttribute('cx'));
  });

  it('kantong kemiskinan yang juga klaster tinggi disebut namanya, pola mengelompok', async () => {
    const H = Array.from({ length: 10 }, (_, i) => `H${i}`);
    const L = Array.from({ length: 20 }, (_, i) => `L${i}`);
    mockApi(routes(fc([
      ...H.map((k) => kal(k, 'K1', { miskin: { 2025: 10, 2026: 100 }, tetangga: H.filter((x) => x !== k), ...(k === 'H0' ? { faskesKm: 3, permukimanHa: 10 } : k === 'H1' ? { faskesKm: 1, permukimanHa: 10 } : {}) })),
      ...L.map((k) => kal(k, 'K2', { miskin: { 2025: 10, 2026: 5 }, tetangga: L.filter((x) => x !== k) })),
    ])));
    renderAt('/prioritas?tab=pola');
    // Jiwa miskin tinggi semua di K1, rendah semua di K2: mengelompok, disebut di tab Pola spasial.
    expect(await screen.findByRole('button', { name: 'H0, I Kantong kemiskinan' })).toBeInTheDocument();
    expect(within(pola()).getByText(/^Jumlah jiwa miskin juga mengelompok/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Peta' }));
    expect(screen.getByText(/^Berskor tinggi dan dikelilingi tetangga berskor tinggi/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Permasalahan' }));
    expect(screen.getAllByRole('gridcell', { name: 'Klaster tinggi' }).length).toBeGreaterThan(0);
  });

  it('permasalahan: rata-rata + 1 SD per dimensi, matriks, potensi, arahan di profil, saring kecamatan', async () => {
    // Rata-rata + 1 SD: hanya Alpha (jiwa miskin + kumuh). Indikator dengan dua nilai (jalan, faskes) tak pernah melewati ambang.
    mockApi(routes(fc([{ ...KAL[0]!, fasilitas: { Kesehatan: 1, Wisata: 2 }, permukimanHa: 10 }, ...KAL.slice(1)])));
    renderAt('/prioritas?tab=masalah');
    expect(await screen.findByRole('heading', { name: 'Permasalahan dan arahan pengembangan' })).toBeInTheDocument();
    // Tabel dimensi: jumlah kalurahan terdampak, yang terberat beserta nilainya, arahan; kumuh tanpa tombol peta.
    const dimRow = (name: string) => within(screen.getByRole('grid', { name: 'Dimensi permasalahan' })).getAllByRole('row').find((r) => r.textContent?.includes(name))!;
    expect(dimRow('Jiwa miskin')).toHaveTextContent(/Jiwa miskindi atas .* \(1 kalurahan\)Alpha 150Perlindungan sosial/);
    expect(within(dimRow('Kawasan kumuh')).queryByRole('button', { name: /Tampilkan di peta/ })).not.toBeInTheDocument();
    expect(within(dimRow('Kawasan kumuh')).getByRole('button', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByText(/^\d kalurahan punya sedikitnya satu masalah\. Paling banyak: Alpha \(\d masalah\)\.$/)).toBeInTheDocument();
    const matrix = () => screen.getByRole('grid', { name: 'Matriks permasalahan kalurahan' });
    const alpha = within(matrix()).getByRole('button', { name: /^Alpha/ }).closest('tr')!;
    expect(within(alpha).getAllByRole('gridcell').at(-2)).toHaveTextContent(/^2$/);
    expect(within(alpha).getAllByText('(Masalah)', { exact: false })).toHaveLength(2);
    expect(screen.getAllByText(/^Peningkatan kualitas permukiman kumuh/)).toHaveLength(1);
    // Tombol peta membuka tab peta dengan indikator itu. Profil Alpha (terpilih) hanya menyebut masalahnya, tanpa arahan.
    await userEvent.click(screen.getByRole('button', { name: 'Tampilkan di peta: Jalan tidak mantap' }));
    expect(view()).toHaveTextContent('Jalan tidak mantap');
    expect(screen.getByText('Permasalahan', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.queryByText(/^Peningkatan kualitas permukiman kumuh/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Permasalahan' }));
    await userEvent.click(within(matrix()).getByRole('button', { name: /^Alpha/ }));
    expect(screen.getByRole('heading', { name: 'Alpha', level: 2 })).toBeInTheDocument();
    renderAt('/prioritas?kec=K3&tab=masalah');
    expect(await screen.findByText('Tidak ada kalurahan yang cocok.')).toBeInTheDocument();
  });

  it('metodologi: tanpa daftar sumber data, rujukan bertaut DOI, bobot seimbang', async () => {
    const layers = [{ ...LAYERS[0]!, sumber: 'BIG', year: 2024 }, { ...LAYERS[1]!, sumber: 'DPUPKP', year: null }, LAYERS[2]!, LAYERS[4]!];
    mockApi(routes(undefined, { 'GET /layers': layers }));
    renderAt('/prioritas/metode');
    // Sumber data tidak ditulis di menu ini; rujukan jurnal tetap ada. Teks metode memakai aturan data dari pengaturan.
    expect(await screen.findByRole('link', { name: 'doi.org/10.2307/2332142' })).toBeInTheDocument();
    expect(screen.queryByText(/^Sumber:/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'doi.org/10.2307/2332142' })).toHaveAttribute('href', 'https://doi.org/10.2307/2332142');
    expect(screen.getAllByRole('heading', { level: 3 }).filter((h) => h.closest('ol')).map((h) => h.textContent)).toHaveLength(2);
    expect(screen.getByText(/Perubahan hanya dihitung mulai 2025/)).toBeInTheDocument();
  });

  it('data tertunda: pesan memuat', async () => {
    mockApi(routes(() => new Promise(() => undefined)));
    renderAt('/prioritas');
    expect(await screen.findByText('Memuat…')).toBeTruthy();
  });

  it('permasalahan: semua kolom bisa diurut naik/turun di kedua tabel; nama terberat membuka profil', async () => {
    const lo = Array.from({ length: 8 }, (_, i) => kal(`L${i}`, 'K1', { miskin: { 2026: i }, jalanKm: 10, tinggi: { Banjir: i } }));
    const hi = (k: string, kumuhHa: number) => kal(k, 'K2', { miskin: { 2026: 100 }, jalanKm: 10, rusakKm: 9, tinggi: { Banjir: 90 }, kumuhHa });
    mockApi(routes(fc([hi('B', 0), hi('A', 1), ...lo])));
    renderAt('/prioritas?tab=masalah');
    const grid = async (name: string) => screen.findByRole('grid', { name });
    const head = async (g: string, re: RegExp) => within(await grid(g)).getByRole('columnheader', { name: re });
    const firstCol = async (g: string, i = 1) => within(await grid(g)).getAllByRole('row').slice(1).map((r) => r.children[i]!.textContent);

    // Tabel dimensi: nama naik, klik lagi = turun; kolom lain bisa diurut.
    await userEvent.click(await head('Dimensi permasalahan', /^Dimensi/));
    const asc = await firstCol('Dimensi permasalahan');
    expect(asc).toEqual([...asc].sort((a, b) => a!.localeCompare(b!)));
    await userEvent.click(await head('Dimensi permasalahan', /^Dimensi/));
    expect(await firstCol('Dimensi permasalahan')).toEqual([...asc].reverse());
    for (const re of [/^Terberat/, /^Arahan/, /^Dianggap masalah bila/]) {
      await userEvent.click(await head('Dimensi permasalahan', re));
      expect((await head('Dimensi permasalahan', re)).getAttribute('aria-sort')).not.toBe('none');
    }
    await userEvent.click(within(await grid('Dimensi permasalahan')).getAllByRole('button', { name: 'A' })[0]!);
    expect(screen.getByRole('heading', { name: 'A', level: 2 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Permasalahan' }));

    // Matriks: nama naik (A dulu), klik lagi turun; setiap kolom data bisa diurut dua arah.
    const M = 'Matriks permasalahan kalurahan';
    await userEvent.click(await head(M, /^Kalurahan/));
    expect((await firstCol(M))[0]).toBe('A');
    await userEvent.click(await head(M, /^Kalurahan/));
    expect((await firstCol(M))[0]).not.toBe('A');
    const sortable = within(await grid(M)).getAllByRole('columnheader').filter((h) => h.hasAttribute('aria-sort')).map((h) => h.textContent!);
    expect(sortable).toHaveLength(13); // semua kecuali No
    for (const name of sortable) {
      for (const dir of ['descending', 'ascending']) {
        const h = within(await grid(M)).getAllByRole('columnheader').find((x) => x.textContent === name)!;
        if (h.getAttribute('aria-sort') === dir) continue;
        await userEvent.click(h);
      }
    }
    expect(within(await grid(M)).getAllByRole('columnheader').find((x) => x.textContent === sortable.at(-1))!.getAttribute('aria-sort')).not.toBe('none');
  });

  it('masalah menumpuk: diurut dari jumlah masalah terbanyak', async () => {
    const lo = Array.from({ length: 8 }, (_, i) => kal(`L${i}`, 'K1', { miskin: { 2026: i }, jalanKm: 10, tinggi: { Banjir: i } }));
    const hi = (k: string, kumuhHa: number) => kal(k, 'K2', { miskin: { 2026: 100 }, jalanKm: 10, rusakKm: 9, tinggi: { Banjir: 90 }, kumuhHa });
    // Layer masukan belum termuat: metodologi tampil tanpa baris sumber.
    mockApi(routes(fc([hi('B', 0), hi('A', 1), ...lo]), { 'GET /layers': () => new Promise(() => undefined) }));
    renderAt('/prioritas?tab=masalah');
    const order = within(await screen.findByRole('grid', { name: 'Matriks permasalahan kalurahan' })).getAllByRole('button').filter((b) => b.closest('tbody')).map((b) => b.textContent);
    expect(order.slice(0, 2)).toEqual(['A', 'B']);
    renderAt('/prioritas/metode');
    expect(await screen.findByRole('searchbox', { name: 'Cari kalurahan' })).toBeInTheDocument();
    expect(screen.queryByText(/^Sumber:/)).not.toBeInTheDocument();
  });

  it('daftar peringkat: urut skor, cari nama, klik baris = profil berganti', async () => {
    mockApi(routes());
    renderAt('/prioritas');
    const list = await screen.findByRole('list', { name: 'Peringkat prioritas' });
    expect(within(list).getAllByRole('button').map((b) => b.textContent?.match(/^\d+([A-Z][a-z]+)/)?.[1])).toEqual(['Alpha', 'Gamma', 'Beta', 'Delta', 'Eps']);
    await userEvent.click(within(list).getByRole('button', { name: /Gamma/ }));
    expect(screen.getByRole('heading', { name: 'Gamma', level: 2 })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: /Gamma/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(screen.getAllByRole('searchbox', { name: 'Cari kalurahan' })[0]!, 'zzz');
    expect(within(list).getByText('Tidak ada kalurahan yang cocok.')).toBeInTheDocument();
  });

  it('peta baru dimuat saat areanya masuk viewport', async () => {
    let fire: (e: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof fire) { fire = cb; } observe() {} disconnect() {} });
    mockApi(routes());
    renderAt('/prioritas');
    await screen.findByRole('heading', { name: 'Alpha', level: 2 });
    expect(screen.queryByTestId('map')).not.toBeInTheDocument();
    act(() => fire([{ isIntersecting: true }]));
    expect(screen.getByTestId('map')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('LISA di Web Worker: jawaban usang dibuang, data kosong tanpa kiriman, worker dilepas saat ditinggal', async () => {
    // Worker tiruan menjalankan PekerjaLisa.ts sungguhan: self.onmessage modul → self.postMessage (ditangkap) → onmessage hook.
    const sent: { id: number }[] = [];
    vi.stubGlobal('postMessage', (d: { id: number }) => sent.push(d));
    await import('@/features/prioritas/PekerjaLisa');
    const run = self.onmessage!;
    let made = 0, ended = 0;
    vi.stubGlobal('Worker', class {
      onmessage?: (e: { data: unknown }) => void;
      constructor() { made++; }
      postMessage(d: unknown) {
        run.call(self, { data: d } as MessageEvent);
        const out = sent.pop()!;
        this.onmessage!({ data: { ...out, id: out.id - 1 } }); // jawaban usang: dibuang
        this.onmessage!({ data: out });
      }
      terminate() { ended++; }
    });
    mockApi(routes());
    const page = renderAt('/prioritas');
    expect(await screen.findByRole('heading', { name: 'Alpha', level: 2 })).toBeInTheDocument();
    expect(made).toBe(1);
    page.unmount();
    expect(ended).toBe(1);
    mockApi(routes(fc([])));
    renderAt('/prioritas');
    expect(await screen.findByText('Belum ada data wilayah.')).toBeInTheDocument();
    expect(made).toBe(1); // tanpa baris: worker tidak dibuat
    self.onmessage = null;
    vi.unstubAllGlobals();
  });

  it('interaksi peta & daftar: klik poligon, legenda, lepas kecamatan, hover lepas, peta belum siap', async () => {
    mockApi(routes());
    renderAt('/prioritas?kec=K1');
    await screen.findByRole('heading', { name: 'Alpha', level: 2 });
    // Klik poligon lain = pilih; klik poligon terpilih = perbesar ke sana.
    await userEvent.click(screen.getByRole('button', { name: 'geo:Beta' }));
    expect(screen.getByRole('heading', { name: 'Beta', level: 2 })).toBeInTheDocument();
    fakeMap.fitBounds.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'geo:Beta' }));
    await waitFor(() => expect(fakeMap.fitBounds).toHaveBeenCalled());
    // Kelas legenda berisi kalurahan = perbesar.
    fakeMap.fitBounds.mockClear();
    await userEvent.click(document.querySelector<HTMLButtonElement>('#prio-peta button[title^="Perbesar ke"]:not(:disabled)')!);
    await waitFor(() => expect(fakeMap.fitBounds).toHaveBeenCalled());
    // Peta indikator: kalurahan tanpa nilai (Delta) tidak masuk kelas mana pun = warna tanpa data.
    await choose(/Tampilan peta/, 'Jarak ke faskes');
    fireEvent.mouseLeave(screen.getByRole('list', { name: 'Peringkat prioritas' }));
    await choose(/Filter Kecamatan/, 'K2');
    expect(new URLSearchParams(window.location.search).get('kec')).toBe('K2');
    await userEvent.click(screen.getByRole('button', { name: 'Lepas saringan Kecamatan K2' }));
    expect(new URLSearchParams(window.location.search).get('kec')).toBeNull();
    // Peta belum siap (useMap tanpa map): tidak ada perbesaran.
    mapState.hasMap = false;
    mockApi(routes());
    renderAt('/prioritas');
    expect(await screen.findAllByRole('heading', { name: 'Alpha', level: 2 })).not.toHaveLength(0);
  });

  it('pola spasial: tombol peta Klassen, nama di daftar klaster membuka profil; tanpa kuadran I = tanpa subjudul', async () => {
    const H = Array.from({ length: 10 }, (_, i) => `H${i}`);
    const L = Array.from({ length: 20 }, (_, i) => `L${i}`);
    mockApi(routes(fc([
      ...H.map((k) => kal(k, 'K1', { miskin: { 2025: 10, 2026: 100 }, tetangga: H.filter((x) => x !== k) })),
      ...L.map((k) => kal(k, 'K2', { miskin: { 2025: 10, 2026: 5 }, tetangga: L.filter((x) => x !== k) })),
    ])));
    renderAt('/prioritas?tab=pola');
    const groups = await screen.findByRole('grid', { name: 'Klaster spasial' });
    await userEvent.click(within(groups).getAllByRole('button', { name: 'H3' })[0]!);
    expect(screen.getByRole('heading', { name: 'H3', level: 2 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Pola spasial' }));
    await userEvent.click(within(pola()).getAllByRole('button', { name: /: Tampilkan di peta$/ })[0]!);
    expect(view()).toHaveTextContent('Klassen');
    renderAt('/prioritas/metode');
    // Data kalurahan: klaster signifikan tampil sebagai label berwarna.
    expect(await within(await screen.findByRole('grid', { name: 'Daftar kalurahan' })).findAllByRole('gridcell', { name: 'Klaster tinggi' })).not.toHaveLength(0);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Cari kecamatan' }), 'zzz');
    expect(within(screen.getByRole('grid', { name: 'Rekap per kecamatan' })).getByText('Tidak ada kalurahan yang cocok.')).toBeInTheDocument();
    // Satu-satunya yang di atas rata-rata justru membaik lebih cepat dari kabupaten: kuadran I kosong, tanpa subjudul.
    mockApi(routes(fc([kal('A', 'K1', { miskin: { 2025: 200, 2026: 100 } }), kal('B', 'K1', { miskin: { 2025: 5, 2026: 10 } }), kal('C', 'K2', { miskin: { 2025: 5, 2026: 10 } })])));
    renderAt('/prioritas?tab=pola');
    const head = (await screen.findAllByRole('heading', { name: 'Tipologi Klassen kemiskinan' })).at(-1)!;
    expect(head.parentElement!.querySelector('p')).toBeNull();
  });

  it('modeKec: kecamatan terbanyak, seri = yang pertama', () => {
    const k = (kecamatan: string) => ({ kecamatan }) as Prio;
    expect(modeKec([k('A'), k('B'), k('B'), k('A'), k('C')])).toBe('A');
  });

  it('data & metode: peringkat peka bobot (rentang > 10), kecamatan tanpa jiwa miskin, banding tanpa rata-rata, Ctrl+A, ukuran halaman', async () => {
    // X: jiwa miskin terberat, jalan baik; A*: jalan rusak semua, jiwa miskin sedang. Bobot setara X di bawah A*, jiwa miskin 40% X teratas.
    const As = Array.from({ length: 12 }, (_, i) => kal(`A${i}`, 'K1', { miskin: { 2026: 30 }, jalanKm: 10, rusakKm: 10 }));
    mockApi(routes(fc([kal('X', 'K2', { miskin: { 2026: 100 }, jalanKm: 10 }), kal('Z', 'K2', { miskin: { 2026: 0 }, jalanKm: 10 }), kal('W', 'K3', {}), ...As])));
    renderAt('/prioritas?kal=X');
    expect(await screen.findByText(/peka terhadap bobot/)).toBeInTheDocument();
    renderAt('/prioritas/metode?kal=X');
    // Tombol kembali membawa parameter halaman utama.
    expect(await screen.findByRole('link', { name: /Kembali/ })).toHaveAttribute('href', '/prioritas?kal=X');
    // Kecamatan K3 hanya W (tanpa data jiwa miskin) = t.a. di rekap kecamatan.
    expect(within(await screen.findByRole('grid', { name: 'Rekap per kecamatan' })).getAllByText('t.a.').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('checkbox', { name: /^Bandingkan X\b/ }));
    expect(screen.getByRole('heading', { name: 'Banding kalurahan' })).toBeInTheDocument();
    // Ctrl+A (pilih semua) diabaikan: banding tetap satu kalurahan.
    screen.getByRole('checkbox', { name: /^Bandingkan X\b/ }).closest('tr')!.focus();
    await userEvent.keyboard('{Control>}a{/Control}');
    expect(screen.getByRole('checkbox', { name: /^Bandingkan Z\b/ })).not.toBeChecked();
    await choose('Baris', '50');
    expect(names()).toHaveLength(15);
    // Metode tanpa data.
    mockApi(routes(fc([])));
    renderAt('/prioritas/metode');
    expect(await screen.findByText('Belum ada data wilayah.')).toBeInTheDocument();
  });

  it('data: pencilan di 3 dimensi (rata-rata + 1 SD) = jumlah masalah merah', async () => {
    const Bs = Array.from({ length: 6 }, (_, i) => kal(`B${i}`, 'K1', { miskin: { 2026: 10 }, faskesKm: 1 }));
    mockApi(routes(fc([kal('Max', 'K1', { miskin: { 2026: 1000 }, faskesKm: 50, kumuhHa: 1 }), ...Bs])));
    renderAt('/prioritas/metode');
    const row = (await screen.findByRole('checkbox', { name: /^Bandingkan Max\b/ })).closest('tr')!;
    expect(within(row).getAllByRole('gridcell').find((c) => c.className.includes('text-danger'))).toHaveTextContent(/^3$/);
  });

  it('permasalahan: cari nama di matriks, saring kecamatan dari matriks', async () => {
    mockApi(routes());
    renderAt('/prioritas?tab=masalah');
    const matrix = await screen.findByRole('grid', { name: 'Matriks permasalahan kalurahan' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Cari kalurahan' }), 'alp');
    expect(within(matrix).getAllByRole('button').filter((b) => b.closest('tbody')).map((b) => b.textContent)).toEqual(['Alpha']);
    await choose(/Filter Kecamatan/, 'K2');
    expect(new URLSearchParams(window.location.search).get('kec')).toBe('K2');
  });

  it('kosong: belum ada data', async () => {
    mockApi(routes(fc([])));
    renderAt('/prioritas');
    expect(await screen.findByText('Belum ada data wilayah.')).toBeInTheDocument();
  });
});
