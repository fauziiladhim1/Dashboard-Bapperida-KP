import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeMap } from './TiruanPeta';
import { choose, LAYERS, mockApi, page, renderAt, reply, user, dateOf, setDate } from './Bantuan';

const ROADS = page(
  [
    { id: '1', properties: { nama_ruas: 'Jl. Wates', kondisi: 'Baik', lebar_m: 6 }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    { id: '2', properties: { nama_ruas: 'Jl. Sentolo', kondisi: null }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
  ],
  45,
);

const ROAD_DETAIL = {
  type: 'Feature', id: '1', slug: 'jalan-kabupaten',
  properties: { nama_ruas: 'Jl. Wates', kondisi: 'Baik', lebar_m: 6, OBJECTID: 77, catatan: null },
  geometry: { type: 'MultiLineString', coordinates: [[[110, -7], [110.1, -7]]] },
  media: [{ id: 5, webp: 'f.webp', avif: 'f.avif', width: 100, height: 80 }],
  createdAt: '', updatedAt: '2026-11-02T03:04:05.678Z',
};

const base = (role: 'superadmin' | 'editor' | 'viewer' = 'editor') => ({
  'GET /auth/me': { user: user(role) },
  'GET /layers': LAYERS,
  'GET /stats/ruas-jalan': [],
  'GET /layers/jalan-kabupaten/features': ROADS,
  'GET /features/1': ROAD_DETAIL,
});

const open = async (path = '/data') => {
  renderAt(path);
  return screen.findByText('Jl. Wates', {}, { timeout: 5000 });
};

describe('Data: tabel', () => {
  it('menampilkan kolom dari field layer, cari, paginasi, ganti layer', async () => {
    const calls = mockApi({ ...base(), 'GET /layers/data-sekolah/features': page([{ id: '7', properties: { nama: 'SD 1', alamat: 'Wates' }, createdAt: '', updatedAt: '2026-11-01T00:00:00Z' }]) });
    await open();
    // Layer berkondisi (Kondisi Jalan) punya kolom Dokumentasi.
    expect(screen.getByRole('columnheader', { name: 'Dokumentasi' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Nama Ruas' })).toBeInTheDocument();
    expect(screen.getByText('Geometri').nextSibling).toHaveTextContent('Garis');
    expect(screen.getByText('45 fitur')).toBeInTheDocument();
    expect(screen.getAllByText('–', { selector: 'td span' }).length).toBeGreaterThan(0);

    await userEvent.type(screen.getByLabelText(/Cari atribut/i), 'w');
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toBe('/layers/jalan-kabupaten/features?page=1&limit=20&q=w'));
    await userEvent.click(screen.getByRole('button', { name: 'Halaman Berikutnya' }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('/features?page=2'))).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Halaman Sebelumnya' }));
    await userEvent.click(screen.getByRole('button', { name: 'Halaman 3' }));
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toContain('page=3'));
    expect(screen.getByRole('button', { name: 'Halaman 3' })).toHaveAttribute('aria-current', 'page');

    await choose(/Pilih layer/i, 'Sekolah');
    expect(await screen.findByText('SD 1')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'alamat' })).toBeInTheDocument();
    // Meta layer berlabel, bukan deret "a · b · c".
    expect(screen.getByText('Kategori').nextSibling).toHaveTextContent('Data pendukung');
    expect(screen.getByText('Geometri').nextSibling).toHaveTextContent('Titik');
    expect(screen.getByText('Tahun').nextSibling).toHaveTextContent('2025');
  });

  it('layer turunan baca-saja, tabel kosong, ekspor', async () => {
    mockApi({ ...base(), 'GET /layers/kawasan-pertanian/features': page([]) });
    renderAt('/data/kawasan-pertanian');
    expect(await screen.findByText('Turunan (baca-saja)', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText('Belum ada data.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tambah fitur/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Ekspor/ }));
    expect(await screen.findByRole('menuitem', { name: 'CSV (Excel)' })).toHaveAttribute('href', '/api/v1/layers/kawasan-pertanian/export?format=csv');
  });

  it('filter kecamatan, urutan, dan ekspor mengikuti filter', async () => {
    const calls = mockApi({ ...base(), 'GET /stats/kecamatan': ['Wates', 'Sentolo'], 'GET /layers/data-sekolah/features': page([]) });
    await open();
    await choose('Filter Kecamatan', 'Wates');
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toBe('/layers/jalan-kabupaten/features?page=1&limit=20&kecamatan=Wates'));
    expect(window.location.search).toBe('?kec=Wates');

    const sort = screen.getByRole('columnheader', { name: /Diperbarui/ });
    await userEvent.click(sort);
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toContain('sort=updated_at&order=asc'));
    expect(screen.getByRole('columnheader', { name: /Diperbarui/ })).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(sort);
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toContain('order=desc'));
    expect(screen.getByRole('columnheader', { name: /Diperbarui/ })).toHaveAttribute('aria-sort', 'descending');

    await userEvent.click(screen.getByRole('button', { name: /Ekspor/ }));
    expect(await screen.findByRole('menuitem', { name: 'GeoJSON' })).toHaveAttribute('href', '/api/v1/layers/jalan-kabupaten/export?format=geojson&kecamatan=Wates');
    await userEvent.keyboard('{Escape}');

    // Membuka dialog tidak menghapus filter; ganti layer membawa filter.
    await userEvent.click(screen.getByRole('button', { name: 'Ubah 1' }));
    expect(window.location.search).toBe('?kec=Wates&edit=1');
    await userEvent.click(await screen.findByRole('button', { name: 'Batal' }));
    await choose(/Pilih layer/i, 'Sekolah');
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/features')).at(-1)?.url).toContain('/layers/data-sekolah/features?page=1&limit=20&kecamatan=Wates'));

    await choose('Filter Kecamatan', 'Semua Kecamatan');
    await waitFor(() => expect(window.location.search).toBe(''));
  }, 30_000); // banyak interaksi; lambat saat suite penuh berjalan paralel

  it('layer tidak dikenal dan status memuat', async () => {
    mockApi({ ...base(), 'GET /layers/jalan-kabupaten/features': () => new Promise(() => undefined) });
    renderAt('/data');
    expect(await screen.findByText('Memuat…', {}, { timeout: 5000 })).toBeInTheDocument();
    mockApi({ ...base(), 'GET /layers': [] });
    renderAt('/data/tidak-ada');
    expect(await screen.findByText('Layer tidak ditemukan.')).toBeInTheDocument();
  });

  it('hapus satu, pilih semua lalu hapus massal, gagal hapus', async () => {
    let fail = false;
    const calls = mockApi({ ...base(), 'POST /layers/jalan-kabupaten/features/bulk-delete': ({ body }: { body: { ids: number[] } }) => (fail ? reply(500, { error: 'Server error' }) : { deleted: body.ids.length }) });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Hapus 1' }));
    expect(await screen.findByRole('dialog', { name: 'Hapus 1 fitur?' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Tidak' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Hapus 1' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({ ids: [1] }));

    await userEvent.click(screen.getByRole('checkbox', { name: /^Pilih 2/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /^Pilih 2/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih Semua' }));
    expect(screen.getByRole('checkbox', { name: 'Pilih Semua' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: /Hapus 2 terpilih/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({ ids: [1, 2] }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih Semua' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih Semua' }));

    fail = true;
    await userEvent.click(screen.getByRole('button', { name: 'Hapus 2' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByText('Server error')).toBeInTheDocument();
  });
});

describe('Data: urut kolom & paginasi', () => {
  it('header kolom diurutkan naik/turun (atribut, tahun data); kolom No = nomor urut; lompat halaman, jumlah baris', async () => {
    const calls = mockApi(base());
    await open();
    const last = () => calls.filter((c) => c.url.startsWith('/layers/jalan-kabupaten/features')).at(-1)!.url;
    const header = (name: RegExp) => screen.getByRole('columnheader', { name });
    await userEvent.click(header(/Nama Ruas/));
    await waitFor(() => expect(last()).toContain('sort=nama_ruas&order=asc'));
    expect(header(/Nama Ruas/)).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(header(/Nama Ruas/));
    await waitFor(() => expect(last()).toContain('sort=nama_ruas&order=desc'));
    await userEvent.click(header(/Tahun data/i));
    await waitFor(() => expect(last()).toContain('sort=tahun_data&order=asc'));
    // Kolom pertama = No (nomor urut baris, tidak diurutkan), bukan ID basis data.
    expect(header(/^No/)).not.toHaveAttribute('aria-sort');
    expect(screen.queryByRole('columnheader', { name: /^ID/ })).not.toBeInTheDocument();
    // Tanpa pemilih filter atribut terpisah.
    expect(screen.queryByRole('button', { name: /Saring atribut/ })).not.toBeInTheDocument();
    // 45 baris / 20 = 3 halaman: lompat ke 3, lalu 50 baris per halaman = kembali ke halaman 1.
    await userEvent.type(screen.getByRole('spinbutton', { name: /Lompat ke halaman/i }), '3{Enter}');
    await waitFor(() => expect(last()).toContain('page=3&limit=20'));
    await choose('Baris', '50');
    await waitFor(() => expect(last()).toContain('page=1&limit=50'));
  }, 30_000);
});

describe('Data: gambar geometri di peta form fitur', () => {
  it('garis: klik peta menambah titik (WKT ikut), batalkan titik, hapus gambar, selesai; geometri lama disembunyikan saat menggambar', async () => {
    const calls = mockApi({ ...base(), 'PATCH /features/1': ROAD_DETAIL });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Ubah 1' }));
    const dialog = await screen.findByRole('dialog');
    const wkt = within(dialog).getByLabelText('Geometri (WKT)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Gambar Garis' }));
    expect(wkt).toHaveValue('');
    expect(within(dialog).queryByTestId('geojson')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Batalkan Titik' })).toBeDisabled();
    const click = (lng: number, lat: number) => act(() => fakeMap.fire('click', { lngLat: { lng, lat } }));
    click(110.1, -7.8);
    expect(wkt).toHaveValue(''); // 1 titik belum cukup untuk garis
    expect(within(dialog).getByText(/^1 titik/)).toBeInTheDocument();
    click(110.2, -7.81);
    click(110.3, -7.82);
    expect(wkt).toHaveValue('LINESTRING (110.1 -7.8, 110.2 -7.81, 110.3 -7.82)');
    expect(within(dialog).getByTestId('geojson')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Batalkan Titik' }));
    expect(wkt).toHaveValue('LINESTRING (110.1 -7.8, 110.2 -7.81)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus Gambar' }));
    expect(wkt).toHaveValue('');
    click(110.1, -7.8);
    click(110.4, -7.9);
    click(110.4, -7.7);
    click(110.2, -7.95); // ruas ini memotong ruas pertama: ditolak dengan pesan
    expect(within(dialog).getByText('Titik ditolak: garis saling memotong')).toBeInTheDocument();
    click(110.4, -7.7); // klik ulang titik terakhir = selesai
    expect(within(dialog).queryByRole('button', { name: 'Selesai' })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Gambar Garis' }));
    click(110.1, -7.8);
    click(110.4, -7.9);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Selesai' }));
    // Selesai: klik peta tidak menambah titik lagi.
    click(110.5, -7.9);
    expect(wkt).toHaveValue('LINESTRING (110.1 -7.8, 110.4 -7.9)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ geometry: { type: 'LineString', coordinates: [[110.1, -7.8], [110.4, -7.9]] } }));
  }, 30_000);
});

describe('Data: keputusan', () => {
  it('dialog notulensi: pilih keputusan, tanggal rapat, notulensi; batal = tanpa simpan', async () => {
    const calls = mockApi({ ...base(), 'PATCH /features/1': ROAD_DETAIL, 'PATCH /features/2': ROAD_DETAIL });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Keputusan Fitur 1' }));
    const d = await screen.findByRole('dialog', { name: 'Notulensi & Keputusan' });
    await userEvent.click(within(d).getByRole('radio', { name: /^Ditunda/ }));
    // Urgensi manual menggantikan hasil dari kondisi (badge ringkasan ikut berubah).
    await choose('Urgensi', 'Tinggi');
    expect(within(d).getByText('Ditetapkan manual: menggantikan urgensi dari kondisi di tabel Data dan peta.')).toBeInTheDocument();
    const note = within(d).getByLabelText('Notulensi / Catatan Rapat (opsional)');
    await userEvent.type(note, '  tunggu anggaran ');
    expect(within(d).getByText('18/2000')).toBeInTheDocument();
    await setDate(within(d).getByRole('group', { name: 'Tanggal Rapat' }), '2026-11-02');
    await userEvent.type(within(d).getByLabelText('Penanggung Jawab Tindak Lanjut'), ' DPUPKP ');
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan Notulensi' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/features/1')?.body).toEqual({ properties: { keputusan: 'Ditunda', urgensi: 'tinggi', tanggal_keputusan: '2026-11-02', pj_keputusan: 'DPUPKP', catatan_keputusan: 'tunggu anggaran',
      // Ditunda: kolom pelaksanaan dikosongkan (hanya bermakna untuk Diproses/Selesai).
      anggaran: null, sumber_dana: null, tahun_target: null, tanggal_selesai: null } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Belum diputuskan = tanpa pilihan bawaan: simpan ditolak sampai keputusan dipilih. Tanggal dikosongkan = null.
    await userEvent.click(screen.getByRole('button', { name: 'Keputusan Fitur 2' }));
    const d2 = await screen.findByRole('dialog', { name: 'Notulensi & Keputusan' });
    await setDate(within(d2).getByRole('group', { name: 'Tanggal Rapat' }), '');
    await userEvent.click(within(d2).getByRole('button', { name: 'Simpan Notulensi' }));
    expect(calls.find((c) => c.url === '/features/2')).toBeUndefined();
    await userEvent.click(within(d2).getByRole('radio', { name: /^Diproses/ }));
    await userEvent.click(within(d2).getByRole('button', { name: 'Simpan Notulensi' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/features/2')?.body).toEqual({ properties: { keputusan: 'Diproses', urgensi: null, tanggal_keputusan: null, pj_keputusan: null, catatan_keputusan: null,
      anggaran: null, sumber_dana: null, tahun_target: null, tanggal_selesai: null } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Batal = tidak ada PATCH baru.
    await userEvent.click(screen.getByRole('button', { name: 'Keputusan Fitur 1' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Notulensi & Keputusan' })).getByRole('button', { name: 'Batal' }));
    expect(calls.filter((c) => c.url === '/features/1')).toHaveLength(1);
  }, 30_000);

  it('dialog terisi keputusan tersimpan; gagal simpan tampil galat', async () => {
    const saved = { ...ROADS.data[0]!, id: '1', properties: { ...ROADS.data[0]!.properties, keputusan: 'Tidak Diproses', urgensi: 'sedang', tanggal_keputusan: '2026-10-01', pj_keputusan: 'Bina Marga', catatan_keputusan: 'rapat 1' } };
    mockApi({ ...base(), 'GET /layers/jalan-kabupaten/features': page([saved]), 'PATCH /features/1': reply(500, { error: 'Server error' }) });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Keputusan Fitur 1' }));
    const d = await screen.findByRole('dialog', { name: 'Notulensi & Keputusan' });
    expect(within(d).getByRole('radio', { name: /^Tidak Diproses/ })).toBeChecked();
    expect(dateOf(within(d).getByRole('group', { name: 'Tanggal Rapat' }))).toBe('2026-10-01');
    expect(within(d).getByLabelText('Penanggung Jawab Tindak Lanjut')).toHaveValue('Bina Marga');
    expect(within(d).getByLabelText('Notulensi / Catatan Rapat (opsional)')).toHaveValue('rapat 1');
    // Konteks fitur: nama layer + id dan urgensi dari kondisinya.
    expect(within(d).getByText('Kondisi Jalan 2026 #1')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan Notulensi' }));
    expect(await within(d).findByText('Server error')).toBeInTheDocument();
  });

  it('viewer hanya melihat keputusan', async () => {
    const row = (id: string, keputusan: string, catatan_keputusan: string | null = null) =>
      ({ ...ROADS.data[0]!, id, properties: { ...ROADS.data[0]!.properties, keputusan, catatan_keputusan } });
    mockApi({ ...base('viewer'), 'GET /layers/jalan-kabupaten/features': page([row('1', 'Diproses', 'segera'), row('2', 'Ditunda'), row('3', 'Tidak Diproses')]) });
    renderAt('/data');
    expect(await screen.findByText('Tidak Diproses', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Diproses').closest('[title]')).toHaveAttribute('title', 'segera');
    expect(screen.getByText('Ditunda')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Keputusan fitur/i })).not.toBeInTheDocument();
  });
});

describe('Data: form fitur', () => {
  it('ubah atribut, geometri WKT terisi & diubah, metadata foto, hapus foto', async () => {
    const calls = mockApi({
      ...base(),
      'PATCH /features/1': ROAD_DETAIL,
      'POST /features/1/media': ({ body }: { body: FormData }) => (body.get('file') ? { id: 6 } : reply(400)),
      'PATCH /media/5': { id: 5 },
      'DELETE /media/5': reply(204),
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Ubah 1' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ubah Fitur #1')).toBeInTheDocument();
    expect(within(dialog).getByText('OBJECTID')).toBeInTheDocument();
    expect(within(dialog).getByTestId('geojson')).toBeInTheDocument();
    // Geometri tersimpan tampil sebagai WKT (Terraformer) dan bisa diubah.
    const wkt = within(dialog).getByLabelText('Geometri (WKT)');
    expect(wkt).toHaveValue('MULTILINESTRING ((110 -7, 110.1 -7))');

    const lebar = within(dialog).getByLabelText('Lebar');
    await userEvent.clear(lebar);
    await userEvent.type(lebar, '7.5');
    // Kondisi ruas SK: atribut biasa (migrasi 042), dropdown bisa diisi langsung.
    expect(within(dialog).getByLabelText(/Kondisi/)).not.toBeDisabled();
    fireEvent.change(wkt, { target: { value: 'POINT (110 -7)' } });
    expect(within(dialog).getByText('Tipe geometri tidak sesuai layer (LineString).')).toBeInTheDocument();
    fireEvent.change(wkt, { target: { value: 'LINESTRING (110 -7, 111 -7)' } });

    // Metadata foto disimpan lewat PATCH saat keterangan ditinggalkan.
    const caption = within(dialog).getByLabelText('Keterangan Foto');
    await userEvent.type(caption, 'Retak memanjang');
    act(() => caption.blur());
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.url === '/media/5')?.body).toMatchObject({ caption: 'Retak memanjang' }));

    const input = dialog.querySelector('input[type=file]') as HTMLInputElement;
    await userEvent.upload(input, new File(['img'], 'foto.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/features/1/media')).toBe(true));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hapus Foto' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yakin hapus?' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url === '/media/5')).toBe(true));

    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, simpan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'PATCH' && c.url === '/features/1')?.body).toEqual({
      properties: { nama_ruas: 'Jl. Wates', lebar_m: 7.5, kondisi: 'Baik' },
      geometry: { type: 'LineString', coordinates: [[110, -7], [111, -7]] },
      tahunData: new Date().getFullYear(),
      updatedAt: '2026-11-02T03:04:05.678Z', // versi yang dibuka: server menolak 409 bila sudah diubah orang lain
    });
  });

  it('upload foto gagal menampilkan toast', async () => {
    mockApi({ ...base(), 'POST /features/1/media': reply(400, { error: 'Bukan gambar' }) });
    await open('/data/jalan-kabupaten?edit=1');
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(dialog.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'a.png', { type: 'image/png' }));
    expect(await screen.findByText('Bukan gambar')).toBeInTheDocument();
  });

  it('tambah fitur garis: wajib WKT, WKT rusak, kondisi terkunci, foto antrean diunggah setelah simpan', async () => {
    URL.createObjectURL = () => 'blob:foto';
    URL.revokeObjectURL = () => undefined;
    const calls = mockApi({ ...base(), 'POST /layers/jalan-kabupaten/features': { id: '3' }, 'POST /features/3/media': { id: 7 } });
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Tambah fitur/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tambah Kondisi Jalan 2026')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/Nama Ruas/), 'Jl. Baru');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('Isi geometri LineString dalam format WKT.')).toBeInTheDocument();
    const wkt = within(dialog).getByLabelText('Geometri (WKT)');
    fireEvent.change(wkt, { target: { value: 'LINESTRING (110 -7' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    // Galat juga tampil di bawah isian WKT; toast menambah satu salinan lagi.
    await waitFor(() => expect(screen.getAllByText(/WKT\/GeoJSON tidak valid/).length).toBeGreaterThan(1));
    fireEvent.change(wkt, { target: { value: 'LINESTRING (110 -7, 111 -7)' } });

    // Kondisi ruas SK = dropdown biasa, diisi langsung.
    expect(within(dialog).getByLabelText(/Kondisi/)).not.toBeDisabled();
    await userEvent.upload(dialog.querySelector('input[type=file]') as HTMLInputElement, new File(['img'], 'lubang.jpg', { type: 'image/jpeg' }));
    expect(within(dialog).getByText('Diunggah saat fitur disimpan.')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/media'))).toBe(false);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'POST' && c.url === '/layers/jalan-kabupaten/features')?.body).toMatchObject({
      properties: { nama_ruas: 'Jl. Baru' }, geometry: { type: 'LineString', coordinates: [[110, -7], [111, -7]] },
    });
    const upload = calls.find((c) => c.url === '/features/3/media')!.body as FormData;
    expect(upload.get('tanggal')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await userEvent.click(screen.getByRole('button', { name: /Tambah fitur/i }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('tambah titik PJU: klik peta menulis WKT POINT; edit titik tanpa ubah geometri', async () => {
    const calls = mockApi({
      ...base(),
      'GET /layers/pju/features': page([{ id: '8', properties: { kode: 'P1' }, createdAt: '', updatedAt: '2026-11-01T00:00:00Z' }]),
      'GET /features/8': { id: '8', properties: { kode: 'P1' }, geometry: { type: 'MultiPoint', coordinates: [[110.1, -7.8]] }, media: [], updatedAt: '2026-11-02T03:04:05.678Z' },
      'POST /layers/pju/features': { id: '9' },
      'PATCH /features/8': { id: '8' },
    });
    renderAt('/data/pju?edit=new');
    const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
    expect(within(dialog).getByText(/Klik peta, tulis WKT/)).toBeInTheDocument();
    // Layer tanpa field kondisi = data statis: tanpa bagian dokumentasi foto.
    expect(within(dialog).queryByText('Dokumentasi')).not.toBeInTheDocument();
    expect(dialog.querySelector('input[type=file]')).toBeNull();
    await userEvent.type(within(dialog).getByLabelText(/Kode/), 'P2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('Isi geometri Point dalam format WKT.')).toBeInTheDocument();
    act(() => fakeMap.fire('click', { lngLat: { lng: 110.123456789, lat: -7.8 } }));
    expect(within(dialog).getByLabelText('Geometri (WKT)')).toHaveValue('POINT (110.1234568 -7.8)');
    expect(within(dialog).getByTestId('marker')).toHaveAttribute('data-lng', '110.1234568');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ properties: { kode: 'P2', daya_watt: null }, geometry: { type: 'Point', coordinates: [110.1234568, -7.8] }, tahunData: new Date().getFullYear() }));

    await userEvent.click(await screen.findByRole('button', { name: 'Ubah 8' }, { timeout: 10_000 }));
    const edit = await screen.findByRole('dialog');
    await waitFor(() => expect(within(edit).getByLabelText('Geometri (WKT)')).toHaveValue('POINT (110.1 -7.8)'));
    await userEvent.click(within(edit).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ properties: { kode: 'P1', daya_watt: null }, tahunData: new Date().getFullYear() }));
  });

  it('PJU berkondisi: "Mati" wajib foto (pesan & tolak simpan), kondisi dikosongkan lalu tersimpan; batal ubah fitur yang gagal dimuat', async () => {
    const pju = { ...LAYERS[4]!, fields: [...LAYERS[4]!.fields, { key: 'kondisi', label: 'Kondisi', type: 'select' as const, options: ['Menyala', 'Mati'] }] };
    const calls = mockApi({
      ...base(), 'GET /layers': LAYERS.map((l) => (l.slug === 'pju' ? pju : l)),
      'GET /layers/pju/features': page([{ id: '8', properties: { kode: 'P1' }, createdAt: '', updatedAt: '2026-11-01T00:00:00Z' }]),
      'GET /features/8': reply(500, { error: 'x' }),
      'POST /layers/pju/features': { id: '9' },
    });
    renderAt('/data/pju?edit=new');
    const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
    await userEvent.type(within(dialog).getByLabelText(/Kode/), 'P2');
    await userEvent.type(within(dialog).getByLabelText('Geometri (WKT)'), 'POINT (110.1 -7.8)');
    await choose('Kondisi', 'Mati');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('lampirkan minimal 1 foto');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    // Galat simpan = pesan wajib foto yang sudah tampil: tidak digandakan.
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(within(dialog).getAllByRole('alert')).toHaveLength(1);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    // Tombol hapus pilihan HeroUI = span aria-hidden (pintasan keyboard ada di trigger).
    await userEvent.click(dialog.querySelector('#kondisi [data-slot="select-clear-button"], [data-slot="select-clear-button"]:not([data-empty])')!);
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ properties: { kode: 'P2', kondisi: null } }));

    await userEvent.click(await screen.findByRole('button', { name: 'Ubah 8' }, { timeout: 10_000 }));
    const edit = await screen.findByRole('dialog');
    // Detail gagal dimuat: form kosong, Kode wajib diisi dulu agar konfirmasi muncul.
    await userEvent.type(await within(edit).findByLabelText(/Kode/, {}, { timeout: 5000 }), 'P9');
    await userEvent.click(within(edit).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tidak' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tidak' })).not.toBeInTheDocument());
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('viewer melihat detail baca-saja', async () => {
    mockApi({ ...base('viewer'), 'GET /features/1': { ...ROAD_DETAIL, properties: { nama_ruas: 'Jl. Wates' }, geometry: undefined } });
    await open('/data/jalan-kabupaten?edit=1');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Detail Fitur #1')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Geometri (WKT)')).toHaveAttribute('readonly');
    expect(within(dialog).queryByRole('button', { name: 'Hapus Foto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hapus 1' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('viewer pada titik: peta tanpa klik-untuk-taruh; memuat detail', async () => {
    mockApi({
      ...base('viewer'),
      'GET /layers/pju/features': page([]),
      'GET /features/8': { id: '8', properties: {}, geometry: { type: 'MultiPoint', coordinates: [[110.1, -7.8]] }, media: [], updatedAt: '2026-11-02T03:04:05.678Z' },
      'GET /features/9': () => new Promise(() => undefined),
    });
    renderAt('/data/pju?edit=8');
    const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
    await within(dialog).findByTestId('marker');
    expect(fakeMap.handlers.some((h) => h.event === 'click')).toBe(false);
    window.history.pushState({}, '', '/data/pju?edit=9');
  });

  it('dialog memuat detail', async () => {
    mockApi({ ...base(), 'GET /features/1': () => new Promise(() => undefined) });
    await open('/data/jalan-kabupaten?edit=1');
    expect(within(await screen.findByRole('dialog')).getByText('Memuat…')).toBeInTheDocument();
  });
});

describe('Data: unggah SHP & layer baru', () => {
  const zip = new File(['PK'], 'jalan.zip', { type: 'application/zip' });

  it('periksa -> peringatan -> simpan (mode ganti)', async () => {
    const calls = mockApi({
      ...base(),
      'POST /layers/jalan-kabupaten/upload': ({ url }: { url: string }) =>
        url.includes('dryRun=true')
          ? { count: 1200, skipped: 3, hasPrj: false, columns: ['Nama_Ruas', 'KONDISI_X'], missingFields: ['kondisi'], sample: { type: 'FeatureCollection', features: [
            { type: 'Feature', geometry: null, properties: { Nama_Ruas: '', KONDISI_X: null } },
            { type: 'Feature', geometry: null, properties: { Nama_Ruas: 'Jl. Wates' } },
          ] } }
          : { count: 1200 },
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Unggah Data/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Periksa File' })).toBeDisabled();
    await userEvent.upload(within(dialog).getByLabelText('File Shapefile, GeoJSON, atau CSV'), zip);
    expect(within(dialog).getByText('jalan.zip')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Ganti Semua' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Periksa File' }));
    expect(await within(dialog).findByText('1.200')).toBeInTheDocument();
    expect(within(dialog).getByText(/Tidak ada file .prj/)).toBeInTheDocument();
    expect(within(dialog).getByText(/menghapus 3 fitur lama/)).toBeInTheDocument();
    expect(within(dialog).getByTestId('geojson')).toBeInTheDocument();
    // Pencocokan kolom: Nama_Ruas otomatis ke nama_ruas (contoh nilai dari fitur pertama yang terisi).
    expect(within(dialog).getByText('1 dari 3 kolom terpasang')).toBeInTheDocument();
    expect(within(dialog).getByText('Jl. Wates')).toBeInTheDocument();
    await choose('Kolom Berkas untuk Kondisi', 'KONDISI_X');
    expect(within(dialog).getByText('Kolom ini kosong di contoh')).toBeInTheDocument();
    await choose('Kolom Berkas untuk Nama Ruas', 'Tidak Diisi');
    expect(within(dialog).getByText(/Kolom wajib belum dipasangkan: Nama Ruas/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /Simpan 1.200 fitur/i }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Unggahan selesai' })).getByRole('button', { name: 'Oke' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.filter((c) => c.url.includes('/upload')).map((c) => c.url)).toEqual([
      '/layers/jalan-kabupaten/upload?mode=replace&dryRun=true',
      `/layers/jalan-kabupaten/upload?mode=replace&dryRun=false&tahun=${new Date().getFullYear()}&${new URLSearchParams({ map: '{"kondisi":"KONDISI_X"}' })}`,
    ]);
  });

  it('ringkasan tanpa peringatan, error server, ganti file, batal', async () => {
    mockApi({
      ...base(),
      'POST /layers/jalan-kabupaten/upload': ({ url }: { url: string }) =>
        url.includes('dryRun=true') ? { count: 2, skipped: 0, hasPrj: true, columns: [], missingFields: [] } : reply(400, { error: '2 fitur tidak valid' }),
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Unggah Data/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(within(dialog).getByLabelText('File Shapefile, GeoJSON, atau CSV'), zip);
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Ganti Semua' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Tambahkan' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Periksa File' }));
    await within(dialog).findByText('Fitur Valid');
    expect(within(dialog).queryByText(/Tidak ada file .prj/)).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId('geojson')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /Simpan 2 fitur/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('2 fitur tidak valid');
    fireEvent.change(within(dialog).getByLabelText('File Shapefile, GeoJSON, atau CSV'), { target: { files: [] } });
    expect(within(dialog).getByText('atau seret berkas ke sini')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Kelola Field: metadata layer (sumber, tanggal, skala, CRS) ikut disimpan; kosong = dihapus', async () => {
    const calls = mockApi({ ...base(), 'GET /layers/2/keys': [], 'PATCH /layers/2': LAYERS[1] });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Layer' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Kelola Field' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Skala'), '1:25.000');
    await userEvent.type(within(dialog).getByLabelText('CRS Asli'), 'EPSG:4326');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ sumber: '', tanggalData: '', skala: '1:25.000', crsAsli: 'EPSG:4326' }));
  });

  it('layer baru dari berkas: gagal lalu sukses dan pindah ke layer baru', async () => {
    let fail = true;
    const calls = mockApi({
      ...base(),
      'POST /layers/inspect': { geomType: 'Point', count: 2, skipped: 0, hasPrj: true, columns: ['nama'], types: { nama: 'text' }, sample: { type: 'FeatureCollection', features: [] } },
      'POST /layers': ({ body }: { body: { slug: string } }) => (fail ? reply(409, { error: 'Data sudah ada (duplikat)' }) : { ...LAYERS[6], ...body }),
      // Setelah dibuat, layer baru ikut daftar layer (seperti API sungguhan).
      'GET /layers': () => (fail ? LAYERS : [...LAYERS, { ...LAYERS[6]!, id: 99, slug: 'sekolah-dasar', name: 'Sekolah Dasar' }]),
      'POST /layers/sekolah-dasar/upload': { count: 2, skipped: 0, hasPrj: true, columns: ['nama'], missingFields: [] },
      'GET /layers/sekolah-dasar/features': page([]),
      'GET /layers/jalan-kabupaten/features/trash': page([]),
    });
    await open();
    // Dibuka dari tab Terhapus: setelah pindah ke layer baru, tab kembali ke Aktif (fitur yang baru disimpan terlihat).
    await userEvent.click(screen.getByRole('radio', { name: 'Terhapus' }));
    await userEvent.click(screen.getByRole('button', { name: 'Layer' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Layer Baru' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(within(dialog).getByLabelText('File Shapefile, GeoJSON, atau CSV'), new File(['{}'], 'sekolah.geojson'));
    expect(await within(dialog).findByLabelText('Label 1')).toHaveValue('nama');
    await userEvent.type(within(dialog).getByLabelText('Nama Layer'), 'Sekolah Dasar');
    expect(within(dialog).getByText('Slug: sekolah-dasar')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Buat Layer & Simpan 2 Fitur' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('duplikat');
    expect(calls.find((c) => c.method === 'POST' && c.url === '/layers')?.body).toEqual({ slug: 'sekolah-dasar', name: 'Sekolah Dasar', category: 'Data Pendukung', year: null, geomType: 'Point', style: { color: '#D97706' }, fields: [{ key: 'nama', label: 'nama', type: 'text' }], sumber: null }); // #DE533C dipakai Kondisi Jalan: tidak ditawarkan
    fail = false;
    await userEvent.type(within(dialog).getByLabelText('Tahun'), '2026');
    await userEvent.type(within(dialog).getByLabelText('Sumber Data'), '  BPS Kulon Progo ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Buat Layer & Simpan 2 Fitur' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.url === '/layers').at(-1)?.body).toMatchObject({ year: 2026, sumber: 'BPS Kulon Progo' }));
    await waitFor(() => expect(window.location.pathname).toBe('/data/sekolah-dasar'));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Aktif' })).toHaveAttribute('aria-checked', 'true'));
    expect(calls.some((c) => c.url.startsWith('/layers/sekolah-dasar/upload?mode=append&dryRun=false&tahun=2026'))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Layer' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Layer Baru' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Batal' }));
  }, 90_000);
});

describe('Data: tempat sampah (soft delete)', () => {
  const TRASH = page([
    { id: '9', properties: { nama_ruas: 'Jl. Lama', kondisi: 'Baik' }, deletedAt: '2026-11-20T01:02:03Z', deletedBy: 'Rina Wulandari' },
    { id: '8', properties: { nama_ruas: 'Jl. Yatim' }, deletedAt: '2026-11-19T01:02:03Z', deletedBy: null },
  ], 45);

  it('editor: tab Terhapus, pulihkan (berhasil & gagal), ganti ukuran halaman, tanpa hapus permanen', async () => {
    let fail = false;
    const calls = mockApi({
      ...base(), 'GET /stats/kecamatan': ['Wates', 'Sentolo'],
      'GET /layers/jalan-kabupaten/features/trash': ({ url }: { url: string }) => (url.includes('q=zzz') ? page([]) : TRASH),
      'POST /features/9/restore': () => (fail ? reply(500, { error: 'Server error' }) : ROAD_DETAIL),
      'POST /layers/jalan-kabupaten/features/bulk-restore': () => (fail ? reply(500, { error: 'Bulk gagal' }) : { restored: 2 }),
    });
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Terhapus' }));
    expect(await screen.findByText('Jl. Lama')).toBeInTheDocument();
    expect(screen.getByText(/tidak tampil di peta, Ringkasan, maupun ekspor/)).toBeInTheDocument();
    // Pencarian dan filter kecamatan ikut ke tab Terhapus; tanpa hasil = pesan menyebut kata kuncinya.
    await choose('Filter Kecamatan', 'Wates');
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/layers/jalan-kabupaten/features/trash') && c.url.includes('kecamatan=Wates'))).toBe(true));
    await choose('Filter Kecamatan', 'Semua Kecamatan');
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(await screen.findByText('Tidak ada fitur terhapus yang cocok dengan "zzz".')).toBeInTheDocument();
    // Urut kolom Fitur saat daftar kosong: tanpa atribut nama, jatuh ke id.
    await userEvent.click(screen.getByRole('columnheader', { name: /Fitur/ }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('q=zzz') && c.url.includes('sort=id') && c.url.includes('order=asc'))).toBe(true));
    await userEvent.clear(screen.getByRole('searchbox'));
    expect(await screen.findByText('Jl. Lama')).toBeInTheDocument();
    // Urut header (server-side): Fitur = atribut nama fitur, lalu penghapus; klik ulang = arah dibalik.
    await userEvent.click(screen.getByRole('columnheader', { name: /Fitur/ }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('sort=nama_ruas'))).toBe(true));
    await userEvent.click(screen.getByRole('columnheader', { name: /Fitur/ }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('sort=nama_ruas&order=desc'))).toBe(true));
    expect(screen.getByRole('columnheader', { name: /^No/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('columnheader', { name: /Dihapus oleh/i }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('sort=deleted_by'))).toBe(true));
    expect(await screen.findByText('Jl. Lama')).toBeInTheDocument();
    // Penghapus yang akunnya sudah dihapus = "–".
    expect(within(screen.getAllByRole('row').find((r) => r.textContent?.includes('Jl. Yatim'))!).getByText('–')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus permanen/i })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Pulihkan Jl. Lama' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/features/9/restore')).toBe(true));
    expect(await screen.findByText('Fitur dipulihkan')).toBeInTheDocument();
    fail = true;
    await userEvent.click(screen.getByRole('button', { name: 'Pulihkan Jl. Lama' }));
    expect(await screen.findByText('Server error')).toBeInTheDocument();

    // Pilih semua -> bilah aksi -> pulihkan massal (berhasil, lalu gagal); batal mengosongkan pilihan.
    fail = false;
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Pilih Semua' }));
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Pulihkan 2' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/layers/jalan-kabupaten/features/bulk-restore')?.body).toEqual({ ids: [9, 8] }));
    expect(await screen.findByText('2 fitur dipulihkan')).toBeInTheDocument();
    fail = true;
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Pilih 9/ }));
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Pulihkan 1' }));
    expect(await screen.findByText('Bulk gagal')).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: 'Halaman Berikutnya' }));
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/layers/jalan-kabupaten/features/trash') && c.url.includes('page=2'))).toBe(true));
    await choose('Baris', '50');
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/layers/jalan-kabupaten/features/trash') && c.url.includes('limit=50'))).toBe(true));
    await userEvent.click(screen.getByRole('radio', { name: 'Aktif' }));
    expect(await screen.findByText('Jl. Wates')).toBeInTheDocument();
  });

  it('superadmin: hapus permanen lewat konfirmasi (batal lalu ya), tempat sampah lalu kosong', async () => {
    let purged = false;
    const calls = mockApi({
      ...base(), 'GET /auth/me': { user: user('superadmin') },
      'GET /layers/jalan-kabupaten/features/trash': () => (purged ? page([]) : TRASH),
      'DELETE /features/9/purge': () => { purged = true; return reply(204); },
    });
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Terhapus' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus Permanen Jl. Lama' }));
    expect(await screen.findByRole('dialog', { name: 'Hapus permanen fitur ini?' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Tidak' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Permanen Jl. Lama' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Hapus permanen fitur ini?' })).getByRole('button', { name: 'Hapus Permanen' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url === '/features/9/purge')).toBe(true));
    expect(await screen.findByText('Fitur dihapus permanen')).toBeInTheDocument();
    expect(await screen.findByText('Belum ada fitur yang dihapus.')).toBeInTheDocument();
  });

  it('superadmin: hapus permanen banyak dari bilah pilihan (batal, gagal, lalu berhasil)', async () => {
    let fail = true;
    const calls = mockApi({
      ...base(), 'GET /auth/me': { user: user('superadmin') },
      'GET /layers/jalan-kabupaten/features/trash': TRASH,
      'POST /layers/jalan-kabupaten/features/bulk-purge': () => (fail ? reply(500, { error: 'Gagal hapus' }) : { purged: 1 }),
    });
    await open();
    await userEvent.click(screen.getByRole('radio', { name: 'Terhapus' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Pilih 9/ }));
    const bar = await screen.findByRole('toolbar');
    await userEvent.click(within(bar).getByRole('button', { name: /Hapus Permanen 1/i }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Hapus permanen 1 fitur?' })).getByRole('button', { name: 'Tidak' }));
    expect(calls.some((c) => c.url.includes('bulk-purge'))).toBe(false);
    await userEvent.click(within(bar).getByRole('button', { name: /Hapus Permanen 1/i }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Hapus permanen 1 fitur?' })).getByRole('button', { name: 'Hapus Permanen' }));
    expect(await screen.findByText('Gagal hapus')).toBeInTheDocument();
    fail = false;
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: /Hapus Permanen 1/i }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Hapus permanen 1 fitur?' })).getByRole('button', { name: 'Hapus Permanen' }));
    expect(await screen.findByText('1 fitur dihapus permanen')).toBeInTheDocument();
    expect(calls.filter((c) => c.url === '/layers/jalan-kabupaten/features/bulk-purge').at(-1)?.body).toEqual({ ids: [9] });
  });

  it('kolom Keputusan: ada di layer dinamis (kesesuaian), tidak di data rujukan statis', async () => {
    const pola = { ...LAYERS.find((l) => l.slug === 'penggunaan-lahan')!, fields: [{ key: 'kesesuaian', label: 'Kesesuaian', type: 'text' as const }] };
    mockApi({
      ...base(), 'GET /layers': [...LAYERS.filter((l) => l.slug !== 'penggunaan-lahan'), pola],
      'GET /layers/penggunaan-lahan/features': page([{ id: '5', properties: { kesesuaian: 'Tidak Sesuai' }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' }]),
      'GET /layers/batas-administrasi/features': page([{ id: '6', properties: { kecamatan: 'Wates' }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' }]),
    });
    renderAt('/data/penggunaan-lahan');
    expect(await screen.findByRole('button', { name: 'Keputusan Fitur 5' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Keputusan' })).toBeInTheDocument();
  });

  it('batas administrasi (statis) tanpa kolom Keputusan', async () => {
    mockApi({ ...base(), 'GET /layers/batas-administrasi/features': page([{ id: '6', properties: { kecamatan: 'Wates' }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' }]) });
    renderAt('/data/batas-administrasi');
    expect(await screen.findByText('Wates', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Keputusan fitur/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Keputusan' })).not.toBeInTheDocument();
  });
});

describe('Data: hapus layer', () => {
  it('hanya superadmin; batal, gagal, lalu sukses kembali ke layer bawaan', async () => {
    let fail = true;
    const calls = mockApi({ ...base('superadmin'), 'DELETE /layers/2': () => (fail ? reply(409, { error: 'Layer dipakai KPI' }) : reply(204)) });
    await open();
    const del = async () => {
      // hidden: di jsdom aria-hidden dari menu tidak dibersihkan saat SweetAlert mengambil fokus (di browser bersih).
      await userEvent.click(await screen.findByRole('button', { name: 'Layer', hidden: true }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Hapus Layer' }));
      expect(await screen.findByRole('dialog', { name: 'Hapus layer ini?' })).toHaveTextContent('Layer beserta 45 fitur');
    };
    await del();
    await userEvent.click(await screen.findByRole('button', { name: 'Tidak' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await del();
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByText('Layer dipakai KPI')).toBeInTheDocument();
    fail = false;
    await del();
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByText('Layer Kondisi Jalan 2026 dihapus')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/data');
  });

  it('editor tidak melihat Hapus Layer', async () => {
    mockApi(base());
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Layer' }));
    expect(await screen.findByRole('menuitem', { name: 'Layer Baru' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Hapus Layer' })).toBeNull();
  });
});
