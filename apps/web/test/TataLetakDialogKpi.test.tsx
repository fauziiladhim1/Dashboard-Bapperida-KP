import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { KpiDialog } from '@/features/overview/DialogKpi';
import { PrefsProvider } from '@/lib/Preferensi';
import type { CustomKpi } from '@/lib/Tipe';
import { LAYERS, mockApi } from './Bantuan';

const KPI: CustomKpi = { id: 7, label: 'PJU per kondisi', layerSlug: 'pju', measure: 'count', sumField: null, byField: 'kondisi', by2Field: null, chart2: 'line', whereField: null, whereEq: null, unit: null, warn: false, chart: 'auto', sort: 'desc', topN: null, sortOrder: 100 };

describe('builder KPI: grafik kedua, lebar & penempatan', () => {
  it('grafik kedua (pilih, bentuk, kosongkan, seret); lebar lewat tombol, keyboard & seret; simpan ke tata letak', async () => {
    const calls = mockApi({ 'GET /stats/layers/pju': [{ key: 'Menyala', count: 3, lengthKm: 0, areaHa: 0 }], 'PATCH /kpi/7': KPI });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
      <KpiDialog kpi={KPI} note="Kartu bawaan diganti resep ini." all={LAYERS} layers={LAYERS} span={4} onClose={() => {}} onSaved={onSaved} />
    </MemoryRouter></PrefsProvider></QueryClientProvider>);
    expect(screen.getByText('Kartu bawaan diganti resep ini.')).toBeInTheDocument();

    // Grafik kedua: pilih atribut, ganti bentuk, kosongkan, lalu seret chip (chip ukuran ditolak rak rincian).
    await userEvent.click(screen.getByRole('button', { name: /Grafik Kedua/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Kode' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Batang (peringkat)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Kosongkan Grafik Kedua' }));
    const shelf = screen.getByText('Grafik Kedua', { selector: 'span' }).nextElementSibling!;
    const drop = (pill: object) => fireEvent.drop(shelf, { dataTransfer: { getData: () => JSON.stringify(pill) } });
    drop({ kind: 'measure', id: 'count', name: 'Jumlah' });
    expect(screen.queryByRole('button', { name: 'Kosongkan Grafik Kedua' })).not.toBeInTheDocument();
    drop({ kind: 'dim', id: 'kode', name: 'Kode' });
    expect(screen.getByRole('button', { name: 'Kosongkan Grafik Kedua' })).toBeInTheDocument();

    // Lebar: tombol, keyboard (batas kiri/kanan), seret pegangan; penempatan isi.
    await userEvent.click(screen.getByRole('radio', { name: '12 dari 12 kolom' }));
    const handle = screen.getByRole('slider', { name: 'Lebar' });
    expect(handle).toHaveAttribute('aria-valuenow', '12');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '12');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    fireEvent.keyDown(handle, { key: 'Enter' });
    expect(handle).toHaveAttribute('aria-valuenow', '8');
    handle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 100 });
    fireEvent.pointerUp(handle);
    fireEvent.pointerMove(handle, { clientX: 2000 }); // setelah dilepas: tidak berubah lagi
    expect(handle).toHaveAttribute('aria-valuenow', '4');
    await userEvent.click(screen.getByRole('radio', { name: 'Sorotan: Angka Besar + Tren' }));

    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7, 4, 'hero'));
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ by2Field: 'kode', chart2: 'bar' });
  });
});
