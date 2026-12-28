import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { iter } from 'but-unzip';
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import shp from 'shpjs';
import { z } from 'zod';
import type { Sql } from '../db/client.js';
import { HttpError, notFound } from '../lib/http.js';
import { baseGeomType, geometrySchema, idParam, tahunSchema } from '../lib/schemas.js';
import { EDITORS, requireRole } from '../middleware/auth.js';
import { removeFiles, takeMedia } from '../lib/media.js';
import { audit } from './audit.js';
import { NUMERIC } from '../lib/field-types.js';
import { KECAMATAN_EXPR, validateProperties } from './features.js';
import { assertWritable, getLayer, type Layer } from './layers.js';
import { parseRuasSk } from '../db/parse.js';
import { JALAN_SLUG } from './tabular.js';

const MB = 1024 * 1024;
const CHUNK = 500;
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
// Batas total ukuran terdekompresi isi zip. multer hanya membatasi 50 MB terkompresi, sedangkan .dbf
// bisa mengembang ribuan kali (zip bomb) dan menghabiskan memori saat shpjs mem-parse. 200 MB cukup untuk
// shapefile >10.000 poligon, jauh di atas kebutuhan nyata.
const DECOMP_CAP = 200 * MB;
// Inflate dengan batas keluaran: melempar sebelum mengalokasikan melebihi sisa kuota (bukan setelah).
const boundedInflate = (raw: Uint8Array, remaining: number) => inflateRawSync(raw, { maxOutputLength: remaining });

/** Metadata dokumentasi foto (field multipart/JSON); kosong = null. */
const mediaMeta = z.object({
  caption: z.string().trim().max(300).optional().transform((v) => v || null),
  tanggal: z.iso.date().optional().or(z.literal('').transform(() => undefined)),
  urgensi: z.enum(['tinggi', 'sedang', 'rendah']).optional().or(z.literal('').transform(() => undefined)),
});
const MEDIA_COLS = 'id, webp, avif, width, height, caption, tanggal::text AS tanggal, urgensi';

const memory = (maxMb: number, ext: RegExp) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMb * MB, files: 1 },
    fileFilter: (_req, file, cb) => (ext.test(file.originalname) ? cb(null, true) : cb(new HttpError(400, 'Format file tidak didukung'))),
  }).single('file');

const requireFile = (file?: Express.Multer.File): Express.Multer.File => {
  if (!file) throw new HttpError(400, 'File wajib diunggah (field "file")');
  return file;
};

type ShpFeature = { type: 'Feature'; geometry: unknown; properties: Record<string, unknown> | null };

/**
 * Isi file GeoJSON (FeatureCollection atau satu Feature) jadi daftar fitur, jalur yang sama dengan isi shapefile.
 * GeoJSON menurut spesifikasi (RFC 7946) selalu WGS84; anggota `crs` lama hanya diterima bila memang 4326/CRS84,
 * proyeksi lain (mis. UTM 49S) ditolak alih-alih tergambar di tempat yang salah.
 */
export const parseGeoJson = (buf: Buffer): ShpFeature[] => {
  let doc: { type?: string; features?: unknown; crs?: { properties?: { name?: string } } };
  try {
    doc = JSON.parse(buf.toString('utf8'));
  } catch {
    throw new HttpError(400, 'File GeoJSON tidak dapat dibaca');
  }
  const crs = doc?.crs?.properties?.name;
  if (crs && !/(4326|CRS84)$/i.test(crs)) throw new HttpError(400, `GeoJSON harus berkoordinat WGS84 (EPSG:4326), bukan ${crs}`);
  if (doc?.type === 'FeatureCollection' && Array.isArray(doc.features)) return doc.features as ShpFeature[];
  if (doc?.type === 'Feature') return [doc as unknown as ShpFeature];
  throw new HttpError(400, 'GeoJSON harus berupa FeatureCollection atau Feature');
};

/**
 * CSV (RFC 4180: kutip ganda, "" di dalam kutip, CRLF/LF, BOM) jadi baris sel. Pemisah `;` (Excel berlokal Indonesia)
 * atau `,`, dipilih dari baris judul.
 */
