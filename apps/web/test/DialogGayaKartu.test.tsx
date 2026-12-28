import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { CardStyleDialog } from '@/features/overview/DialogGayaKartu';
import { CardNote, CardStyleProvider } from '@/components/common/GayaKartu';
import { PrefsProvider } from '@/lib/Preferensi';

describe('CardStyleDialog', () => {
  it('kolom teks terisi teks kartu sekarang; teks yang tak diubah disimpan sebagai bawaan', async () => {
    const onSave = vi.fn();
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
      <CardStyleDialog label="Tutupan Lahan" value={{ delta: 'Naik {d}' }} foot="Sumber: SHP Audit 2024." onSave={onSave} onClose={() => {}}
        texts={{ sub: { def: '{top} kelas terluas', vars: { top: 5 } }, delta: { def: 'Bawaan {d}', vars: { d: 1 } } }} />
    </MemoryRouter></PrefsProvider></QueryClientProvider>);
    expect(screen.getByLabelText('Judul Kartu')).toHaveValue('Tutupan Lahan');
    expect(screen.getByLabelText(/Keterangan angka/i)).toHaveValue('{top} kelas terluas');
    expect(screen.getByDisplayValue('Naik {d}')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Sumber: SHP Audit 2024.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: undefined, sub: undefined, foot: undefined, delta: 'Naik {d}' }));
  });
});

describe('CardStyleDialog: templat kartu bawaan', () => {
  it('pilihan pertama = bawaan (disimpan kosong); pilihan lain tersimpan di field-nya', async () => {
    const onSave = vi.fn();
    render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
      <CardStyleDialog label="Tren" value={{}} onSave={onSave} onClose={() => {}} choices={[
        { field: 'topic', label: 'Analisis', items: [{ id: '', label: 'Otomatis' }, { id: 'jalan', label: 'Ruas Jalan' }] },
        { field: 'arrange', label: 'Penempatan', items: [{ id: 'auto', label: 'Bawaan' }, { id: 'stack', label: 'Grafik saja' }] },
      ]} />
    </MemoryRouter></PrefsProvider></QueryClientProvider>);
    expect(screen.getByRole('radio', { name: 'Otomatis' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Ruas Jalan' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Grafik saja' }));
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Penempatan' })).getByRole('radio', { name: 'Bawaan' })); // pilihan pertama = bawaan
    await userEvent.click(screen.getByRole('radio', { name: 'Grafik saja' }));
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ topic: 'jalan', arrange: 'stack' }));
  });
});

describe('CardNote', () => {
  it('catatan editor; tanpa catatan tidak merender apa pun', () => {
    const { container, rerender } = render(<PrefsProvider><CardStyleProvider value={{ note: 'Data sementara' }}><CardNote /></CardStyleProvider></PrefsProvider>);
    expect(screen.getByText('Data sementara')).toBeInTheDocument();
    rerender(<PrefsProvider><CardStyleProvider value={{}}><CardNote /></CardStyleProvider></PrefsProvider>);
    expect(container).toBeEmptyDOMElement();
  });
});
