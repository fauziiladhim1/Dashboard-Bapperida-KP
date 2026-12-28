import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import './TiruanPeta';
import type { Layer } from '@/lib/Tipe';
import { LAYERS, mockApi, page, renderAt, user } from './Bantuan';

const TIPE: Layer = {
  ...LAYERS[6]!, id: 90, slug: 'uji-tipe', name: 'Uji Tipe', year: null,
  fields: [
    { key: 'aktif', label: 'Aktif', type: 'boolean' }, { key: 'tgl', label: 'Tanggal', type: 'date' }, { key: 'waktu', label: 'Waktu', type: 'datetime' },
    { key: 'jam', label: 'Jam', type: 'time' }, { key: 'umur', label: 'Umur', type: 'integer' }, { key: 'catatan', label: 'Catatan', type: 'text' },
    { key: 'warna', label: 'Warna', type: 'color' }, { key: 'web', label: 'Situs', type: 'url' }, { key: 'kode', label: 'Kode', type: 'uuid' },
  ],
};
const DETAIL = (props: Record<string, unknown>) => ({
  type: 'Feature', id: '3', slug: 'uji-tipe', properties: props, geometry: { type: 'Point', coordinates: [110.1, -7.8] }, media: [], createdAt: '', updatedAt: '2026-11-02T00:00:00.000Z',
});
const routes = (role: 'editor' | 'viewer', detail: unknown, extra: Record<string, unknown> = {}) => ({
  'GET /auth/me': { user: user(role) }, 'GET /layers': [...LAYERS, TIPE], 'GET /stats/kecamatan': [], 'GET /layers/uji-tipe/features': page([]), 'GET /features/3': detail, ...extra,
});
const dialog = () => screen.findByRole('dialog', {}, { timeout: 5000 });

describe('form fitur: input per tipe field', () => {
  it('ubah: ya/tidak, tanggal-waktu, jam, bilangan bulat, catatan panjang, warna, URL; tersimpan sesuai tipe', async () => {
    const calls = mockApi(routes('editor', DETAIL({ aktif: true, tgl: '2026-01-02', waktu: '2026-01-02 03:04:05', jam: '08:30', umur: 12, catatan: 'Lama', warna: '#123456', web: 'https://a.id', kode: 'x-1' }),
      { 'PATCH /features/3': DETAIL({}) }));
    renderAt('/data/uji-tipe?edit=3');
    const d = await dialog();
    expect(await within(d).findByLabelText('Waktu')).toHaveValue('2026-01-02T03:04');
    expect(within(d).getByLabelText('Jam')).toHaveValue('08:30');
    expect(within(d).getByLabelText('Catatan').tagName).toBe('TEXTAREA');
    expect(within(d).getByLabelText('Kode')).toHaveValue('x-1'); // UUID lama tidak diganti
    const color = within(d).getByLabelText('Warna', { selector: 'input' });
    await userEvent.clear(color);
    await userEvent.type(color, '#abcdef{Enter}');
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      properties: { aktif: true, tgl: '2026-01-02', waktu: '2026-01-02T03:04', jam: '08:30', umur: 12, catatan: 'Lama', warna: '#ABCDEF', web: 'https://a.id', kode: 'x-1' },
    }));
  });

  it('baru: UUID acak terisi; lihat saja: warna sebagai teks (kosong = –)', async () => {
    mockApi(routes('editor', DETAIL({})));
    const { unmount } = renderAt('/data/uji-tipe?edit=new');
    const d = await dialog();
    expect((await within(d).findByLabelText('Kode') as HTMLInputElement).value).toMatch(/^[0-9a-f-]{36}$/);
    unmount();
    mockApi(routes('viewer', DETAIL({ warna: '#123456' })));
    const v = renderAt('/data/uji-tipe?edit=3');
    expect(await within(await dialog()).findByText('#123456')).toBeInTheDocument();
    v.unmount();
    mockApi(routes('viewer', DETAIL({})));
    renderAt('/data/uji-tipe?edit=3');
    const empty = await dialog();
    expect(await within(empty).findByText('Warna')).toBeInTheDocument();
    expect(within(empty).getAllByText('–').length).toBeGreaterThan(0);
  });
});

describe('form fitur: kosongkan kondisi', () => {
  it('kondisi dikosongkan = null', async () => {
    const KONDISI: Layer = { ...TIPE, slug: 'uji-tipe', fields: [{ key: 'kondisi', label: 'Kondisi', type: 'select', options: ['Baik', 'Rusak'] }] };
    const calls = mockApi({ ...routes('editor', DETAIL({ kondisi: 'Baik' }), { 'PATCH /features/3': DETAIL({}) }), 'GET /layers': [...LAYERS, KONDISI] });
    const { unmount } = renderAt('/data/uji-tipe?edit=3');
    const d = await dialog();
    (await within(d).findByRole('button', { name: /Kondisi/ })).focus();
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(within(d).getByRole('button', { name: 'Simpan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ya, simpan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ properties: { kondisi: null } }));
    unmount();

  });
});