export const parseCsv = (text: string): string[][] => {
  const src = text.replace(/^\uFEFF/, '');
  const head = src.slice(0, src.search(/\r?\n|$/));
  const sep = (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
};

const WKT_COLS = ['geometry_wkt', 'wkt', 'geometry', 'geom'];
const LAT_COLS = ['lat', 'latitude', 'lintang', 'y'];
const LON_COLS = ['lon', 'lng', 'long', 'longitude', 'bujur', 'x'];
/** Kolom ekspor/teknis yang bukan atribut layer (ekspor CSV aplikasi menambah id, tahun_data, diperbarui). */
const CSV_SKIP = new Set(['id', 'tahun_data', 'diperbarui', ...WKT_COLS, ...LAT_COLS, ...LON_COLS]);

/**
 * Tabel CSV jadi fitur: geometri dari kolom WKT (format ekspor CSV aplikasi, `geometry_wkt`) atau pasangan lintang/bujur
 * (titik, desimal koma diterima). WKT diurai PostGIS dalam satu query; WKT rusak = 400. Baris tanpa geometri dilewati
 * (dihitung `skipped`), sama dengan SHP.
 */
export const csvFeatures = async (sql: Sql, buf: Buffer): Promise<ShpFeature[]> => {
  const [header, ...body] = parseCsv(buf.toString('utf8'));
  if (!header || !body.length) throw new HttpError(400, 'CSV kosong atau tanpa baris data');
  const cols = header.map((h) => h.trim());
  const find = (names: string[]) => cols.findIndex((c) => names.includes(c.toLowerCase()));
  const [w, la, lo] = [find(WKT_COLS), find(LAT_COLS), find(LON_COLS)];
  if (w < 0 && (la < 0 || lo < 0)) throw new HttpError(400, 'CSV butuh kolom geometry_wkt (WKT) atau pasangan lat/lon');
  const num = (v?: string) => (v?.trim() ? Number(v.trim().replace(',', '.')) : NaN);
  let geoms: (unknown | null)[];
  if (w >= 0) {
    const wkts = body.map((r) => r[w]?.trim() || null);
    try {
      geoms = (await sql<{ g: unknown }[]>`
        SELECT ST_AsGeoJSON(ST_GeomFromText(u.w, 4326), 7)::json AS g FROM unnest(${wkts}::text[]) WITH ORDINALITY u(w, i) ORDER BY u.i`).map((r) => r.g);
    } catch {
      throw new HttpError(400, 'Kolom WKT berisi geometri yang tidak valid');
    }
  } else {
    geoms = body.map((r) => {
      const [y, x] = [num(r[la]), num(r[lo])];
      return Number.isFinite(x) && Number.isFinite(y) ? { type: 'Point', coordinates: [x, y] } : null;
    });
  }
  return body.map((r, i) => ({
    type: 'Feature', geometry: geoms[i] ?? null,
    properties: Object.fromEntries(cols.flatMap((c, j) => (CSV_SKIP.has(c.toLowerCase()) || !r[j]?.trim() ? [] : [[c, r[j]!.trim()]]))),
  }));
};

/** Memastikan zip berisi tepat satu shapefile lengkap (.shp + .shx + .dbf) dan isi terdekompresi di bawah DECOMP_CAP. */
export const inspectZip = async (buf: Buffer): Promise<{ hasPrj: boolean }> => {
  if (!buf.subarray(0, 4).equals(ZIP_MAGIC)) throw new HttpError(400, 'File bukan arsip .zip yang valid');
  let names: string[];
  try {
    // Baca (inflate) tiap entri dengan batas keluaran sisa agar zip bomb ditolak sebelum memori terkuras;
    // nama dikumpulkan dari iterasi yang sama. shpjs kelak mem-parse isi yang sudah terbukti ≤ DECOMP_CAP ini.
    let used = 0;
    const inflate = (raw: Uint8Array) => {
      const out = boundedInflate(raw, DECOMP_CAP - used);
      used += out.length;
      return out;
    };
    names = [];
    for (const e of iter(buf, inflate)) {
      await e.read();
      names.push(e.filename.toLowerCase());
    }
    names = names.filter((n) => !n.includes('__macosx'));
  } catch (err) {
    if (err instanceof RangeError) throw new HttpError(400, `Isi arsip terlalu besar setelah dekompresi (maks ${DECOMP_CAP / MB} MB)`);
    throw new HttpError(400, 'Arsip .zip rusak');
  }
  const shps = names.filter((n) => n.endsWith('.shp'));
  if (shps.length !== 1) throw new HttpError(400, `Zip harus berisi tepat 1 file .shp (ditemukan ${shps.length})`);
  const base = shps[0]!.slice(0, -4);
  const missing = ['.shx', '.dbf'].filter((ext) => !names.includes(base + ext));
  if (missing.length) throw new HttpError(400, `File pendamping tidak lengkap: ${missing.join(', ')}`);
  return { hasPrj: names.includes(base + '.prj') };
};

const cleanValue = (v: unknown): string | number | boolean | null => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'string') return v.trim().slice(0, 2000) || null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  return null;
};

