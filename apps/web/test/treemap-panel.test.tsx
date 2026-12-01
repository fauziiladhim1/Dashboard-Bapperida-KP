import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TablePanel, TreemapPanel } from '@/features/overview/panels';
import { PrefsProvider } from '@/lib/prefs';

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
