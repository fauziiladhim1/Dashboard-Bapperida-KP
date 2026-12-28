import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TablePanel, TreemapPanel } from '@/features/overview/PanelRingkasan';
import { PrefsProvider } from '@/lib/Preferensi';

const items = [{ key: 'a', label: 'Sawah', value: 60, color: '#FFE08A' }, { key: 'b', label: 'Hutan', value: 30, color: '#1E6B2D' }];

it('TreemapPanel: sisa di luar N teratas = kotak "Lainnya (n)"; teks kontras dengan warna kotak', () => {
  render(<PrefsProvider><TreemapPanel items={items} total={100} format={(n) => `${n} ha`} hidden={3} /></PrefsProvider>);
  expect(screen.getByTitle('Lainnya (3): 10 ha (10%)')).toBeInTheDocument();
  expect(screen.getByTitle('Sawah: 60 ha (60%)').firstElementChild).toHaveStyle({ color: '#1d2420' }); // kuning muda = teks gelap
  expect(screen.getByTitle('Hutan: 30 ha (30%)').firstElementChild).toHaveStyle({ color: '#ffffff' });
});

it('TablePanel: Lainnya menyebut jumlah kategori, baris Total 100%', () => {
  render(<PrefsProvider><TablePanel items={items} total={100} format={(n) => `${n} ha`} by="Kelas" hidden={2} /></PrefsProvider>);
  expect(screen.getByText('Lainnya (2)')).toBeInTheDocument();
  expect(screen.getByText('100%')).toBeInTheDocument();
});

it('panel: Lainnya tanpa jumlah, kotak kecil tanpa teks tampak, porsi < 1%, total 0', () => {
  const tiny = [{ key: 'a', label: 'Besar', value: 997, color: '#1E6B2D' }, { key: 'b', label: 'Kecil', value: 2, color: '#FFE08A' }];
  const { unmount } = render(<PrefsProvider><TreemapPanel items={tiny} total={1000} format={String} /></PrefsProvider>);
  expect(screen.getByTitle('Lainnya: 1 (0%)')).toBeInTheDocument();
  expect(screen.getByText('Kecil')).toHaveClass('sr-only');
  unmount();
  render(<PrefsProvider><TablePanel items={tiny} total={1000} format={String} by="Kelas" /></PrefsProvider>);
  expect(screen.getByText('Lainnya')).toBeInTheDocument();
  expect(screen.getAllByText('<1%').length).toBeGreaterThan(0);
});

it('TablePanel: tanpa sisa = tanpa Lainnya; rata-rata (bukan porsi) tanpa kolom persen', () => {
  const { unmount } = render(<PrefsProvider><TablePanel items={items} total={90} format={String} by="Kelas" /></PrefsProvider>);
  expect(screen.queryByText(/Lainnya/)).not.toBeInTheDocument();
  unmount();
  render(<PrefsProvider><TablePanel items={items} total={45} format={String} by="Kelas" additive={false} /></PrefsProvider>);
  expect(screen.queryByText(/%/)).not.toBeInTheDocument();
});
