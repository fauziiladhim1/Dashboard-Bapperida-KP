import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parseDate } from '@internationalized/date';
import { Calendar } from 'react-aria-components';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import AuditPage from '@/features/audit/HalamanAudit';
import { CalendarNav } from '@/components/common/NavigasiKalender';
import { PrefsProvider } from '@/lib/Preferensi';
import { mockApi, reply } from './Bantuan';

const row = (id: string, over: object) => ({ id, action: 'update', entity: 'feature', entityId: '9', userName: 'Rina', ip: '10.0.0.1', createdAt: '2026-11-20T03:00:00Z', ...over });
const ROWS = [
  // 5 atribut berubah: 4 ditampilkan + elipsis; label field dipakai bila ada.
  row('1', { detail: { before: { a: 1, b: '', c: null, d: 2, e: 3 }, after: { a: 2, b: 'x', c: 'y', d: 5, e: 4 } }, labels: { a: 'Nama' } }),
  row('2', { detail: { before: { a: 1 }, after: { a: 1 } } }), // tanpa perubahan: tidak bisa dikembalikan
  row('3', { detail: null }),
  row('4', { detail: { after: { x: 1, z: null } }, userName: null }), // tanpa `before`; kosong → kosong bukan perubahan
  row('5', { action: 'create', detail: { revertOf: 1 } }),
  row('6', { entity: 'layer', action: 'update' }),
  row('8', { detail: { before: {}, after: { keputusan: 'Selesai' } } }), // atribut keputusan: label dari form keputusan
  row('7', { action: 'delete', gone: true }), // fitur sudah dihapus permanen: tidak bisa dikembalikan
];

const confirm = async (name: 'Kembalikan' | 'Tidak') =>
  userEvent.click(await waitFor(() => document.querySelector<HTMLElement>(name === 'Kembalikan' ? '.swal2-confirm' : '.swal2-cancel')!));

describe('Log Aktivitas: kembalikan perubahan & rentang tanggal', () => {
  it('rincian perubahan, kembalikan (konflik, sukses, gagal, batal), saring rentang tanggal', async () => {
    let res: unknown = { conflicts: ['c'] };
    const calls = mockApi({
      'GET /audit': { total: ROWS.length, page: 1, limit: 20, data: ROWS },
      'POST /features/revert/1': () => res,
      'POST /features/revert/5': reply(409, { error: 'Fitur sudah dihapus' }),
    });
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter><AuditPage /></MemoryRouter></PrefsProvider></QueryClientProvider>);
    expect(await screen.findByText('Nama: 1 → 2; b: — → x; c: — → y; d: 2 → 5 …')).toBeInTheDocument();
    expect(screen.getByText('x: — → 1')).toBeInTheDocument();
    expect(screen.getByText('Keputusan: — → Selesai')).toBeInTheDocument();
    expect(screen.getByText('(membatalkan perubahan sebelumnya)')).toBeInTheDocument();
    // Rentang tanggal: start & end lengkap = permintaan baru dengan from/to, kembali ke halaman 1.
    const segs = [...within(screen.getByRole('group', { name: 'Rentang Tanggal' })).getAllByRole('spinbutton')];
    // Urutan segmen bawaan react-aria: bulan, hari, tahun; fokus pindah otomatis setelah segmen terisi.
    await userEvent.click(segs[0]!); await userEvent.keyboard('11012026');
    await userEvent.click(segs[3]!); await userEvent.keyboard('11302026');
    await waitFor(() => expect(calls.map((c) => c.url)).toContain('/audit?page=1&limit=20&from=2026-11-01&to=2026-11-30'));
    // Kalender rentang (popover) dengan header bulan/tahun bahasa Indonesia.
    await userEvent.click(within(screen.getByRole('group', { name: 'Rentang Tanggal' })).getByRole('button'));
    expect(await screen.findByRole('button', { name: 'Bulan' })).toHaveTextContent('November');
    await userEvent.keyboard('{Escape}');

    // Baris 1, 4, 5, 8 bisa dikembalikan; 2, 3 (tanpa perubahan), 6 (bukan fitur), 7 (dihapus permanen) tidak.
    const buttons = screen.getAllByRole('button', { name: 'Kembalikan' });
    expect(buttons).toHaveLength(4);

    await userEvent.click(buttons[0]!);
    await confirm('Kembalikan');
    expect(await screen.findByText('Tidak dikembalikan karena sudah diubah lagi: c')).toBeInTheDocument();
    res = { conflicts: [] };
    await userEvent.click(buttons[0]!);
    await confirm('Kembalikan');
    await waitFor(() => expect(calls.filter((c) => c.url === '/features/revert/1')).toHaveLength(2));
    await userEvent.click(buttons[2]!);
    await confirm('Kembalikan');
    expect(await screen.findByText('Fitur sudah dihapus')).toBeInTheDocument();
    await userEvent.click(buttons[1]!);
    await confirm('Tidak');
    expect(calls.some((c) => c.url === '/features/revert/4')).toBe(false);

  });
});

describe('CalendarNav', () => {
  it('di luar kalender tidak merender apa pun', () => {
    const { container } = render(<PrefsProvider><CalendarNav /></PrefsProvider>);
    expect(container).toBeEmptyDOMElement();
  });

  it('petak bulan & tahun (bahasa Inggris): pilih bulan, halaman tahun, pilih tahun lalu kembali ke bulan, tutup', async () => {
    localStorage.setItem('lang', 'en');
    render(<PrefsProvider><Calendar aria-label="Tanggal" defaultFocusedValue={parseDate('2026-05-10')}><CalendarNav /></Calendar></PrefsProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Month' })).getByRole('button', { name: 'Feb' }));
    expect(screen.getByRole('button', { name: 'Month' })).toHaveTextContent('February');
    await userEvent.click(screen.getByRole('button', { name: 'Year' }));
    const years = screen.getByRole('dialog', { name: 'Year' });
    expect(within(years).getByText('2016–2027')).toBeInTheDocument();
    await userEvent.click(within(years).getByRole('button', { name: '›' }));
    expect(within(years).getByText('2028–2039')).toBeInTheDocument();
    await userEvent.click(within(years).getByRole('button', { name: '‹' }));
    await userEvent.click(within(years).getByRole('button', { name: '2025' }));
    // Setelah memilih tahun, petak bulan terbuka; tombol tahun di dalamnya kembali ke petak tahun.
    const months = screen.getByRole('dialog', { name: 'Month' });
    await userEvent.click(within(months).getByRole('button', { name: /2025/ }));
    expect(screen.getByRole('dialog', { name: 'Year' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Year' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Month' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    localStorage.removeItem('lang');
  });
});
