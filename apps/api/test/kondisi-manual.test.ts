import { beforeAll, expect, it } from 'vitest';
import { API, loginAs, sql } from './helpers.js';

let editor: Awaited<ReturnType<typeof loginAs>>['agent'];
beforeAll(async () => { editor = (await loginAs('editor')).agent; });

it('kondisi manual ruas SK menimpa hasil survei; kosongkan = ikut survei lagi; nilai asing ditolak', async () => {
  const { body } = await editor.post(`${API}/layers/jalan-kabupaten/features`)
    .send({ properties: { nama_ruas: 'Jl. Uji Kondisi Manual', fungsi: 'Jalan Lokal Primer (JLP)', panjang_km: 1 }, geometry: { type: 'LineString', coordinates: [[110.12, -7.85], [110.13, -7.85]] } }).expect(201);
  expect(body.properties.kondisi).toBe('Belum Disurvei');
  const set = await editor.patch(`${API}/features/${body.id}`).send({ properties: { kondisi_manual: 'Baik' } }).expect(200);
  expect(set.body.properties).toMatchObject({ kondisi: 'Baik', kondisi_survei: 'Belum Disurvei', kondisi_manual: 'Baik' });
  const clear = await editor.patch(`${API}/features/${body.id}`).send({ properties: { kondisi_manual: null } }).expect(200);
  expect(clear.body.properties.kondisi).toBe('Belum Disurvei');
  expect(clear.body.properties.kondisi_survei).toBeUndefined();
  await editor.patch(`${API}/features/${body.id}`).send({ properties: { kondisi_manual: 'Hancur' } }).expect(400);
});

it('survei dicocokkan lewat nomor ruas walau ejaan nama beda (DD1 "Pulodadi" vs SK "Polodadi")', async () => {
  const { body } = await editor.post(`${API}/layers/jalan-kabupaten/features`)
    .send({ properties: { nama_ruas: 'Polodadi - Uji Nomor', nomor_ruas: '9918', fungsi: 'Jalan Lokal Primer (JLP)', panjang_km: 1 }, geometry: { type: 'LineString', coordinates: [[110.12, -7.86], [110.13, -7.86]] } }).expect(201);
  expect(body.properties.kondisi).toBe('Belum Disurvei');
  await sql`INSERT INTO ruas_jalan (kecamatan, wilayah, tahun, ruas, nomor, baik, sedang, rusak_ringan, rusak_berat)
            VALUES ('Galur', 'Galur', 2024, 'Pulodadi - Uji Nomor', '9918', 0.1, 0, 0, 0.9)`;
  expect((await editor.get(`${API}/features/${body.id}`).expect(200)).body.properties).toMatchObject({ kondisi: 'Rusak Berat', tahun_survei: 2024 });
});
