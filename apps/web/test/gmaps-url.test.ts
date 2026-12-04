import { expect, it } from 'vitest';
import { gmapsUrl, searchByName } from '@/components/map/MapOverlays';

it('gmapsUrl: nama hanya untuk tempat terdaftar (titik wisata), selain itu koordinat', () => {
  const q = (u: string) => new URL(u).searchParams.get('query');
  expect(q(gmapsUrl({ nama: 'Pantai Glagah', kalurahan: 'Glagah' }, -7.9, 110.07, true))).toBe('Pantai Glagah, Kulon Progo');
  expect(q(gmapsUrl({ nama: 'PJU 12' }, -7.9, 110.07))).toBe('-7.9,110.07');
  expect(q(gmapsUrl({}, -7.85, 110.16, true))).toBe('-7.85,110.16');
  expect(searchByName({ geomType: 'Point', category: 'Pariwisata' })).toBe(true);
  expect(searchByName({ geomType: 'Polygon', category: 'Pariwisata' })).toBe(false);
  expect(searchByName({ geomType: 'Point', category: 'Infrastruktur' })).toBe(false);
});

it('gmapsUrl: tanpa nama dan koordinat = cari Kulon Progo', () => {
  expect(new URL(gmapsUrl({})).searchParams.get('query')).toBe('Kulon Progo');
});
