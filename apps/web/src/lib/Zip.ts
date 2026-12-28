/**
 * Arsip .zip tanpa kompresi (metode "stored") dari beberapa berkas: dipakai untuk mengirim komponen Shapefile lepas
 * (.shp, .shx, .dbf, .prj) sebagai satu .zip ke API, yang hanya menerima Shapefile dalam .zip.
 */
// ponytail: tanpa kompresi & tanpa ZIP64 (maks 4 GB); berkas unggahan dibatasi 50 MB oleh API.
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export async function zipFiles(files: File[], name: string): Promise<File> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.arrayBuffer());
    const fname = enc.encode(f.name);
    const crc = crc32(data);
    // Header lokal (30 byte) & entri direktori pusat (46 byte), little-endian; metode 0, flag 0x0800 = nama UTF-8.
    const local = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, fname.length, 2]]
      .forEach(([o, v, n]) => (n === 4 ? local.setUint32(o!, v!, true) : local.setUint16(o!, v!, true)));
    const dir = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, fname.length, 2], [42, offset, 4]]
      .forEach(([o, v, n]) => (n === 4 ? dir.setUint32(o!, v!, true) : dir.setUint16(o!, v!, true)));
    parts.push(new Uint8Array(local.buffer), fname, data);
    central.push(new Uint8Array(dir.buffer), fname);
    offset += 30 + fname.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, offset, 4]]
    .forEach(([o, v, n]) => (n === 4 ? end.setUint32(o!, v!, true) : end.setUint16(o!, v!, true)));
  return new File([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], name, { type: 'application/zip' });
}

/** Komponen Shapefile lepas -> satu .zip bernama sesuai .shp; selain itu berkas pertama apa adanya. */
export const SHP_PARTS = /\.(shp|shx|dbf|prj|cpg)$/i;
export async function bundleUpload(files: File[]): Promise<File | undefined> {
  const shp = files.filter((f) => SHP_PARTS.test(f.name));
  if (!shp.length) return files[0];
  const base = (shp.find((f) => /\.shp$/i.test(f.name)) ?? shp[0]!).name.replace(SHP_PARTS, '');
  return zipFiles(shp, `${base}.zip`);
}
