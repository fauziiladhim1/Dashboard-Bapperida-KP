import shpwrite from '@mapbox/shp-write';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb, type Sql } from '../src/db/client.js';
import { writeArrayBuffer } from 'geotiff';
import { run } from '../src/db/inarisk.js';
import { kawasanRows } from '../src/modules/stats.js';
import { parseLpju, parseRuasSk } from '../src/db/parse.js';
import { API, createUser, env, loginAs, PASSWORD, sql, WATES } from './helpers.js';

type Agent = Awaited<ReturnType<typeof loginAs>>['agent'];
let editor: Agent;
let viewer: Agent;
const road = { type: 'LineString' as const, coordinates: [[110.12, -7.85], [110.18, -7.85]] };

beforeAll(async () => {
  editor = (await loginAs('editor')).agent;
  viewer = (await loginAs('viewer')).agent;
});
// DB tes dipakai bersama semua file (berurutan): data uji di sini dihapus agar hitungan tes lain tidak berubah.
afterAll(async () => {
  await sql`DELETE FROM features WHERE properties->>'kalurahan' = 'Gapsatu' OR properties->>'nama' = 'G1'
    OR properties->>'nama_ruas' IN ('Gap - Uji', 'Sk - Mentah') OR properties->>'kecamatan' = 'UjiBencana'
    OR layer_id = (SELECT id FROM layers WHERE slug = 'potensi-bencana')`;
});

describe('parse: kolom DBF kosong', () => {
  it('LPJU tanpa jenis lampu; ruas SK tanpa kapanewon/nomor', () => {
    expect(parseLpju({}).jenis_lampu).toBe('Tidak Tercatat');
    expect(parseRuasSk({})).toMatchObject({ nomor_ruas: null, kapanewon: null, kecamatan: null, nama_ruas: null, fungsi: null });
    expect(parseRuasSk({ Nomor_Ruas: 'x' }).nomor_ruas).toBeNull();
  });
});

describe('auth /me', () => {
  it('galat database saat memeriksa sesi = 500, bukan dianggap tamu', async () => {
    const { email } = await createUser('viewer');
    const login = await request(createApp({ sql, env, log: () => undefined })).post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
    const cookie = String(login.headers['set-cookie']).split(';')[0]!;
    const dead = createDb('postgres://x:y@127.0.0.1:1/none', 1);
    await request(createApp({ sql: dead, env, log: () => undefined })).get(`${API}/auth/me`).set('Cookie', cookie).expect(500);
    await dead.end();
  });
});

