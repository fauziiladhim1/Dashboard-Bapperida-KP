import { describe, expect, it } from 'vitest';
import { bundleUpload, crc32 } from '@/lib/zip';

describe('zip komponen Shapefile di browser', () => {
  it('crc32 baku; .shp/.shx/.dbf lepas jadi satu .zip; berkas lain apa adanya', async () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const parts = ['jalan.dbf', 'jalan.shp', 'jalan.shx', 'catatan.txt'].map((n) => new File([n], n));
    const zip = (await bundleUpload(parts))!;
    expect([zip.name, zip.type]).toEqual(['jalan.zip', 'application/zip']);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const text = new TextDecoder().decode(bytes);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(text).toContain('jalan.shx');
    expect(text).not.toContain('catatan.txt'); // hanya komponen Shapefile
    const csv = new File(['a'], 'data.csv');
    expect(await bundleUpload([csv])).toBe(csv);
    expect(await bundleUpload([])).toBeUndefined();
    // Tanpa .shp: nama dari berkas pertama (API lalu menolak: zip harus berisi 1 .shp).
    expect((await bundleUpload([new File(['x'], 'a.dbf')]))!.name).toBe('a.zip');
  });
});
