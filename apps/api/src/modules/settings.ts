import { Router } from 'express';
import { z } from 'zod';
import type { Sql } from '../db/client.js';
import { HttpError } from '../lib/http.js';

/** Pola regex: harus sah di JavaScript (web) dan PostgreSQL (`~*`), karena aturan yang sama dipakai di keduanya. */
const pola = z.string().min(1).max(300);
const level = z.enum(['tinggi', 'sedang', 'rendah']);
const sumber = z.object({ layer: z.string().min(1).max(80), field: z.string().max(64).optional(), nilai: z.string().max(200).optional() });

/** Bentuk tiap pengaturan (dipakai untuk tipe). Nilai diubah langsung di tabel `pengaturan` lewat SQL atau migrasi. */
export const SETTINGS = {
  urgensi: z.object({
    abaikan: pola,
    aturan: z.array(z.object({ field: z.string().min(1).max(64), tinggi: pola, sedang: pola.nullable(), lainnya: level.nullable() })).min(1).max(20),
  }),
  keputusan: z.object({
    opsi: z.array(z.object({
      nilai: z.string().min(1).max(60), warna: z.enum(['success', 'warning', 'danger', 'default']),
      keterangan: z.object({ id: z.string().max(120), en: z.string().max(120) }),
    })).min(1).max(12),
    tuntas: z.array(z.string().max(60)),
    pelaksanaan: z.array(z.string().max(60)),
    /** Keputusan yang menandai pekerjaan terealisasi (mengisi tanggal_selesai); null = tidak dicatat. */
    selesai: z.string().max(60).nullable(),
  }),
  keterpaparan: z.object({
    zona: z.object({ layer: z.string().min(1), field: z.string().min(1), nilai: z.string().min(1), jenis: z.string().min(1), gabungan: z.string() }),
    sekolah: sumber, faskes: sumber, wisata: sumber, jalan: sumber, permukiman: sumber,
  }),
  /** Aturan data analisis Pengembangan Wilayah (migrasi 048): tahun awal kemiskinan sebanding, ruas minimum per kalurahan (km). */
  prioritas: z.object({ miskinSebanding: z.number().int(), minJalanKm: z.number().positive() }),
};
export type Settings = { [K in keyof typeof SETTINGS]: z.infer<(typeof SETTINGS)[K]> };

/** Satu pengaturan dari DB. Tidak ada nilai cadangan di kode: baris hilang = galat (migrasi 028 mengisinya). */
export const getSetting = async <K extends keyof Settings>(sql: Sql, key: K): Promise<Settings[K]> => {
  const [row] = await sql<{ value: unknown }[]>`SELECT value FROM pengaturan WHERE key = ${key}`;
  if (!row) throw new HttpError(500, `Pengaturan "${key}" belum ada di database`);
  return row.value as Settings[K];
};

export const settingsRouter = (sql: Sql): Router => {
  const router = Router();

  router.get('/', async (_req, res) => {
    const rows = await sql<{ key: string; value: unknown }[]>`SELECT key, value FROM pengaturan ORDER BY key`;
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  });

  return router;
};