/**
 * `layer` diisi saat upload dari aplikasi: atribut divalidasi terhadap skema field layer (tipe & opsi pilihan;
 * kolom yang tidak ada dilaporkan sebagai `missingFields`, bukan galat). Angka bertipe teks di DBF dikonversi dulu.
 */
export const normalizeFeatures = (features: ShpFeature[], geomType: string, layer?: Pick<Layer, 'fields'>) => {
  const valid: { properties: Record<string, unknown>; geometry: unknown }[] = [];
  const errors: string[] = [];
  let skipped = 0;
  features.forEach((f, i) => {
    if (!f.geometry) return void skipped++;
    const g = geometrySchema.safeParse(f.geometry);
    if (!g.success) return void errors.push(`Fitur #${i + 1}: ${g.error.issues[0]!.message}`);
    if (baseGeomType(g.data.type) !== geomType) return void errors.push(`Fitur #${i + 1}: tipe ${g.data.type}, layer butuh ${geomType}`);
    const properties = Object.fromEntries(Object.entries(f.properties ?? {}).map(([k, v]) => [k.slice(0, 64), cleanValue(v)]));
    if (layer) {
      for (const fd of layer.fields) {
        const v = properties[fd.key];
        // Kolom SHP/CSV sering bertipe teks: angka & ya/tidak dikoersi sesuai tipe field skema.
        if (NUMERIC.includes(fd.type) && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) properties[fd.key] = Number(v);
        if (fd.type === 'boolean' && (typeof v === 'string' || typeof v === 'number') && /^(true|false|ya|tidak|1|0)$/i.test(String(v))) properties[fd.key] = /^(true|ya|1)$/i.test(String(v));
      }
      try {
        validateProperties(layer as Layer, properties as never, true);
      } catch (e) {
        return void errors.push(`Fitur #${i + 1}: ${(e as Error).message}`);
      }
    }
    valid.push({ properties, geometry: g.data });
  });
  return { valid, errors, skipped };
};

type Row = { properties: Record<string, unknown>; geometry: unknown };

/** Insert massal per 500 fitur; geometri dirapikan (2D, valid, multi) sesuai tipe layer. Mengembalikan id fitur baru. */
export const insertFeatures = async (tx: Sql, layer: { id: number; geomType: string }, rows: Row[], userId: number | null, tahun?: number) => {
  const code = { Point: 1, LineString: 2, Polygon: 3 }[layer.geomType];
  const ids: number[] = [];
  for (let i = 0; i < rows.length; i += CHUNK) {
    const out = await tx<{ id: number }[]>`
      INSERT INTO features (layer_id, properties, geom, created_by, updated_by, tahun_data)
      SELECT ${layer.id}, e->'properties',
             ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(e->>'geometry'), 4326))), ${code!})),
             ${userId}, ${userId}, coalesce(${tahun ?? null}::int, extract(year FROM now())::int)
      FROM jsonb_array_elements(${tx.json(rows.slice(i, i + CHUNK) as never)}::jsonb) e
      RETURNING id`;
    ids.push(...out.map((r) => r.id));
  }
  return ids;
};

/** Atribut yang bisa diturunkan dari geometri; diisi setelah unggah bila layer punya field-nya dan nilainya kosong. */
export const DERIVED = ['kecamatan', 'kalurahan', 'kapanewon', 'panjang_km', 'luas_ha'] as const;

/**
 * Isi atribut turunan fitur baru: kecamatan/kalurahan dari poligon batas terdekat ke titik-di-permukaan fitur, kapanewon =
 * kecamatan yang dilalui (terpanjang dulu), panjang (km) garis dan luas (ha) area dari geografi. Nilai kosong/0 saja yang diisi.
 */
