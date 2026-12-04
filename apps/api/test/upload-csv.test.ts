import { beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../src/modules/upload.js';
import { API, loginAs, makeApp } from './helpers.js';

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];
let editor: Agent;
beforeAll(async () => { editor = (await loginAs('editor', makeApp({ upload: 100 }))).agent; });
const up = (csv: string, q = '?dryRun=true') => editor.post(`${API}/layers/pju/upload${q}`).attach('file', Buffer.from(csv), 'pju.csv');

describe('unggah CSV', () => {
  it('parseCsv: kutip, "" di dalam kutip, CRLF, BOM, pemisah ; (Excel Indonesia)', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('nama;lat;lon\nA;-7,85;110,15\n\n')).toEqual([['nama', 'lat', 'lon'], ['A', '-7,85', '110,15']]);
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]); // baris terakhir tanpa newline
  });

  it('lat/lon (desimal koma) dan WKT ekspor aplikasi; baris tanpa geometri dilewati; lalu ditambahkan', async () => {
    const latlon = await up('nama;daya_watt;lat;lon\nPJU-A;60;-7,85;110,15\nPJU-B;90;;\n').expect(200);
    expect(latlon.body).toMatchObject({ count: 1, skipped: 1 });
    expect(latlon.body.sample.features[0].geometry.coordinates).toEqual([110.15, -7.85]);
    const csv = 'id,nama,daya_watt,tahun_data,diperbarui,geometry_wkt\n1,PJU-W,60,2026,2026-11-30,POINT(110.16 -7.86)\n';
    const before = (await editor.get(`${API}/layers/pju/features`)).body.total;
    expect((await up(csv, '?mode=append').expect(201)).body).toMatchObject({ count: 1, columns: expect.not.arrayContaining(['id', 'geometry_wkt']) });
    expect((await editor.get(`${API}/layers/pju/features`)).body.total).toBe(before + 1);
  });

  it('tanpa kolom geometri atau WKT rusak = 400', async () => {
    expect((await up('nama\nA\n').expect(400)).body.error).toMatch(/geometry_wkt/);
    expect((await up('nama,wkt\nA,POINT(oops)\n').expect(400)).body.error).toMatch(/WKT/);
    expect((await up('nama,lat,lon\n').expect(400)).body.error).toBe('CSV kosong atau tanpa baris data');
    expect((await up('nama,wkt\nA,\n').expect(400)).body.error).toBe('CSV tidak berisi baris bergeometri');
  });

  it('field ya/tidak: teks ya dan angka dikoersi, teks lain ditolak', async () => {
    const admin = (await loginAs('superadmin')).agent;
    const l = (await admin.post(`${API}/layers`).send({ slug: 'uji-bool', name: 'Uji Bool', category: 'Data Pendukung', geomType: 'Point', style: { color: '#123456' },
      fields: [{ key: 'aktif', label: 'Aktif', type: 'boolean' }] }).expect(201)).body;
    const pt = { type: 'Point', coordinates: [110.16, -7.86] };
    const gj = (vals: unknown[]) => Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: vals.map((aktif) => ({ type: 'Feature', geometry: pt, properties: { aktif } })) }));
    const send = (vals: unknown[]) => editor.post(`${API}/layers/uji-bool/upload?dryRun=true`).attach('file', gj(vals), 'b.geojson');
    const ok = await send(['ya', 0, true]).expect(200);
    expect(ok.body.sample.features.map((f: { properties: { aktif: unknown } }) => f.properties.aktif)).toEqual([true, false, true]);
    await send(['mungkin']).expect(400);
    await admin.delete(`${API}/layers/${l.id}`).expect(204);
  });
});

describe('baca berkas untuk Layer Baru', () => {
  const inspect = (buf: string, name: string) => editor.post(`${API}/layers/inspect`).attach('file', Buffer.from(buf), name);
  const gj = (features: object[]) => JSON.stringify({ type: 'FeatureCollection', features });

  it('GeoJSON: tipe geometri dari fitur, kolom gabungan, angka (termasuk teks angka) vs teks', async () => {
    const r = await inspect(gj([
      { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[[[110.1, -7.8], [110.2, -7.8], [110.2, -7.9], [110.1, -7.8]]]] }, properties: { nama: 'A', luas: 12, kode: '07' } },
      { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[110.1, -7.8], [110.2, -7.8], [110.2, -7.9], [110.1, -7.8]]] }, properties: { nama: 'B', luas: '3.5', desimal_koma: '1,5' } },
      { type: 'Feature', geometry: null, properties: { nama: 'C' } },
    ]), 'kawasan.geojson').expect(200);
    expect(r.body).toMatchObject({ geomType: 'Polygon', count: 2, skipped: 1, columns: ['nama', 'luas', 'kode', 'desimal_koma'],
      types: { nama: 'text', luas: 'number', kode: 'number', desimal_koma: 'text' } });
    expect(r.body.sample.features).toHaveLength(2);
  });

  it('CSV titik; tanpa geometri dan geometri campuran ditolak', async () => {
    expect((await inspect('nama,lat,lon\nA,-7.85,110.15\n', 'titik.csv').expect(200)).body).toMatchObject({ geomType: 'Point', count: 1, columns: ['nama'] });
    expect((await inspect(gj([{ type: 'Feature', geometry: null, properties: {} }]), 'kosong.geojson').expect(400)).body.error).toBe('GeoJSON tidak berisi fitur');
    const mixed = await inspect(gj([
      { type: 'Feature', geometry: { type: 'Point', coordinates: [110.1, -7.8] }, properties: {} },
      { type: 'Feature', geometry: { type: 'LineString', coordinates: [[110.1, -7.8], [110.2, -7.9]] }, properties: {} },
    ]), 'campur.geojson').expect(400);
    expect(mixed.body.error).toMatch(/1 fitur tidak valid.*LineString, layer butuh Point/);
  });
});
