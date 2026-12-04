import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeMap, mapState } from './map-mock';
import { LAYERS, mockApi, page, renderAt, user } from './utils';

const STATS = {
  'GET /stats/layers/jalan-kabupaten': [{ key: 'Baik', count: 2, lengthKm: 30, areaHa: 0 }, { key: 'Rusak Berat', count: 1, lengthKm: 10, areaHa: 0 }],
  'GET /stats/ruas-jalan': [
    { kecamatan: 'Kalibawang', wilayah: 'Kalibawang II', tahun: 2025, ruas: 'A - B', baik: 30, sedang: 0, rusakRingan: 0, rusakBerat: 10, perbaikan: 0 },
  ],
  'GET /stats/layers/pju': [],
  'GET /stats/layers/kawasan-pertanian': [],
  'GET /stats/layers/potensi-bencana': [],
  'GET /stats/layers/penggunaan-lahan': [{ key: 'Sawah', count: 3, lengthKm: 0, areaHa: 300 }, { key: 'Hutan', count: 1, lengthKm: 0, areaHa: 100 }, { key: null, count: 1, lengthKm: 0, areaHa: 100 }],
  'GET /stats/layers/jalan-kabupaten/kecamatan': [
    { kecamatan: 'Wates', key: 'Baik', count: 1, lengthKm: 20, areaHa: 0 },
    { kecamatan: 'Sentolo', key: 'Rusak Berat', count: 1, lengthKm: 10, areaHa: 0 },
  ],
};

describe('interaksi Ringkasan', () => {
  it('kondisi jalan: sorot & sembunyikan kelas; peta mini tanpa chip', async () => {
    mockApi({ 'GET /auth/me': { user: user('viewer') }, 'GET /layers': LAYERS, ...STATS });
    renderAt('/');
    await screen.findByText('Jalan Kabupaten Rusak Berat', {}, { timeout: 12000 }); // muat pertama: chunk Ringkasan di-transform

    // Sorot kelas lewat batang atau daftar kelas: kelas lain diredupkan.
    const berat = await screen.findByRole('button', { name: /^Rusak Berat/ });
    fireEvent.mouseEnter(screen.getByTestId('seg-baik'));
    expect(berat).toHaveClass('opacity-50');
    fireEvent.mouseLeave(screen.getByTestId('seg-baik'));
    const chip = screen.getByRole('button', { name: /^Baik/ });
    fireEvent.focus(chip);
    expect(berat).toHaveClass('opacity-50');
    fireEvent.blur(chip);
    expect(berat).not.toHaveClass('opacity-50');
    await userEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    // Ringkasan tidak lagi memuat donut tutupan lahan.
    expect(screen.queryByText('Total')).not.toBeInTheDocument();

    // Peta mini: hanya layer bawaan (visibleDefault), tanpa chip pemilih layer.
    await waitFor(() => expect(fakeMap.addSource).toHaveBeenCalledWith('src-jalan-kabupaten', expect.anything()));
    expect(fakeMap.addSource).not.toHaveBeenCalledWith('src-pju', expect.anything());
    expect(screen.queryByRole('button', { name: 'PJU' })).not.toBeInTheDocument();
  });
});

