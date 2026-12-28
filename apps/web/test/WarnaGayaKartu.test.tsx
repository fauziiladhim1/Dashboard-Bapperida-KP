import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Persons } from '@gravity-ui/icons';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { CardStyleDialog } from '@/features/overview/DialogGayaKartu';
import { CardFoot, IconChip } from '@/components/common/GayaKartu';
import { PrefsProvider } from '@/lib/Preferensi';

/** Image palsu: `src` dipasang = onload (ukuran dari `size`) atau onerror. */
const stubImage = (size?: [number, number], fail = false) =>
  vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    naturalWidth = size?.[0]; naturalHeight = size?.[1];
    set src(_: string) { queueMicrotask(() => (fail ? this.onerror!() : this.onload!())); }
  });

afterEach(() => vi.unstubAllGlobals());

const open = (over: Partial<Parameters<typeof CardStyleDialog>[0]> = {}) => {
  const props = { label: 'Titik PJU', value: {}, onSave: vi.fn(), onClose: vi.fn(), onRecipe: vi.fn(), ...over };
  const view = render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>
    <CardStyleDialog {...props} foot="Sumber: Dishub" span={6} texts={{ sub: { def: '{n} titik', vars: { n: 5 } } }}
      preview={<div><IconChip icon={Persons} /><CardFoot>Bawaan</CardFoot></div>} />
  </MemoryRouter></PrefsProvider></QueryClientProvider>);
  return { ...props, file: view.container.ownerDocument.querySelector<HTMLInputElement>('input[type=file]')! };
};

describe('CardStyleDialog: semua isian', () => {
  it('teks, ikon (pilihan & unggahan), warna tema & warna lain, sembunyikan keterangan; simpan', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as never;
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,eA==';
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const { onSave, onRecipe, file } = open();

    await userEvent.click(screen.getByRole('button', { name: /Ubah Data, Grafik/ }));
    expect(onRecipe).toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('Judul Kartu'));
    await userEvent.type(screen.getByLabelText('Judul Kartu'), 'Lampu Jalan');
    await userEvent.type(screen.getByLabelText('Catatan di Bawah Judul'), 'Data 2026');
    await userEvent.type(screen.getByLabelText('Baris Keterangan Angka'), ' terpasang');
    await userEvent.type(screen.getByLabelText('Keterangan Bawah Kartu'), '.');

    // Ikon: pilihan, bawaan, unggahan (gagal, tanpa file, ukuran tak diketahui, berhasil).
    await userEvent.click(screen.getByRole('radio', { name: 'Bulb' }));
    expect(screen.getByRole('radio', { name: 'Bulb' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Bawaan' }));
    stubImage(undefined, true);
    await userEvent.upload(file, new File(['x'], 'a.png', { type: 'image/png' }));
    expect(await screen.findByText('Gambar tidak bisa dibaca')).toBeInTheDocument();
    fireEvent.change(file, { target: { files: [] } });
    stubImage();
    await userEvent.upload(file, new File(['x'], 'a.png', { type: 'image/png' }));
    stubImage([128, 64]);
    await userEvent.upload(file, new File(['x'], 'b.svg', { type: 'image/svg+xml' }));
    await waitFor(() => expect(document.querySelectorAll('img[src^="data:image/png"]').length).toBeGreaterThanOrEqual(2)); // label unggah + pratinjau

    // Warna tema, lalu warna lain (kode tak dikenal ditolak, Enter menyimpan); klik ulang warna lain tidak mereset.
    await userEvent.click(screen.getByRole('radio', { name: 'Merah' }));
    await userEvent.click(screen.getByRole('radio', { name: /Warna Lain/ }));
    const code = screen.getByLabelText(/Warna Lain/, { selector: 'input' });
    await userEvent.clear(code);
    await userEvent.type(code, 'bukan warna');
    await userEvent.tab();
    expect(screen.getByText(/Kode warna tidak dikenali/)).toBeInTheDocument();
    await userEvent.clear(code);
    await userEvent.type(code, 'rgb(255, 0, 0){Enter}');
    expect(code).toHaveValue('#FF0000');
    await userEvent.click(screen.getByRole('radio', { name: /Warna Lain/ }));
    // Geser rona dengan keyboard = warna baru.
    screen.getAllByRole('slider', { name: /Rona Warna/ })[0]!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(code).not.toHaveValue('#FF0000');
    // Salin kode warna.
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await userEvent.click(screen.getAllByRole('button', { name: /^Salin #/ })[0]!);
    expect(writeText).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Sembunyikan Keterangan Bawah' }));
    expect(screen.queryByText('Sumber: Dishub.', { selector: 'p' })).not.toBeInTheDocument(); // pratinjau ikut tersembunyi
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Lampu Jalan', note: 'Data 2026', sub: '{n} titik terpasang', icon: 'data:image/png;base64,eA==', foot: undefined, footOff: true,
      tone: expect.stringMatching(/^#[0-9A-F]{6}$/),
    }));
  });

  it('Kembalikan Bawaan: teks & ikon bawaan, tidak ada yang disimpan; warna tema aksen = bawaan', async () => {
    const { onSave } = open({ value: { title: 'Lama', icon: 'g:Bulb', tone: 'accent', note: ' ' } });
    expect(screen.getByLabelText('Judul Kartu')).toHaveValue('Lama');
    await userEvent.click(screen.getByRole('button', { name: 'Kembalikan Bawaan' }));
    expect(screen.getByLabelText('Judul Kartu')).toHaveValue('Titik PJU');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: undefined, note: undefined, icon: undefined, tone: undefined, sub: undefined, foot: undefined }));
  });
});
