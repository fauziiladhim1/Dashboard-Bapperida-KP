import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { FieldsDialog } from '@/features/data/DialogField';
import { PrefsProvider } from '@/lib/Preferensi';
import type { Layer } from '@/lib/Tipe';
import { LAYERS, mockApi, reply, setDate } from './Bantuan';

const LAYER: Layer = {
  ...LAYERS[4]!,
  fields: [{ key: 'kode', label: 'Kode', type: 'text', required: true }, { key: 'jenis', label: 'Jenis', type: 'text' }, { key: 'lama', label: 'Lama', type: 'text', hidden: true }],
  style: { ...LAYERS[4]!.style, popupLines: ['Kode {kode}'] },
};

const show = (layer: Layer = LAYER) => {
  const onClose = vi.fn();
  render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter><FieldsDialog layer={layer} onClose={onClose} /></MemoryRouter></PrefsProvider></QueryClientProvider>);
  return onClose;
};

/** Pilih opsi di dropdown Pick lewat tombol pemicunya. */
const pick = async (trigger: HTMLElement, option: string) => {
  await userEvent.click(trigger);
  await userEvent.click(await screen.findByRole('option', { name: option }));
};
const addForm = () => screen.getByText('Tambah Field', { selector: 'p' }).closest('form')!;
const typeOf = (key: string) => screen.getByRole('button', { name: new RegExp(`Tipe ${key}`) });