describe('stats & tabel ruas: cabang filter', () => {
  it('sum, where tanpa eq, kecamatan + sum; batas kabupaten', async () => {
    await editor.post(`${API}/layers/batas-administrasi/features`).send({ properties: { kecamatan: 'Wates', kalurahan: 'Gapsatu' }, geometry: WATES }).expect(201);
    await editor.post(`${API}/layers/pju/features`).send({ properties: { nama: 'G1', jenis_lampu: 'LED', daya_watt: 60 }, geometry: { type: 'Point', coordinates: [110.15, -7.85] } }).expect(201);
    const total = (await viewer.get(`${API}/stats/layers/pju?by=nama&sum=daya_watt`).expect(200)).body;
    expect(total.find((r: { key: string }) => r.key === 'G1').value).toBe(60);
    // where tanpa eq diabaikan (tidak menyaring).
    const noEq = (await viewer.get(`${API}/stats/layers/pju?by=nama&where=nama`).expect(200)).body;
    expect(noEq.some((r: { key: string }) => r.key === 'G1')).toBe(true);
    // where + eq: hanya fitur yang cocok.
    expect((await viewer.get(`${API}/stats/layers/pju?by=nama&where=nama&eq=G1`).expect(200)).body).toEqual([expect.objectContaining({ key: 'G1', count: 1 })]);
    // eq tanpa where juga diabaikan.
    const noWhere = (await viewer.get(`${API}/stats/layers/pju?by=nama&eq=tidak-ada`).expect(200)).body;
    expect(noWhere.some((r: { key: string }) => r.key === 'G1')).toBe(true);
    const clipped = (await viewer.get(`${API}/stats/layers/pju?by=nama&sum=daya_watt&kecamatan=Wates`).expect(200)).body;
    expect(clipped.find((r: { key: string }) => r.key === 'G1').value).toBe(60);
    const prio = await viewer.get(`${API}/stats/prioritas`).expect(200);
    expect(prio.headers['cache-control']).toBe('private, no-cache');
    expect(prio.body.type).toBe('FeatureCollection');
    expect(prio.body.sumber).toContain('batas-administrasi');
    expect(prio.body.features[0].properties).toMatchObject({ kalurahan: expect.any(String), kecamatan: expect.any(String), miskin: expect.any(Object), tetangga: expect.any(Array), fasilitas: expect.any(Object) });
    expect(prio.body.features[0].properties).toHaveProperty('sekolahKm');
  });

  it('kawasan strategis: overlay per kawasan + pembanding kabupaten, cache per versi data', async () => {
    await editor.post(`${API}/layers/kawasan-strategis/features`).send({ properties: { nama: 'G1', jenis: 'SRS' }, geometry: WATES }).expect(201);
    const res = await viewer.get(`${API}/stats/kawasan`).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-cache');
    expect(res.body.sumber).toContain('kawasan-strategis');
    expect(res.body.kabupaten).toHaveProperty('luasHa');
    const g1 = res.body.kawasan.features.find((f: { properties: { nama: string } }) => f.properties.nama === 'G1');
    expect(g1.properties).toMatchObject({ grup: 'kawasan-strategis', tutupan: expect.any(Object), tinggi: expect.any(Object), kalurahan: expect.any(Array), fasilitas: expect.any(Object), jalan: expect.any(Object) });
    // Data tidak berubah: jawaban kedua dari cache (objek yang sama).
    expect((await viewer.get(`${API}/stats/kawasan`).expect(200)).body).toEqual(res.body);
  });

  it('kawasan strategis: perhitungan gagal tidak disimpan, panggilan berikutnya mencoba lagi', async () => {
    const begin = vi.fn(() => Promise.reject(new Error('putus')));
    const fake = Object.assign(async () => [{ v: null }], { begin }) as unknown as Sql;
    await expect(kawasanRows(fake)).rejects.toThrow('putus');
    await expect(kawasanRows(fake)).rejects.toThrow('putus');
    expect(begin).toHaveBeenCalledTimes(2);
  });

  it('ruas SK tanpa tahun (survei terakhir); tabel ruas lama tidak ada lagi', async () => {
    await editor.post(`${API}/layers/jalan-kabupaten/features`).send({ properties: { nama_ruas: 'Gap - Uji', panjang_km: 2 }, geometry: road }).expect(201);
    const jalan = (await viewer.get(`${API}/stats/layers/jalan-kabupaten?sum=panjang_km`).expect(200)).body;
    expect(jalan.some((r: { value: number }) => r.value >= 2)).toBe(true);
    await viewer.get(`${API}/tables/ruas-jalan`).expect(404);
  });
});

describe('upload SHP SK jalan mentah', () => {
  it('kolom Nama_Ruas/Kapanewon/Panjang dipetakan ke atribut layer', async () => {
    const geojson = { type: 'FeatureCollection' as const, features: [
      { type: 'Feature' as const, properties: { Nama_Ruas: 'Sk - Mentah', Nomor_Ruas: 7, Sub_Ruas: 1, Kapanewon: '901 Wates', Panjang: 1.5 }, geometry: road },
    ] };
    const zip = Buffer.from(await shpwrite.zip(geojson, { outputType: 'nodebuffer' } as never) as unknown as ArrayBuffer);
    const res = await editor.post(`${API}/layers/jalan-kabupaten/upload?mode=append&dryRun=true`).attach('file', zip, 'jalan.zip').expect(200);
    expect(res.body).toBeTruthy();
    await editor.post(`${API}/layers/jalan-kabupaten/upload?mode=append`).attach('file', zip, 'jalan.zip').expect(201);
    const [f] = await sql<{ p: Record<string, unknown> }[]>`SELECT properties AS p FROM features WHERE properties->>'nama_ruas' = 'Sk - Mentah'`;
    expect(f!.p).toMatchObject({ nomor_ruas: '7.1', kapanewon: 'Wates', kecamatan: 'Wates', panjang_km: 1.5 });
  });
});

