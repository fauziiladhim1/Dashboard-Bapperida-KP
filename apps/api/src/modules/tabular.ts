import type { Sql } from '../db/client.js';

/** Slug layer ruas jalan SK. */
export const JALAN_SLUG = 'jalan-kabupaten';

/**
 * Sumber fitur untuk query baca (stats, tiles, detail, ekspor). Sejak migrasi 042 kondisi ruas SK adalah atribut biasa,
 * jadi semua layer membaca tabel `features` apa adanya.
 * ponytail: parameter dipertahankan agar pemanggil tidak berubah; hapus bila tidak ada lagi sumber turunan.
 */
export const featuresSrc = (sql: Sql, _layer: { slug: string }, _tahun?: number) => sql`features`;