export const fillDerived = async (tx: Sql, layer: Pick<Layer, 'fields'>, ids: number[]) => {
  // `kecamatan` selalu diisi: filter kecamatan menu Data & statistik membacanya walau layer tidak punya field-nya.
  const want = DERIVED.filter((k) => k === 'kecamatan' || layer.fields.some((f) => f.key === k));
  await tx`
    WITH batas AS (SELECT a.* FROM features a JOIN layers l ON l.id = a.layer_id AND l.slug = 'batas-administrasi'),
    d AS (
      SELECT x.id, jsonb_build_object('kecamatan', coalesce(k.top, w.kec), 'kalurahan', w.kal, 'kapanewon', k.names,
        'panjang_km', CASE WHEN GeometryType(x.geom) LIKE '%LINE%' THEN round((ST_Length(x.geom::geography) / 1000)::numeric, 3) END,
        'luas_ha', CASE WHEN GeometryType(x.geom) LIKE '%POLYGON%' THEN round((ST_Area(x.geom::geography) / 1e4)::numeric, 2) END) AS v
      FROM features_all x
      LEFT JOIN LATERAL (SELECT ${tx.unsafe(KECAMATAN_EXPR)} AS kec, a.properties->>'kalurahan' AS kal FROM batas a
                         ORDER BY a.geom <-> ST_PointOnSurface(x.geom) LIMIT 1) w ON true
      -- Garis: kecamatan = yang dilalui terpanjang (titik/area: ST_Length = 0, jadi top NULL dan pakai titik-di-permukaan).
      LEFT JOIN LATERAL (SELECT string_agg(s.kec, ', ' ORDER BY s.len DESC) AS names,
                                (array_agg(s.kec ORDER BY s.len DESC) FILTER (WHERE s.len > 0))[1] AS top FROM (
                           SELECT ${tx.unsafe(KECAMATAN_EXPR)} AS kec, sum(ST_Length(ST_Intersection(a.geom, x.geom)::geography)) AS len
                           FROM batas a WHERE ST_Intersects(a.geom, x.geom) GROUP BY 1) s) k ON true
      WHERE x.id = ANY(${ids}::int[])
    )
    UPDATE features_all f SET properties = f.properties || coalesce((
      SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(d.v) e
      WHERE e.key = ANY(${want as unknown as string[]}::text[]) AND e.value <> 'null'::jsonb
        AND coalesce(nullif(f.properties->>e.key, ''), '0') IN ('0', '0.0')), '{}'::jsonb)
    FROM d WHERE f.id = d.id`;
};

/** Pemetaan kolom berkas -> field layer (`{"nama_ruas": "Nama_Ruas"}`); field yang tidak dipetakan dibuang. */
export const applyMap = (features: ShpFeature[], map: Record<string, string>, layer: Pick<Layer, 'fields'>) => {
  const keys = layer.fields.map((f) => f.key).filter((k) => map[k]);
  for (const f of features) {
    const raw = f.properties ?? {};
    f.properties = Object.fromEntries(keys.map((k) => [k, raw[map[k]!] ?? null]));
  }
};

const UPLOAD_EXT = /\.(zip|geojson|json|csv)$/i;

/** Baca berkas unggahan (SHP .zip, GeoJSON, CSV) jadi fitur; `empty` = pesan galat bila tak ada fitur bergeometri. */
const readUpload = async (sql: Sql, file: Express.Multer.File) => {
  const csv = /\.csv$/i.test(file.originalname);
  const geojson = !csv && !/\.zip$/i.test(file.originalname);
  // CSV & GeoJSON selalu WGS84 (lintang/bujur atau WKT EPSG:4326): tidak ada .prj yang perlu diperiksa.
  const { hasPrj } = geojson || csv ? { hasPrj: true } : await inspectZip(file.buffer);
  const features = csv ? await csvFeatures(sql, file.buffer) : geojson ? parseGeoJson(file.buffer) : ((await shp(file.buffer).catch(() => {
    throw new HttpError(400, 'Shapefile tidak dapat dibaca');
  })) as { features: ShpFeature[] }).features;
  return { features, hasPrj, empty: csv ? 'CSV tidak berisi baris bergeometri' : geojson ? 'GeoJSON tidak berisi fitur' : 'Shapefile tidak berisi fitur' };
};