describe('inarisk: unduh raster BNPB lalu tulis zona potensi-bencana', () => {
  const KEC = 'UjiBencana';
  // Kalurahan uji di atas kotak raster 4×4 piksel 0,005° (110.10–110.12 × -7.92–-7.90).
  const box = [[[110.1, -7.92], [110.12, -7.92], [110.12, -7.9], [110.1, -7.9], [110.1, -7.92]]];
  /** GeoTIFF float 4×4: kiri Rendah, tengah Sedang, kanan Tinggi; satu piksel tanpa data. */
  const tiff = () => writeArrayBuffer(new Float32Array([0.1, 0.5, 0.9, 0.9, 0.1, 0.5, 0.9, 0.9, 0.1, -1, 0.9, 0.9, 0.1, 0.5, 0.9, 0.9]), {
    width: 4, height: 4, ModelPixelScale: [0.005, 0.005, 0], ModelTiepoint: [0, 0, 0, 110.1, -7.9, 0],
    GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, SampleFormat: [3], BitsPerSample: [32],
  } as never);

  it('batas administrasi kosong ditolak', async () => {
    const empty = Object.assign(async () => [{ b: null }], { unsafe: () => '' }) as unknown as Sql;
    await expect(run(empty)).rejects.toThrow(/batas-administrasi kosong/);
  });

  it('raster diunduh (HTTP gagal dicoba ulang), dijadikan zona per kelas, menggantikan fitur lama', async () => {
    await editor.post(`${API}/layers/batas-administrasi/features`).send({ properties: { kecamatan: KEC, kalurahan: 'K0' }, geometry: { type: 'Polygon', coordinates: box } }).expect(201);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    let failedOnce = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('layer_bahaya_banjir') && !failedOnce) { failedOnce = true; return new Response('', { status: 502 }); }
      return new Response(tiff());
    });
    await run(sql);
    vi.restoreAllMocks();
    const rows = await sql<{ p: Record<string, unknown> }[]>`
      SELECT f.properties AS p FROM features f JOIN layers l ON l.id = f.layer_id AND l.slug = 'potensi-bencana'
      WHERE f.properties->>'kecamatan' = ${KEC} AND f.properties->>'jenis_bahaya' = 'Banjir' ORDER BY f.properties->>'kelas'`;
    expect(rows.map((r) => r.p.kelas)).toEqual(['Rendah', 'Sedang', 'Tinggi']);
    expect(rows[0]!.p).toMatchObject({ kalurahan: 'K0', sumber: 'InaRISK BNPB', luas_ha: expect.any(Number) });
    expect(failedOnce).toBe(true);
  }, 30_000);

  it('BNPB gagal terus: dilaporkan dengan nama layanan, database tidak berubah', async () => {
    const before = await sql`SELECT count(*)::int AS n FROM features f JOIN layers l ON l.id = f.layer_id AND l.slug = 'potensi-bencana'`;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 500 }));
    await expect(run(sql)).rejects.toThrow(/layer_bahaya_banjir: HTTP 500/);
    expect(fetchMock.mock.calls.length).toBe(3);
    vi.restoreAllMocks();
    expect(await sql`SELECT count(*)::int AS n FROM features f JOIN layers l ON l.id = f.layer_id AND l.slug = 'potensi-bencana'`).toEqual(before);
  }, 30_000);
});