describe('interaksi lain', () => {
  it('panel layer peta bisa diciutkan; batas wilayah terang di basemap gelap', async () => {
    mapState.theme = 'dark';
    mockApi({ 'GET /auth/me': { user: user() }, 'GET /layers': LAYERS, 'GET /stats/kecamatan': [] });
    renderAt('/peta');
    await screen.findByText('Layer Peta', {}, { timeout: 5000 });
    await waitFor(() => expect(fakeMap.addLayer.mock.calls.some(([l]) => l.id === 'line-batas-administrasi' && l.paint['line-color'] === '#E5E7EB')).toBe(true));

    await userEvent.click(screen.getByRole('button', { name: 'Ciutkan Panel Layer' }));
    const fab = await screen.findByRole('button', { name: 'Buka Panel Layer' });
    expect(fab.parentElement).toHaveTextContent('2');
    await userEvent.click(fab);
    expect(await screen.findByRole('button', { name: 'Ciutkan Panel Layer' })).toBeInTheDocument();
  });

  it('pilihan baris bisa dibatalkan dari action bar; seret file ke dropzone', async () => {
    mockApi({
      'GET /auth/me': { user: user('editor') },
      'GET /layers': LAYERS,
      'GET /layers/jalan-kabupaten/features': page([{ id: '1', properties: { nama_ruas: 'A' }, createdAt: '', updatedAt: '2026-11-01T00:00:00Z' }]),
    });
    renderAt('/data');
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Pilih 1/ }, { timeout: 5000 }));
    const bar = await screen.findByRole('toolbar', { name: 'Aksi Fitur Terpilih' });
    await userEvent.click(within(bar).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /Unggah Data/ }));
    const dialog = await screen.findByRole('dialog');
    const zone = within(dialog).getByText('atau seret berkas ke sini').closest('label')!;
    fireEvent.dragOver(zone);
    expect(within(dialog).getByText('Lepaskan untuk memilih berkas ini')).toBeInTheDocument();
    fireEvent.dragLeave(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['PK'], 'jalan.zip')] } });
    expect(within(dialog).getByText('jalan.zip')).toBeInTheDocument();
    expect(within(dialog).getByText('1 KB')).toBeInTheDocument(); // berkas < 1 MB ditulis dalam KB
    expect(within(dialog).getByText('Periksa').closest('li')).toHaveAttribute('aria-current', 'step');
    // Berkas lain diseret ke baris berkas terpilih = mengganti berkas.
    const row = within(dialog).getByText('jalan.zip').closest('div')!.parentElement!;
    fireEvent.dragOver(row);
    fireEvent.drop(row, { dataTransfer: { files: [new File(['{}'], 'jalan.geojson')] } });
    expect(within(dialog).getByText('jalan.geojson')).toBeInTheDocument();
    // Komponen Shapefile lepas digabung jadi satu .zip; input tanpa daftar berkas = berkas dikosongkan.
    fireEvent.drop(row.closest('.flex-col')!, { dataTransfer: { files: [new File(['a'], 'jalan.shp'), new File(['b'], 'jalan.dbf')] } });
    expect(await within(dialog).findByText('jalan.zip')).toBeInTheDocument();
    fireEvent.change(dialog.querySelector('input[type=file]')!, { target: { files: null } });
    await waitFor(() => expect(within(dialog).queryByText('jalan.zip')).not.toBeInTheDocument());
  });

  it('Log: filter rentang tanggal lewat kalender, breadcrumb kembali ke beranda', async () => {
    const calls = mockApi({ 'GET /auth/me': { user: user() }, 'GET /audit': page([]), 'GET /layers': LAYERS, 'GET /stats/kecamatan': [], 'GET /stats/ruas-jalan': [] });
    renderAt('/log');
    const picker = await screen.findByRole('group', { name: 'Rentang Tanggal' }, { timeout: 5000 });
    await userEvent.click(within(picker).getByRole('button'));
    const grid = await screen.findByRole('grid');
    await userEvent.click(within(grid).getByText('10'));
    await userEvent.click(within(grid).getByText('12'));
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/audit')).at(-1)?.url).toMatch(/^\/audit\?page=1&limit=20&from=\d{4}-\d{2}-10&to=\d{4}-\d{2}-12$/));
    await userEvent.click(screen.getByRole('link', { name: 'Dashboard Bapperida' }));
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });

  it('pintasan "/" fokus ke pencarian; Escape membatalkan konfirmasi; warna layer baru', async () => {
    const calls = mockApi({
      'GET /auth/me': { user: user('editor') },
      'GET /layers': LAYERS,
      'GET /stats/kecamatan': [],
      'GET /layers/jalan-kabupaten/features': page([{ id: '1', properties: { nama_ruas: 'A' }, createdAt: '', updatedAt: '2026-11-01T00:00:00Z' }]),
      'POST /layers/inspect': { geomType: 'Polygon', count: 1, skipped: 0, hasPrj: true, columns: [], types: {}, sample: { type: 'FeatureCollection', features: [] } },
      'POST /layers': ({ body }: { body: object }) => ({ ...LAYERS[6], ...body }),
      'POST /layers/taman/upload': { count: 1, skipped: 0, hasPrj: true, columns: [], missingFields: [] },
    });
    renderAt('/data');
    const search = await screen.findByRole('searchbox', { name: 'Cari Atribut…' }, { timeout: 5000 });
    await userEvent.keyboard('/');
    expect(search).toHaveFocus();
    await userEvent.keyboard('/');
    expect(search).toHaveValue('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Hapus 1' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Layer' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Layer Baru' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(within(dialog).getByLabelText('File Shapefile, GeoJSON, atau CSV'), new File(['{}'], 'taman.geojson'));
    await userEvent.type(within(dialog).getByLabelText('Nama Layer'), 'Taman');
    // #DE533C (dipakai Kondisi Jalan) tidak ditawarkan; biru dipilih dari swatch.
    expect(within(dialog).queryByRole('radio', { name: '#DE533C' })).toBeNull();
    await userEvent.click(within(dialog).getByRole('radio', { name: '#2563EB' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Buat Layer & Simpan 1 Fitur' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.url === '/layers')?.body).toMatchObject({ geomType: 'Polygon', style: { color: '#2563EB' } }));
  });
});
