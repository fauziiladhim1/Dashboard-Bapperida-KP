import { beforeAll, expect, it } from 'vitest';
import { API, loginAs } from './helpers.js';

let editor: Awaited<ReturnType<typeof loginAs>>['agent'];
beforeAll(async () => { editor = (await loginAs('editor')).agent; });

it('kondisi ruas SK = atribut biasa: diisi & diubah langsung; nilai di luar opsi ditolak; tanpa kolom km/tahun survei', async () => {
  const { body } = await editor.post(`${API}/layers/jalan-kabupaten/features`)
    .send({ properties: { nama_ruas: 'Jl. Uji Kondisi', fungsi: 'Jalan Lokal Primer (JLP)', panjang_km: 1, kondisi: 'Sedang' }, geometry: { type: 'LineString', coordinates: [[110.12, -7.85], [110.13, -7.85]] } }).expect(201);
  expect(body.properties.kondisi).toBe('Sedang');
  const set = await editor.patch(`${API}/features/${body.id}`).send({ properties: { kondisi: 'Rusak Berat' } }).expect(200);
  expect(set.body.properties.kondisi).toBe('Rusak Berat');
  await editor.patch(`${API}/features/${body.id}`).send({ properties: { kondisi: 'Hancur' } }).expect(400);
  const layer = (await editor.get(`${API}/layers`).expect(200)).body.find((l: { slug: string }) => l.slug === 'jalan-kabupaten');
  expect(layer.fields.map((f: { key: string }) => f.key)).not.toEqual(expect.arrayContaining(['baik_km', 'tahun_survei']));
});