describe('cabang lama: dana keputusan, cache keterpaparan', () => {
  it('decision-funds: unik, di-trim, tanpa nilai kosong', async () => {
    const lid = sql`(SELECT id FROM layers WHERE slug = 'utilitas-umum')`;
    await sql`INSERT INTO features_all (layer_id, properties, geom) VALUES
      (${lid}, ${sql.json({ nama: 'G1', sumber_dana: ' DAK ' })}, ST_SetSRID(ST_MakePoint(110.15, -7.85), 4326)),
      (${lid}, ${sql.json({ nama: 'G1', sumber_dana: '' })}, ST_SetSRID(ST_MakePoint(110.15, -7.85), 4326))`;
    const funds = (await viewer.get(`${API}/decision-funds`).expect(200)).body as string[];
    expect(funds).toContain('DAK');
    expect(funds).not.toContain('');
  });

  it('gambar yang runtuh jadi kosong ditolak (area segaris, garis berimpit); area sah tersimpan valid', async () => {
    const flat = { type: 'Polygon', coordinates: [[[110.1, -7.8], [110.2, -7.8], [110.3, -7.8], [110.1, -7.8]]] };
    const res = await editor.post(`${API}/layers/catatan-area/features`).send({ properties: { judul: 'G1' }, geometry: flat }).expect(400);
    expect(res.body.error).toMatch(/nol/);
    const ok = (await editor.post(`${API}/layers/catatan-garis/features`).send({ properties: { judul: 'G1' }, geometry: { type: 'LineString', coordinates: [[110.1, -7.8], [110.2, -7.9]] } }).expect(201)).body;
    await editor.patch(`${API}/features/${ok.id}`).send({ geometry: { type: 'LineString', coordinates: [[110.1, -7.8], [110.1, -7.8]] } }).expect(400);
    // Area berpotongan sendiri (dasi kupu-kupu) dirapikan server jadi multipoligon valid, bukan ditolak.
    const bow = { type: 'Polygon', coordinates: [[[110.1, -7.8], [110.2, -7.9], [110.2, -7.8], [110.1, -7.9], [110.1, -7.8]]] };
    const b = (await editor.post(`${API}/layers/catatan-area/features`).send({ properties: { judul: 'G1' }, geometry: bow }).expect(201)).body;
    const [v] = await sql`SELECT ST_IsValid(geom) AS valid, ST_NumGeometries(geom)::int AS n FROM features WHERE id = ${b.id}`;
    expect(v).toEqual({ valid: true, n: 2 });
    await sql`DELETE FROM features_all WHERE properties->>'judul' = 'G1'`;
  });

  it('cache keterpaparan: permintaan sama dari cache; lebih dari 50 kunci dikosongkan', async () => {
    const a = (await viewer.get(`${API}/stats/exposure?kecamatan=Cache0`).expect(200)).body;
    expect((await viewer.get(`${API}/stats/exposure?kecamatan=Cache0`).expect(200)).body).toEqual(a);
    for (let i = 1; i <= 52; i++) await viewer.get(`${API}/stats/exposure?kecamatan=Cache${i}`).expect(200);
  }, 60_000);

  it('cache statistik per kecamatan: batal saat fitur berubah; lebih dari 200 kunci dikosongkan', async () => {
    await editor.post(`${API}/layers/batas-administrasi/features`).send({ properties: { kecamatan: 'CacheKec', kalurahan: 'Gapsatu' }, geometry: WATES }).expect(201);
    const url = `${API}/stats/layers/tutupan-lahan?kecamatan=CacheKec`;
    const before = (await viewer.get(url).expect(200)).body;
    expect((await viewer.get(url).expect(200)).body).toEqual(before); // dari cache
    const poly = { type: 'Polygon', coordinates: [[[110.1, -7.9], [110.3, -7.9], [110.3, -7.8], [110.1, -7.8], [110.1, -7.9]]] };
    const f = (await editor.post(`${API}/layers/tutupan-lahan/features`).send({ properties: { kelas: 'Sawah' }, geometry: poly }).expect(201)).body;
    const count = (rows: { count: number }[]) => rows.reduce((s, r) => s + r.count, 0);
    expect(count((await viewer.get(url).expect(200)).body)).toBe(count(before) + 1);
    await sql`DELETE FROM features_all WHERE id = ${f.id}`;
    for (let i = 0; i <= 201; i++) await viewer.get(`${API}/stats/layers/pju?kecamatan=Cache${i}`).expect(200);
  }, 120_000);
});
