import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { bboxOf, ExposureOverlay } from '@/components/map/LapisanKeterpaparan';
import { HazardExposure } from '@/features/overview/Wawasan';
import { PrefsProvider } from '@/lib/Preferensi';
import type { ExposureObjects, Layer } from '@/lib/Tipe';
import { fakeMap, resetFakeMap } from './TiruanPeta';
import { choose, LAYERS, mockApi, reply, renderAt, user } from './Bantuan';

const ZONA = { type: 'MultiPolygon' as const, coordinates: [[[[110.1, -7.9], [110.2, -7.9], [110.2, -7.8], [110.1, -7.9]]]] };
const OBJ: ExposureObjects = {
  layer: 'utilitas-umum', field: 'jenis', nilai: 'Pendidikan', zona: ZONA, total: 2, tanggal: '2026-11-20',
  rows: [
    { id: '41', nama: 'SD Pantai', kecamatan: 'Temon', kalurahan: 'Glagah', lng: 110.12, lat: -7.88, nilai: null, geometry: { type: 'Point', coordinates: [110.12, -7.88] } },
    { id: '42', nama: null, kecamatan: null, kalurahan: null, lng: 110.13, lat: -7.87, nilai: null, geometry: null },
  ],
};
const UTIL: Layer = { ...LAYERS[0]!, id: 81, slug: 'utilitas-umum', name: 'Kelengkapan Utilitas Umum', geomType: 'Point', visibleDefault: false,
  style: { color: '#0891B2', classField: 'jenis', classes: { Pendidikan: '#22C55E', Kesehatan: '#EF4444' } }, fields: [{ key: 'nama', label: 'Nama', type: 'text' }, { key: 'jenis', label: 'Jenis', type: 'text' }] };
const layerId = (suffix: string) => fakeMap.addLayer.mock.calls.map(([l]) => (l as { id: string }).id).find((id) => id.endsWith(suffix))!;

beforeEach(() => resetFakeMap());

describe('overlay keterpaparan (komponen peta)', () => {
  it('zona + objek per jenis geometri, klik objek, kursor, zoom ke zona, dibersihkan saat dilepas', () => {
    const onPick = vi.fn();
    const { rerender, unmount } = render(<ExposureOverlay data={OBJ} kind="sekolah" onPick={onPick} />);
    expect(layerId('-zona-fill')).toBeTruthy();
    expect(fakeMap.addSource).toHaveBeenCalledWith(expect.stringMatching(/-objek$/), expect.objectContaining({ data: expect.objectContaining({ features: [expect.objectContaining({ properties: { i: 0 } })] }) }));
    expect(fakeMap.fitBounds).toHaveBeenCalledWith([110.1, -7.9, 110.2, -7.8], expect.anything());
    const circle = layerId('-objek-circle');
    fakeMap.fire('mouseenter', {}, circle);
    expect(fakeMap.canvas.style.cursor).toBe('pointer');
    fakeMap.fire('mouseleave', {}, circle);
    expect(fakeMap.canvas.style.cursor).toBe('');
    fakeMap.fire('click', { features: [{ properties: { i: 0 } }], lngLat: { lng: 110.12, lat: -7.88 } }, circle);
    fakeMap.fire('click', { features: [] }, circle); // klik tanpa fitur: diabaikan
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(0, { lng: 110.12, lat: -7.88 });

    // Garis: satu layer garis tebal; area: isian + garis; zona kosong = tanpa zoom.
    fakeMap.fitBounds.mockClear();
    rerender(<ExposureOverlay data={{ ...OBJ, zona: null }} kind="jalan" onPick={onPick} />);
    expect(layerId('-objek-line')).toBeTruthy();
    rerender(<ExposureOverlay data={{ ...OBJ, zona: null }} kind="permukiman" onPick={onPick} />);
    expect(layerId('-objek-fill')).toBeTruthy();
    expect(fakeMap.fitBounds).not.toHaveBeenCalled();
    // Gaya peta sedang dimuat ulang: hapus layer gagal tanpa merusak halaman.
    fakeMap.removeLayer.mockImplementationOnce(() => { throw new Error('style'); });
    unmount();
    expect(fakeMap.removeLayer).toHaveBeenCalled();
  });

  it('bboxOf: koleksi geometri tidak dipakai zona; geometri tanpa koordinat', () => {
    expect(bboxOf({ type: 'MultiPoint', coordinates: [[1, 2], [3, 0]] })).toEqual([1, 0, 3, 2]);
    expect(bboxOf({ type: 'GeometryCollection', geometries: [] })).toBeNull();
    expect(bboxOf({ type: 'MultiPoint', coordinates: [] })).toBeNull();
  });

  it('peta belum siap: belum ada yang digambar', async () => {
    const { mapState } = await import('./TiruanPeta');
    mapState.isLoaded = false;
    render(<ExposureOverlay data={OBJ} kind="sekolah" onPick={vi.fn()} />);
    expect(fakeMap.addSource).not.toHaveBeenCalled();
  });
});

