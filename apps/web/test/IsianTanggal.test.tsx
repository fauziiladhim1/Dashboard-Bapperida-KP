import { render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { DateInput } from '@/components/common/IsianTanggal';
import { PrefsProvider } from '@/lib/Preferensi';
import { auditText, DICT } from '@/lib/Terjemahan';
import userEvent from '@testing-library/user-event';
import { dateOf, setDate } from './Bantuan';

it('DateInput: tahun parsial tidak dikirim; kosongkan = null; isi ulang = ISO', async () => {
  const fn = vi.fn();
  function W() { const [v, setV] = useState<string | null>('2026-11-01'); return <DateInput label="Tgl" value={v} onChange={(x) => { fn(x); setV(x); }} />; }
  render(<W />);
  const g = screen.getByRole('group', { name: 'Tgl' });
  await setDate(g, '');
  expect(fn.mock.calls).toEqual([[null]]);
  await setDate(g, '2026-10-05');
  expect(fn.mock.calls.at(-1)).toEqual(['2026-10-05']);
  expect(fn.mock.calls.flat().every((x) => x === null || /^2026-/.test(x))).toBe(true);
  expect(dateOf(g)).toBe('2026-10-05');
});

it('kalender: pilih tahun lalu bulan dari petak (seperti tanggal), lalu tanggal', async () => {
  const fn = vi.fn();
  render(<PrefsProvider><DateInput label="Tgl" value="2026-11-01" onChange={fn} /></PrefsProvider>);
  await userEvent.click(screen.getByRole('button', { name: /Tgl/ }));
  // Tahun dari petak (mundur 12 tahun ke 2004–2015, lalu maju), lalu bulan dari petak, lalu tanggal.
  await userEvent.click(await screen.findByRole('button', { name: 'Tahun' }));
  await userEvent.click(screen.getByRole('button', { name: '‹' }));
  await userEvent.click(screen.getByRole('button', { name: '›' }));
  await userEvent.click(screen.getByRole('button', { name: '2019' }));
  await userEvent.click(screen.getByRole('button', { name: 'Mar' }));
  await userEvent.click(within(screen.getByRole('grid')).getAllByText('5').find((el) => !el.closest('[data-outside-month]'))!);
  expect(fn).toHaveBeenLastCalledWith('2019-03-05');
});

it('log aktivitas: nama data & layer, bukan nomor; aksi massal menyebut jumlah', () => {
  const t = (k: string) => DICT.id[k as keyof typeof DICT.id];
  expect(auditText(t, { action: 'update', entity: 'feature', entityId: '62188', target: 'Tanjung - Semagung', layer: 'Ruas Jalan Kabupaten' }))
    .toBe('mengubah Tanjung - Semagung (Ruas Jalan Kabupaten)');
  expect(auditText(t, { action: 'bulk-delete', entity: 'feature', entityId: null, layer: 'PJU', detail: { ids: [1, 2, 3] } })).toBe('menghapus massal 3 fitur (PJU)');
  expect(auditText(t, { action: 'delete', entity: 'feature', entityId: '9' })).toBe('menghapus fitur #9');
});