const uploadQuery = z.object({
  mode: z.enum(['append', 'replace']).default('append'),
  dryRun: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  /** Tahun keadaan data semua fitur unggahan; kosong = tahun berjalan. */
  tahun: z.coerce.number().pipe(tahunSchema).optional(),
  /** JSON `{field layer: kolom berkas}`; kosong = atribut berkas disimpan apa adanya. */
  map: z.string().max(4000).optional().transform((s, ctx) => {
    if (!s) return undefined;
    const r = z.record(z.string(), z.string().max(200)).safeParse((() => { try { return JSON.parse(s); } catch { return null; } })());
    if (!r.success) ctx.addIssue({ code: 'custom', message: 'Parameter map harus JSON {field: kolom}' });
    return r.data;
  }),
});

export const uploadRouter = (sql: Sql, uploadDir: string): Router => {
  const router = Router();
  const editor = requireRole(...EDITORS);

  // Shapefile (.zip), GeoJSON (.geojson/.json), atau tabel CSV; setelah dibaca semuanya lewat validasi & simpan yang sama.
  // Berkas untuk layer baru: tipe geometri & kolom dibaca dari berkas (tanpa layer tujuan), jadi form Layer Baru bisa
  // mengisi skema otomatis. Fitur disimpan sesudahnya lewat /layers/:slug/upload ke layer yang baru dibuat.
  router.post('/layers/inspect', editor, memory(50, UPLOAD_EXT), async (req, res) => {
    const file = requireFile(req.file);
    const { features, hasPrj, empty } = await readUpload(sql, file);
    const first = features.find((f) => f.geometry);
    if (!first) throw new HttpError(400, empty);
    const geomType = baseGeomType((first.geometry as { type: string }).type);
    const { valid, errors, skipped } = normalizeFeatures(features, geomType);
    if (errors.length) throw new HttpError(400, `${errors.length} fitur tidak valid. ${errors.slice(0, 5).join('; ')}`);
    const columns = [...new Set(valid.flatMap((f) => Object.keys(f.properties)))];
    // Kolom = angka bila semua nilai terisinya angka (DBF/CSV sering menyimpan angka sebagai teks). Desimal berkoma
    // tetap teks: validasi field angka hanya menerima titik, jadi tebakan angka di situ membuat simpan gagal.
    const isNum = (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()));
    const types = Object.fromEntries(columns.map((c) => {
      const vals = valid.map((f) => f.properties[c]).filter((v) => v !== null && v !== undefined && v !== '');
      return [c, vals.length && vals.every(isNum) ? 'number' : 'text'];
    }));
    res.json({ geomType, count: valid.length, skipped, hasPrj, columns, types,
      sample: { type: 'FeatureCollection', features: valid.slice(0, 300).map((f) => ({ type: 'Feature', ...f })) } });
  });

  router.post('/layers/:slug/upload', editor, memory(50, UPLOAD_EXT), async (req, res) => {
    const layer = await getLayer(sql, req.params.slug);
    assertWritable(layer);
    const { mode, dryRun, tahun, map } = uploadQuery.parse(req.query);
    const file = requireFile(req.file);
    const { features, hasPrj, empty } = await readUpload(sql, file);
    const parsed = { features };
    // SHP SK mentah (kolom Nama_Ruas, Panjang, ...) dipetakan ke atribut layer, sama seperti skrip import.
    if (layer.slug === JALAN_SLUG) for (const f of parsed.features) if (f.properties && 'Nama_Ruas' in f.properties) f.properties = parseRuasSk(f.properties);
    if (map) applyMap(parsed.features, map, layer);
    const { valid, errors, skipped } = normalizeFeatures(parsed.features, layer.geomType, layer);
    if (errors.length) throw new HttpError(400, `${errors.length} fitur tidak valid. ${errors.slice(0, 5).join('; ')}`);
    if (!valid.length) throw new HttpError(400, empty);

    const columns = Object.keys(valid[0]!.properties);
    const summary = { count: valid.length, skipped, hasPrj, columns, missingFields: layer.fields.map((f) => f.key).filter((k) => !columns.includes(k)) };
    if (dryRun) {
      res.json({ ...summary, sample: { type: 'FeatureCollection', features: valid.slice(0, 300).map((f) => ({ type: 'Feature', ...f })) } });
      return;
    }

    // Berkas foto dihapus setelah commit: bila insert gagal, rollback mengembalikan baris media DAN berkasnya masih ada.
    const files = await sql.begin(async (tx) => {
      // Unggahan ke layer yang sama berurutan: tanpa kunci, dua `replace` serentak sama-sama lolos (DELETE yang kedua
      // tidak melihat baris baru yang pertama) dan datanya jadi ganda. Layer berbeda tetap paralel; lepas saat commit/rollback.
      // ponytail: multer memoryStorage menahan file (maks 50 MB) per unggahan serentak; ganti diskStorage bila RAM server kecil.
      await tx`SELECT pg_advisory_xact_lock(${layer.id})`;
      let taken: string[] = [];
      if (mode === 'replace') {
        taken = await takeMedia(tx as unknown as Sql, tx`f.layer_id = ${layer.id}`);
        await tx`DELETE FROM features_all WHERE layer_id = ${layer.id}`;
      }
      const ids = await insertFeatures(tx as unknown as Sql, layer, valid, req.user!.id, tahun);
      await fillDerived(tx as unknown as Sql, layer, ids);
      return taken;
    });
    await removeFiles(uploadDir, files);
    await audit(sql, req, `upload-${mode}`, 'layer', layer.id, { file: file.originalname, count: valid.length });
    res.status(201).json(summary);
  });

  /** Foto dikonversi ke WebP + AVIF, maks 1600px, metadata EXIF dibuang (privasi lokasi kamera). */
  router.post('/features/:id/media', editor, memory(10, /\.(jpe?g|png|webp|avif|heic)$/i), async (req, res) => {
    const { id } = idParam.parse(req.params);
    const file = requireFile(req.file);
    const meta = mediaMeta.parse(req.body); // multer selalu mengisi req.body
    const [feature] = await sql`SELECT id FROM features WHERE id = ${id}`;
    if (!feature) throw notFound('Fitur');
    await mkdir(uploadDir, { recursive: true });
    const name = randomUUID();
    const base = sharp(file.buffer, { failOn: 'error' }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
    const info = await base.clone().webp({ quality: 80 }).toFile(path.join(uploadDir, `${name}.webp`)).catch(() => {
      throw new HttpError(400, 'File bukan gambar yang valid');
    });
    await base.clone().avif({ quality: 50 }).toFile(path.join(uploadDir, `${name}.avif`));
    const [media] = await sql`
      INSERT INTO media (feature_id, webp, avif, width, height, caption, tanggal, urgensi)
      VALUES (${id}, ${name + '.webp'}, ${name + '.avif'}, ${info.width}, ${info.height}, ${meta.caption}, ${meta.tanggal ?? null}, ${meta.urgensi ?? null})
      RETURNING ${sql.unsafe(MEDIA_COLS)}`;
    await audit(sql, req, 'create', 'media', media!.id, { feature: id });
    res.status(201).json(media);
  });

  /** Ubah keterangan/tanggal/urgensi foto tanpa mengunggah ulang. */
  router.patch('/media/:id', editor, async (req, res) => {
    const { id } = idParam.parse(req.params);
    const meta = mediaMeta.parse(req.body ?? {});
    const [media] = await sql`
      UPDATE media SET caption = ${meta.caption}, tanggal = ${meta.tanggal ?? null}, urgensi = ${meta.urgensi ?? null}
      WHERE id = ${id} RETURNING ${sql.unsafe(MEDIA_COLS)}`;
    if (!media) throw notFound('Media');
    await audit(sql, req, 'update', 'media', id, meta);
    res.json(media);
  });

  router.delete('/media/:id', editor, async (req, res) => {
    const { id } = idParam.parse(req.params);
    const [media] = await sql<{ webp: string; avif: string }[]>`DELETE FROM media WHERE id = ${id} RETURNING webp, avif`;
    if (!media) throw notFound('Media');
    await removeFiles(uploadDir, [media.webp, media.avif]);
    await audit(sql, req, 'delete', 'media', id);
    res.status(204).end();
  });

  return router;
};