describe('Peta: analisis keterpaparan dari Ringkasan', () => {
  const routes = (objects: unknown) => ({
    'GET /auth/me': { user: user('viewer') }, 'GET /layers': [...LAYERS, UTIL], 'GET /stats/kecamatan': [],
    'GET /stats/exposure': [{ jenis: 'Multi-Bahaya' }, { jenis: 'Tanah Longsor' }, { jenis: 'Banjir' }],
    'GET /layers/batas-administrasi/export': { type: 'FeatureCollection', features: [{ geometry: ZONA }] },
    'GET /stats/exposure/objects': objects,
    'GET /tiles/inarisk/layer_bahaya_banjir/identify': { value: '0.81' },
    'GET /features/41': { type: 'Feature', id: '41', media: [], properties: { nama: 'SD Pantai', jenis: 'Pendidikan' }, updatedAt: '2026-11-11T06:46:15.056Z' },
  });

  it('panel variabel penentu, hanya layer hasil overlay (sumber & raster tetap mati), klik objek = popup analisis, buka atribut, tutup analisis', async () => {
    const calls = mockApi(routes(OBJ));
    renderAt('/peta?analisis=keterpaparan&bahaya=Banjir&objek=sekolah');
    const panel = await screen.findByRole('region', { name: 'Sekolah di Zona Bahaya Tinggi Banjir' }, { timeout: 5000 });
    expect(await within(panel).findByText('2')).toBeInTheDocument();
    expect(within(panel).getByText('Kelengkapan Utilitas Umum (jenis = Pendidikan)')).toBeInTheDocument();
    expect(within(panel).getByText('Potensi Bencana kelas Tinggi, jenis Banjir (InaRISK BNPB)')).toBeInTheDocument();
    expect(within(panel).getByText('Diambil 20 Nov 2026, diperbarui otomatis tiap 30 hari')).toBeInTheDocument();
    expect(within(panel).queryByText(/objek dengan nilai terbesar/)).not.toBeInTheDocument();
    expect(calls.some((c) => c.url === '/stats/exposure/objects?jenis=Banjir&kind=sekolah')).toBe(true);
    // Layer hasil overlay saja: layer sumber & raster InaRISK tidak ikut dinyalakan.
    expect(screen.getAllByRole('switch', { name: 'Tampilkan Kelengkapan Utilitas Umum' })[0]).not.toBeChecked();
    expect(screen.getAllByRole('switch', { name: 'Tampilkan Potensi Bencana' })[0]).not.toBeChecked();

    fakeMap.fire('click', { features: [{ properties: { i: 0 } }], lngLat: { lng: 110.12, lat: -7.88 } }, layerId('-objek-circle'));
    const popup = await screen.findByTestId('popup');
    expect(within(popup).getByText('SD Pantai')).toBeInTheDocument();
    expect(within(popup).getByText('Glagah, Kec. Temon')).toBeInTheDocument();
    expect(within(popup).getByText('Terpapar, di zona Tinggi Banjir')).toBeInTheDocument();
    // Variabel penentu di titik objek: indeks InaRISK live + kelasnya.
    expect(await within(popup).findByText('0,81 (Tinggi)')).toBeInTheDocument();
    await userEvent.click(within(popup).getByRole('button', { name: 'Buka Atribut Fitur' }));
    // Popup analisis berganti popup fitur biasa (kicker = nama layer sumber).
    await waitFor(() => expect(within(screen.getByTestId('popup')).getByText('Kelengkapan Utilitas Umum')).toBeInTheDocument());
    expect(screen.queryByText('Buka Atribut Fitur')).not.toBeInTheDocument();

    // Objek tanpa nama / wilayah: id & tanda –; popup ditutup.
    fakeMap.fire('click', { features: [{ properties: { i: 1 } }] }, layerId('-objek-circle'));
    const second = await screen.findByText('#42');
    await userEvent.click(within(second.closest<HTMLElement>('[data-testid=popup]')!).getByRole('button', { name: 'popup-close' }));
    // Tombol tutup di kartu popup juga menutupnya.
    fakeMap.fire('click', { features: [{ properties: { i: 0 } }] }, layerId('-objek-circle'));
    await userEvent.click(within(await screen.findByTestId('popup')).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByTestId('popup')).not.toBeInTheDocument());

    await userEvent.click(within(panel).getByRole('button', { name: 'Tutup Analisis' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /Zona Bahaya Tinggi/ })).not.toBeInTheDocument());
    expect(window.location.search).not.toContain('analisis');
  });

  it('jalan: total km di dalam zona & wilayah kecamatan; popup tanpa tombol bila layer sumber tak ada; galat API tampil', async () => {
    // Daftar terpotong: angka panel dari total API (5 ruas, 9,5 km), bukan dari baris yang dikirim.
    const jalan: ExposureObjects = { layer: 'jalan-hilang', field: null, nilai: null, zona: ZONA, total: 5, totalNilai: 9.46,
      rows: [{ id: '7', nama: 'Ruas A', kecamatan: 'Wates', kalurahan: 'Bendungan', lng: 110.1, lat: -7.9, nilai: 1.25, geometry: { type: 'LineString', coordinates: [[110.1, -7.9], [110.2, -7.9]] } }] };
    // Titik klik di luar data raster: indeks tanpa nilai.
    mockApi({ ...routes(jalan), 'GET /tiles/inarisk/layer_bahaya_banjir/identify': { value: 'NoData' } });
    const { unmount } = renderAt('/peta?analisis=keterpaparan&bahaya=Banjir&objek=jalan&kec=Wates');
    const panel = await screen.findByRole('region', { name: 'Jalan kab. di Zona Bahaya Tinggi Banjir' }, { timeout: 5000 });
    expect(await within(panel).findByText(/9,5 km di dalam zona/)).toBeInTheDocument();
    expect(within(panel).getByText('5')).toBeInTheDocument();
    expect(within(panel).getByText('Peta menampilkan 1 objek dengan nilai terbesar; angka di atas menghitung semuanya.')).toBeInTheDocument();
    expect(within(panel).getByText('jalan-hilang')).toBeInTheDocument();
    expect(within(panel).getByText('Wates')).toBeInTheDocument();
    fakeMap.fire('click', { features: [{ properties: { i: 0 } }] }, layerId('-objek-line'));
    const popup = await screen.findByTestId('popup');
    expect(within(popup).getByText('1,3 km')).toBeInTheDocument(); // dibulatkan 1 desimal
    expect(within(popup).queryByRole('button', { name: 'Buka Atribut Fitur' })).not.toBeInTheDocument();
    expect(await within(popup).findByText('Tidak ada data bahaya di titik ini.')).toBeInTheDocument();
    // Layer sumber tidak ada: tutup analisis tetap jalan tanpa mengubah layer apa pun.
    await userEvent.click(within(panel).getByRole('button', { name: 'Tutup Analisis' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: /Zona Bahaya Tinggi/ })).not.toBeInTheDocument());
    unmount();

    mockApi(routes(reply(500, { error: 'Analisis gagal' })));
    renderAt('/peta?analisis=keterpaparan&bahaya=Banjir&objek=faskes');
    expect(await screen.findByText('Analisis gagal', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('jenis bahaya di luar layanan InaRISK: indeks di popup dari layanan multi-bahaya', async () => {
    const calls = mockApi({ ...routes(OBJ), 'GET /tiles/inarisk/layer_bahaya_multi/identify': { value: '0.5' } });
    renderAt('/peta?analisis=keterpaparan&bahaya=Puting%20Beliung&objek=sekolah');
    await screen.findByRole('region', { name: /Zona Bahaya Tinggi/ }, { timeout: 5000 });
    await waitFor(() => expect(fakeMap.addLayer.mock.calls.some(([l]) => String(l.id).endsWith('-objek-circle'))).toBe(true));
    fakeMap.fire('click', { features: [{ properties: { i: 0 } }], lngLat: { lng: 110.12, lat: -7.88 } }, layerId('-objek-circle'));
    await screen.findByTestId('popup');
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/tiles/inarisk/layer_bahaya_multi/identify'))).toBe(true));
  });

  it('baris panel: pilih bahaya & objek lalu nyalakan = layer hasil overlay; ganti pilihan saat menyala; matikan', async () => {
    const calls = mockApi(routes(OBJ));
    renderAt('/peta');
    const toggle = (await screen.findAllByRole('switch', { name: 'Tampilkan Analisis Keterpaparan' }, { timeout: 5000 }))[0]!;
    await choose('Bahaya yang Dianalisis', 'Tanah Longsor');
    await choose('Objek yang Dianalisis', 'Faskes');
    await userEvent.click(toggle);
    expect(await screen.findByRole('region', { name: 'Faskes di Zona Bahaya Tinggi Tanah Longsor' }, { timeout: 5000 })).toBeInTheDocument();
    expect(fakeMap.addSource).not.toHaveBeenCalledWith('hazard-raster', expect.anything());
    // Pilihan berganti saat menyala = analisis langsung diperbarui.
    await choose('Objek yang Dianalisis', 'Sekolah');
    await waitFor(() => expect(calls.some((c) => c.url === '/stats/exposure/objects?jenis=Tanah+Longsor&kind=sekolah')).toBe(true));
    await userEvent.click(screen.getAllByRole('switch', { name: 'Tampilkan Analisis Keterpaparan' })[0]!);
    await waitFor(() => expect(screen.queryByRole('region', { name: /Zona Bahaya Tinggi/ })).not.toBeInTheDocument());
    // Pilihan terakhir diingat selagi mati.
    expect(screen.getAllByRole('button', { name: /Objek yang Dianalisis/ })[0]).toHaveTextContent('Sekolah');
  }, 60_000);

  it('parameter objek tak dikenal = tanpa analisis', async () => {
    mockApi(routes(OBJ));
    renderAt('/peta?analisis=keterpaparan&bahaya=Banjir&objek=gedung');
    await screen.findAllByRole('switch', { name: 'Tampilkan Kelengkapan Utilitas Umum' }, { timeout: 5000 });
    expect(screen.queryByRole('region', { name: /Zona Bahaya Tinggi/ })).not.toBeInTheDocument();
  });
});

describe('Ringkasan: daftar objek di balik angka keterpaparan', () => {
  it('angka dibuka jadi daftar (kriteria, tautan peta per objek & overlay analisis), unduh CSV, daftar terpotong', async () => {
    const big: ExposureObjects = { ...OBJ, rows: Array.from({ length: 2000 }, (_, i) => ({ ...OBJ.rows[0]!, id: String(i), nama: i ? `SD ${i}` : 'SD "Koma, Kutip"' })) };
    mockApi({
      'GET /stats/exposure': [{ jenis: 'Multi-Bahaya', sekolah: 3, faskes: 0, wisata: 0, jalanKm: 1, permukimanHa: 0 },
        { jenis: 'Banjir', sekolah: 2, faskes: 1, wisata: 0, jalanKm: 1.2, permukimanHa: 0 }],
      'GET /stats/exposure/objects': ({ url }: { url: string }) => (url.includes('kind=jalan') ? { ...OBJ, rows: [{ ...OBJ.rows[0]!, nilai: 1.2 }] } : url.includes('kind=faskes') ? reply(500, { error: 'Gagal' }) : big),
      'GET /layers': [...LAYERS, UTIL],
    });
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
      <HazardExposure kecamatan="Wates" />
    </MemoryRouter></PrefsProvider></QueryClientProvider>);
    expect(await screen.findByText(/Angka di atas dari zona Multi-Bahaya/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Lihat 2 Sekolah di zona Banjir' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/2\.000 fitur layer Kelengkapan Utilitas Umum \(jenis = Pendidikan\).*Banjir, di Kecamatan Wates\./)).toBeInTheDocument();
    expect(within(dialog).getByText('Hanya 2.000 objek pertama yang ditampilkan.')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('link', { name: 'Lihat di Peta' })[0]).toHaveAttribute('href', '/peta?f=0&layer=utilitas-umum&lng=110.12&lat=-7.88');
    expect(within(dialog).getByRole('link', { name: 'Tampilkan di Peta' })).toHaveAttribute('href', '/peta?analisis=keterpaparan&bahaya=Banjir&objek=sekolah&kec=Wates');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unduh CSV' }));
    expect(click).toHaveBeenCalled();
    const blob = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Blob;
    expect((await blob.text()).split('\n').slice(0, 2)).toEqual(['Nama,Kecamatan,Kalurahan,lng,lat', '"SD ""Koma, Kutip""",Temon,Glagah,110.12,-7.88']);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));

    // Jalan: kolom km; daftar gagal dimuat = galat tampil.
    await userEvent.click(screen.getAllByRole('button', { name: 'Lihat 1 Jalan kab. di zona Banjir' })[0]!);
    expect(await within(await screen.findByRole('dialog')).findByText('1,2')).toBeInTheDocument();
    expect(screen.getByText(/Nilai km dihitung hanya untuk bagian yang berada di dalam zona\./)).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tutup' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Lihat 1 Faskes di zona Banjir' })[0]!);
    expect(await screen.findByText('Gagal')).toBeInTheDocument();
    click.mockRestore();
  }, 60_000);

  it('tanpa kecamatan: objek tanpa saringan atribut (wisata), sel kosong; CSV jalan memuat kolom km', async () => {
    const wisata: ExposureObjects = { layer: 'utilitas-umum', field: null, nilai: null, zona: ZONA, rows: [OBJ.rows[1]!] };
    mockApi({
      'GET /stats/exposure': [{ jenis: 'Banjir', sekolah: 0, faskes: 0, wisata: 1, jalanKm: 2, permukimanHa: 0 }],
      'GET /stats/exposure/objects': ({ url }: { url: string }) => (url.includes('kind=jalan') ? { ...OBJ, rows: [{ ...OBJ.rows[1]!, nilai: 2 }] } : wisata),
      'GET /layers': [...LAYERS, UTIL],
    });
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter><HazardExposure /></MemoryRouter></PrefsProvider></QueryClientProvider>);
    await userEvent.click((await screen.findAllByRole('button', { name: 'Lihat 1 Wisata di zona Banjir' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('1 fitur layer Kelengkapan Utilitas Umum yang berpotongan dengan zona bahaya kelas Tinggi InaRISK jenis Banjir.')).toBeInTheDocument();
    expect(within(dialog).getByText('#42')).toBeInTheDocument();
    expect(within(dialog).getAllByText('–')).toHaveLength(2);
    expect(within(dialog).getByRole('link', { name: 'Tampilkan di Peta' })).toHaveAttribute('href', '/peta?analisis=keterpaparan&bahaya=Banjir&objek=wisata');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Lihat 2 Jalan kab. di zona Banjir' })[0]!);
    const d2 = await screen.findByRole('dialog');
    await within(d2).findByText('#42');
    await userEvent.click(within(d2).getByRole('button', { name: 'Unduh CSV' }));
    const blob = (URL.createObjectURL as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Blob;
    expect((await blob.text()).split('\n')).toEqual(['Nama,Kecamatan,Kalurahan,Jalan kab. (km),lng,lat', ',,,2,110.13,-7.87']);
    click.mockRestore();
  });
});