describe('Kelola Field', () => {
  it('ubah tabel field, kolom di luar skema, baris popup; simpan', async () => {
    const calls = mockApi({
      'GET /layers/5/keys': ['kode', 'jenis', 'warna_tiang'],
      'GET /stats/layers/pju': [{ key: 'SON-T', count: 2 }, { key: null, count: 1 }, { key: 'LED', count: 3 }],
      'PATCH /layers/5': LAYER,
    });
    const onClose = show();

    // Tabel: label, urutan, wajib, popup, tampilkan lagi, ganti tipe (ke Pilihan: opsi dari data, tanpa nilai kosong).
    await userEvent.clear(screen.getByLabelText('Label kode'));
    await userEvent.type(screen.getByLabelText('Label kode'), 'Kode Tiang');
    expect(screen.getByRole('button', { name: 'Naikkan Kode Tiang' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Turunkan Kode Tiang' }));
    await userEvent.click(screen.getByRole('button', { name: 'Naikkan Kode Tiang' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Wajib Kode Tiang' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Popup Jenis' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Popup Jenis' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Popup Jenis' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tampilkan Lagi Lama' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sembunyikan Lama' }));
    await pick(typeOf('kode'), 'Desimal');
    await pick(typeOf('jenis'), 'Pilihan');
    const opts = await screen.findByLabelText('Opsi Pilihan jenis');
    expect(within(opts.parentElement!).getByText('LED')).toBeInTheDocument();
    await userEvent.type(opts, 'Mati{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Tambahkan warna_tiang ke Skema' }));

    // Baris popup: sisipkan field (di posisi kursor), tambah, hapus.
    await userEvent.click(screen.getByRole('button', { name: '{jenis} = Jenis' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tambah Baris' }));
    await userEvent.type(screen.getByLabelText('Baris 2'), 'Hubungi Dishub');
    await userEvent.click(screen.getByRole('button', { name: 'Tambah Baris' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hapus Baris 3' }));

    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const body = calls.find((c) => c.method === 'PATCH')!.body as { fields: object[]; style: { popupLines: string[] } };
    expect(body.fields).toEqual([
      { key: 'kode', label: 'Kode Tiang', type: 'number' },
      { key: 'jenis', label: 'Jenis', type: 'select', options: ['LED', 'SON-T', 'Mati'], popup: false },
      { key: 'lama', label: 'Lama', type: 'text', hidden: true },
      { key: 'warna_tiang', label: 'warna_tiang', type: 'text' },
    ]);
    expect(body.style.popupLines).toEqual(['{jenis}Kode {kode}', 'Hubungi Dishub']);
  }, 90_000); // banyak interaksi; dengan coverage di suite penuh bisa lewat 30 dtk

  it('tambah field: key dari label & divalidasi, nilai awal per tipe, field baru bisa dibuang; nilai awal diisikan', async () => {
    const calls = mockApi({
      'GET /layers/5/keys': [],
      'PATCH /layers/5': LAYER,
      'POST /layers/5/fill': ({ body }: { body: { key: string } }) => ({ updated: body.key === 'aktif' ? 4 : 0 }),
    });
    show();
    const form = addForm();
    fireEvent.submit(form); // tanpa key: diabaikan
    expect(screen.queryByLabelText('Label ')).not.toBeInTheDocument();
    await userEvent.type(within(form).getByLabelText('Key'), '1x');
    expect(screen.getByText('Key hanya huruf, angka, dan _, tidak diawali angka')).toBeInTheDocument();
    fireEvent.submit(form); // key tidak sah: diabaikan
    expect(screen.queryByLabelText('Label 1x')).not.toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText('Key'));
    await userEvent.type(within(form).getByLabelText('Key'), 'kode');
    expect(screen.getByText('Key sudah dipakai field lain')).toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText('Key'));

    // Nilai awal mengikuti tipe: tanggal, warna, desimal, ya/tidak.
    await userEvent.type(within(form).getByLabelText('Label'), 'Tgl Pasang');
    await pick(within(form).getByRole('button', { name: /Teks/ }), 'Tanggal');
    await setDate(within(form).getByRole('group', { name: 'Nilai Awal (opsional)' }), '2026-01-02');
    await setDate(within(form).getByRole('group', { name: 'Nilai Awal (opsional)' }), '');
    await pick(within(form).getByRole('button', { name: /Tanggal/ }), 'Warna');
    expect(within(form).getByLabelText('Nilai Awal (opsional)')).toHaveAttribute('placeholder', '#2563EB');
    await pick(within(form).getByRole('button', { name: /Warna/ }), 'Desimal');
    expect(within(form).getByLabelText('Nilai Awal (opsional)')).toHaveAttribute('step', 'any');
    await userEvent.type(within(form).getByLabelText('Nilai Awal (opsional)'), '5');
    await userEvent.click(within(form).getByRole('button', { name: 'Tambah Field' }));
    // Field baru (belum tersimpan) dibuang betul, termasuk nilai awalnya.
    await userEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    expect(screen.queryByLabelText('Label tgl_pasang')).not.toBeInTheDocument();

    await userEvent.type(within(form).getByLabelText('Label'), 'Aktif');
    expect(within(form).getByLabelText('Key')).toHaveValue('aktif');
    await pick(within(form).getByRole('button', { name: /Teks/ }), 'Ya/Tidak');
    await pick(within(form).getByRole('button', { name: /Nilai Awal/ }), 'Ya');
    await userEvent.click(within(form).getByRole('button', { name: 'Tambah Field' }));
    await userEvent.type(within(form).getByLabelText('Key'), 'kd_status');
    await userEvent.type(within(form).getByLabelText('Label'), 'Status Aset');
    expect(within(form).getByLabelText('Key')).toHaveValue('kd_status'); // key yang diketik sendiri tidak ikut label
    await pick(within(form).getByRole('button', { name: /Teks/ }), 'Pilihan');
    await userEvent.type(within(form).getByLabelText('Opsi Pilihan'), 'Baik{Enter}');
    await userEvent.type(within(form).getByLabelText('Nilai Awal (opsional)'), '  ');
    await userEvent.click(within(form).getByRole('button', { name: 'Tambah Field' }));

    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('4 fitur diisi nilai awal Aktif')).toBeInTheDocument();
    expect((calls.find((c) => c.method === 'PATCH')!.body as { fields: object[] }).fields.slice(3)).toEqual([
      { key: 'aktif', label: 'Aktif', type: 'boolean' },
      { key: 'kd_status', label: 'Status Aset', type: 'select', options: ['Baik'] },
    ]);
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ key: 'aktif', value: true }]);
  }, 90_000); // banyak interaksi; dengan coverage di suite penuh bisa lewat 30 dtk

  it('nilai awal tanpa fitur kosong tidak memberi notifikasi; opsi dari data gagal dimuat = kosong; simpan gagal tampil', async () => {
    let fail = true;
    const calls = mockApi({
      'GET /layers/5/keys': [],
      'GET /stats/layers/pju': reply(500, { error: 'x' }),
      'PATCH /layers/5': () => new Promise((r) => setTimeout(() => r(fail ? reply(400, { error: 'Field masih dipakai' }) : LAYER), 50)),
      'POST /layers/5/fill': { updated: 0 },
    });
    const onClose = show();
    await pick(typeOf('jenis'), 'Pilihan');
    expect(await screen.findByLabelText('Opsi Pilihan jenis')).toBeInTheDocument();
    const form = addForm();
    await userEvent.type(within(form).getByLabelText('Key'), 'catatan'); // tanpa label: label = key
    await userEvent.type(within(form).getByLabelText('Nilai Awal (opsional)'), 'baru');
    await userEvent.click(within(form).getByRole('button', { name: 'Tambah Field' }));
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByRole('button', { name: 'Menyimpan…' })).toBeInTheDocument();
    expect(await screen.findByText('Field masih dipakai')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ key: 'catatan', value: 'baru' });
    expect(screen.queryByText(/fitur diisi nilai awal/)).not.toBeInTheDocument();
  });

  it('hapus permanen: batal, gagal, berhasil', async () => {
    let fail = true;
    mockApi({
      'GET /layers/5/keys': [],
      'DELETE /layers/5/fields/jenis': () => (fail ? reply(400, { error: 'Field masih dipakai KPI' }) : { ...LAYER, cleared: 3 }),
    });
    const onClose = show({ ...LAYER, fields: [...LAYER.fields, { key: 'grup', label: 'Grup', type: 'select' }], style: { color: '#EAB308' } });
    expect(screen.getByLabelText('Opsi Pilihan grup')).toBeInTheDocument(); // Pilihan tanpa opsi
    expect(screen.queryByLabelText('Baris 1')).not.toBeInTheDocument(); // tanpa baris popup
    const drop = () => userEvent.click(screen.getByRole('button', { name: 'Hapus Permanen Jenis' }));
    await drop();
    await userEvent.click(await screen.findByRole('button', { name: 'Tidak' }));
    await drop();
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByText('Field masih dipakai KPI')).toBeInTheDocument();
    fail = false;
    await drop();
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByText('Field jenis dihapus dari 3 data')).toBeInTheDocument();
    expect(screen.queryByLabelText('Label jenis')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('layer turunan: tanpa hapus permanen dan nilai awal; 10 baris popup = tombol tambah hilang', async () => {
    mockApi({ 'GET /layers/4/keys': [] });
    show({ ...LAYERS[3]!, fields: [{ key: 'kelas', label: 'Kelas', type: 'text' }], style: { color: '#65A30D', popupLines: Array.from({ length: 10 }, (_, i) => `Baris ${i}`) } });
    expect(screen.queryByRole('button', { name: 'Hapus Permanen Kelas' })).not.toBeInTheDocument();
    expect(within(addForm()).getByLabelText('Nilai Awal (opsional)')).toBeDisabled();
    expect(screen.getByText('Layer turunan: nilai awal tidak bisa diisi di sini, isi di layer sumbernya.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tambah Baris' })).not.toBeInTheDocument();
  });
});
