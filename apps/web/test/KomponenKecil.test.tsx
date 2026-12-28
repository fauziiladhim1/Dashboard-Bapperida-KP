import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DateInput } from '@/components/common/IsianTanggal';
import { TagInput } from '@/components/common/IsianLabel';
import { TemplateInput } from '@/components/common/IsianTemplat';
import { PrefsProvider } from '@/lib/Preferensi';
import { dateOf } from './Bantuan';

describe('komponen isian: cabang tepi', () => {
  it('DateInput: nilai tak sah = kosong; nilai dari induk berganti = isi ikut berganti', async () => {
    function W() {
      const [v, setV] = useState<string | null>('2026-13-45');
      return <><DateInput label="Tgl" value={v} /><button type="button" onClick={() => setV('2026-02-03')}>ganti</button></>;
    }
    render(<W />);
    const g = screen.getByRole('group', { name: 'Tgl' });
    expect(dateOf(g)).toBe('');
    await userEvent.click(screen.getByRole('button', { name: 'ganti' }));
    expect(dateOf(g)).toBe('2026-02-03');
  });

  it('TagInput: nonaktif tanpa tombol hapus; isian ditambahkan saat fokus pindah, kosong diabaikan', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<TagInput label="Opsi" value={['A']} onChange={onChange} disabled />);
    expect(screen.queryByRole('button', { name: 'Hapus A' })).not.toBeInTheDocument();
    rerender(<TagInput label="Opsi" value={['A']} onChange={onChange} />);
    await userEvent.click(screen.getByRole('textbox', { name: 'Opsi' }));
    await userEvent.tab(); // kosong: tidak menambah
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Opsi' }), 'B');
    await userEvent.click(document.body);
    expect(onChange).toHaveBeenCalledWith(['A', 'B']);
  });

  it('TemplateInput: isian kosong memakai teks bawaan untuk pratinjau dan sisipan field', async () => {
    const onChange = vi.fn();
    render(<PrefsProvider><TemplateInput id="t" label="Baris" def="Ada {n}" vars={{ n: 5 }} value="" onChange={onChange} /></PrefsProvider>);
    expect(screen.getByText('Ada 5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '{n} = 5' }));
    expect(onChange).toHaveBeenCalledWith('Ada {n}{n}');
  });
});
