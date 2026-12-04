import { describe, expect, it } from 'vitest';
import { parseRaw, showValue, validRaw } from '@/lib/field-types';
import { setLocale } from '@/lib/format';

describe('field-types', () => {
  it('validRaw: kosong selalu sah; Pilihan tanpa opsi menerima apa saja; tipe tanpa pola = sah', () => {
    expect(validRaw({ type: 'integer' }, '')).toBe(true);
    expect(validRaw({ type: 'select' }, 'apa saja')).toBe(true);
    expect(validRaw({ type: 'select', options: ['A'] }, 'B')).toBe(false);
    expect(validRaw({ type: 'text' }, 'x')).toBe(true);
    expect(validRaw({ type: 'integer' }, '1.5')).toBe(false);
  });
  it('parseRaw: kosong = null, angka, ya/tidak, warna huruf besar, teks apa adanya', () => {
    expect(parseRaw('number', '')).toBeNull();
    expect(parseRaw('integer', '12')).toBe(12);
    expect(parseRaw('boolean', 'Ya')).toBe(true);
    expect(parseRaw('boolean', 'tidak')).toBe(false);
    expect(parseRaw('color', '#abcdef')).toBe('#ABCDEF');
    expect(parseRaw('text', 'x')).toBe('x');
  });
  it('showValue: ya/tidak mengikuti bahasa', () => {
    expect(showValue(true)).toBe('Ya');
    expect(showValue(false)).toBe('Tidak');
    setLocale('en-GB');
    expect(showValue(true)).toBe('Yes');
    expect(showValue(false)).toBe('No');
    setLocale('id-ID');
    expect(showValue(3)).toBe('3');
  });
});
