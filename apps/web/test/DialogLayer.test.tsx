import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { LayerDialog } from '@/features/data/DialogLayer';
import { PrefsProvider } from '@/lib/Preferensi';
import { LAYERS, mockApi, reply } from './Bantuan';

const ALL_COLORS = ['#DE533C', '#D97706', '#16A34A', '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#475569'];
const INFO = { geomType: 'Polygon', count: 12, skipped: 2, hasPrj: true, columns: ['Nama Kawasan', 'luas', 'catatan'], types: { 'Nama Kawasan': 'text', luas: 'number', catatan: 'text' },
  sample: { type: 'FeatureCollection', features: [] } };
const FILE = new File(['{}'], 'kawasan.geojson');

const open = (props: Partial<Parameters<typeof LayerDialog>[0]> = {}) => {
  const onSaved = vi.fn();
  render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
    <LayerDialog onClose={() => {}} onSaved={onSaved} {...props} />
  </MemoryRouter></PrefsProvider></QueryClientProvider>);
  return onSaved;
};
const fileInput = () => screen.getByLabelText('File Shapefile, GeoJSON, atau CSV');

describe('Layer Baru dari berkas (wajib)', () => {
  it('ringkasan isi berkas, atribut dari kolom (label diganti, tipe Pilihan, atribut manual, dihapus); layer dibuat lalu fitur diunggah', async () => {
    const calls = mockApi({
      'POST /layers/inspect': INFO,
      'POST /layers': (r: { body: object }) => new Promise((ok) => setTimeout(() => ok({ ...LAYERS[6]!, ...r.body }), 50)),
      'POST /layers/kawasan-uji/upload': { count: 12, skipped: 2, hasPrj: true, columns: [], missingFields: [] },
    });
    const onSaved = open({ used: ALL_COLORS, categories: ['Infrastruktur', 'Sosial'] });
    // Tanpa berkas: tombol simpan terkunci, atribut belum ada.
    expect(screen.getByRole('button', { name: 'Buat Layer' })).toBeDisabled();
    expect(screen.queryByLabelText('Label 1')).not.toBeInTheDocument();

    await userEvent.upload(fileInput(), FILE);
    const facts = await screen.findByLabelText('Isi berkas');
    expect(facts).toHaveTextContent('Fitur12');
    expect(facts).toHaveTextContent('GeometriPoligon');
    expect(facts).toHaveTextContent('Kolom3');
    expect(screen.getByText('2 baris tanpa geometri dilewati.')).toBeInTheDocument();
    expect(screen.getByLabelText('Label 1')).toHaveValue('Nama Kawasan');

    // Semua warna terpakai = palet penuh lagi (warna pertama terpilih).
    expect(screen.getByRole('radio', { name: '#DE533C' })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Label 1'));
    await userEvent.type(screen.getByLabelText('Label 1'), 'Kawasan');
    expect(screen.getByText('Kolom berkas: Nama Kawasan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Tipe 3/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Pilihan' }));
    await userEvent.type(screen.getByLabelText('Opsi Pilihan 3'), 'A{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Tambah Field' }));
    await userEvent.type(screen.getByLabelText('Label 4'), 'Status');
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Atribut 2' }));

    await userEvent.type(screen.getByLabelText('Nama Layer'), 'Kawasan Uji');
    // Kategori: dari daftar, lalu dikosongkan (spasi) = kategori bawaan.
    const cat = screen.getByRole('combobox', { name: 'Kategori' });
    await userEvent.clear(cat);
    await userEvent.click(cat);
    await userEvent.click(await screen.findByRole('option', { name: 'Sosial' }));
    await userEvent.clear(cat);
    await userEvent.type(cat, '  ');
    await userEvent.keyboard('{Escape}');
    await userEvent.type(screen.getByLabelText('Tahun'), '2025');

    await userEvent.click(screen.getByRole('button', { name: 'Buat Layer & Simpan 12 Fitur' }));
    expect(await screen.findByRole('button', { name: 'Menyimpan…' })).toBeInTheDocument();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls.find((c) => c.url === '/layers')?.body).toMatchObject({ geomType: 'Polygon', category: 'Data Pendukung', year: 2025, style: { color: '#DE533C' },
      fields: [{ key: 'kawasan', label: 'Kawasan', type: 'text' }, { key: 'catatan', label: 'catatan', type: 'select', options: ['A'] }, { key: 'status', label: 'Status', type: 'text' }] });
    const up = new URL(`http://x${calls.find((c) => c.url.startsWith('/layers/kawasan-uji/upload'))!.url}`).searchParams;
    expect([up.get('mode'), up.get('dryRun'), up.get('tahun'), JSON.parse(up.get('map')!)]).toEqual(['append', 'false', '2025', { kawasan: 'Nama Kawasan', catatan: 'catatan' }]);
    expect(await screen.findByText('Layer Kawasan Uji dibuat dengan 12 fitur')).toBeInTheDocument();
  }, 90_000);

  it('berkas tak terbaca = galat & tombol terkunci; berkas dilepas = atribut hilang; Enter tanpa berkas diabaikan; simpan fitur gagal = layer tetap dibuat', async () => {
    let bad = true;
    const calls = mockApi({
      'POST /layers/inspect': () => (bad ? reply(400, { error: 'GeoJSON tidak berisi fitur' }) : { ...INFO, skipped: 0 }),
      'POST /layers': (r: { body: object }) => ({ ...LAYERS[6]!, ...r.body }),
      'POST /layers/kawasan-gagal/upload': reply(400, { error: '1 fitur tidak valid' }),
    });
    const onSaved = open();
    await userEvent.type(screen.getByLabelText('Nama Layer'), 'Kawasan Gagal');
    fireEvent.submit(screen.getByLabelText('Nama Layer').closest('form')!);
    expect(calls.some((c) => c.url === '/layers')).toBe(false);
    await userEvent.upload(fileInput(), FILE);
    expect(await screen.findByText('GeoJSON tidak berisi fitur')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat Layer' })).toBeDisabled();
    bad = false;
    await userEvent.upload(fileInput(), FILE);
    expect(await screen.findByLabelText('Label 1')).toHaveValue('Nama Kawasan');
    expect(screen.queryByText(/tanpa geometri dilewati/)).not.toBeInTheDocument();
    fireEvent.change(fileInput(), { target: { files: [] } });
    expect(screen.queryByLabelText('Label 1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat Layer' })).toBeDisabled();
    await userEvent.upload(fileInput(), FILE);
    await screen.findByLabelText('Label 1');
    await userEvent.click(screen.getByRole('button', { name: 'Buat Layer & Simpan 12 Fitur' }));
    expect(await screen.findByText('Layer dibuat, tetapi fitur gagal disimpan (1 fitur tidak valid). Unggah ulang lewat Unggah Data.')).toBeInTheDocument();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});
