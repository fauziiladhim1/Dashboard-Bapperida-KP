import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DonutTable } from '@/features/overview/panels';
import { PrefsProvider } from '@/lib/prefs';

it('DonutTable: total di tengah, sisa di luar N teratas jadi Lainnya, baris Total 100%', () => {
  const items = [{ key: 'a', label: 'Sawah', value: 60, color: '#0a0' }, { key: 'b', label: 'Hutan', value: 30, color: '#060' }];
  render(<PrefsProvider><DonutTable items={items} total={100} format={(n) => `${n} ha`} by="Kelas" center="Tutupan Lahan" /></PrefsProvider>);
  expect(screen.getAllByText('100 ha')).toHaveLength(2); // tengah donut + baris Total
  expect(screen.getByText('Lainnya')).toBeInTheDocument();
  expect(screen.getByText('10 ha')).toBeInTheDocument();
  expect(screen.getByText('100%')).toBeInTheDocument();
});
