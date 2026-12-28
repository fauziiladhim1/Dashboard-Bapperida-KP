import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { createDb } from './db/client.js';
import { autoUpdate } from './db/inarisk.js';
import { migrate } from './db/migrate.js';
import { exposureRows, kawasanRows, prioritasRows, timeseriesRows } from './modules/stats.js';

const env = parseEnv(process.env);
const sql = createDb(env.DATABASE_URL);
// Skema selalu terbaru tanpa langkah manual saat deploy: migrasi baru dijalankan tiap start (yang sudah jalan dilewati).
// ponytail: tanpa advisory lock, aman untuk satu instance API; tambahkan pg_advisory_lock bila API > 1 replika.
const applied = await migrate(sql);
if (applied.length) console.log(`Migrasi dijalankan: ${applied.join(', ')}`);
// SEED_ADMIN_PASSWORD hanya password awal (db:seed): setelah itu diganti dari Pengaturan Akun dan tersimpan di DB.
// Lupa password: `npm run db:admin-password` menyamakannya lagi dengan .env.
const server = createApp({ sql, env }).listen(env.PORT, () => console.log(`API berjalan di http://localhost:${env.PORT}`));
// Keterpaparan bencana ±4 dtk tanpa cache: dihitung sekali di latar saat start, kartu Ringkasan pertama langsung dari cache.
// Lalu per kecamatan (±2 dtk masing-masing), berurutan agar tidak membebani DB saat pengguna pertama masuk.
// Deret waktu tingkat kabupaten (±0,6 dtk, dipakai rentang tahun di setiap halaman) duluan.
void timeseriesRows(sql).then(() => exposureRows(sql))
  .then(async () => {
    const kecs = await sql<{ k: string }[]>`
      SELECT DISTINCT a.properties->>'kecamatan' AS k FROM features a JOIN layers l ON l.id = a.layer_id
      WHERE l.slug = 'batas-administrasi' AND a.properties->>'kecamatan' IS NOT NULL`;
    for (const { k } of kecs) await exposureRows(sql, k);
    // Analisis Prioritas (±6 dtk) dan overlay kawasan strategis (±25 dtk): dihitung di latar agar menu Prioritas langsung terbuka.
    await prioritasRows(sql);
    await kawasanRows(sql);
  })
  .catch((e: Error) => console.warn(`Pemanasan cache keterpaparan gagal: ${e.message}`))
  // Edit data membatalkan cache (versi layer naik): hitung ulang di latar, bukan dibebankan ke pengunjung berikutnya.
  // Data tidak berubah = tiap fungsi hanya satu SELECT max(updated_at).
  // ponytail: polling 30 dtk, edit lalu buka Prioritas < 30 dtk masih menunggu; ganti ke pemicu setelah mutasi bila perlu.
  .finally(() => {
    let busy = false;
    setInterval(() => {
      if (busy) return;
      busy = true;
      timeseriesRows(sql).then(() => exposureRows(sql)).then(() => prioritasRows(sql)).then(() => kawasanRows(sql))
        .catch((e: Error) => console.warn(`Pemanasan ulang cache gagal: ${e.message}`))
        .finally(() => { busy = false; });
    }, 30_000).unref();
  });

// Data potensi bencana: cek 1 menit setelah start lalu tiap 24 jam; unduhan InaRISK hanya bila salinan > 30 hari.
// ponytail: timer dalam proses, cukup untuk satu instance API. Bila API diskalakan >1 replika, pindahkan ke cron host.
if (env.INARISK_AUTO && env.NODE_ENV === 'production') {
  let busy = false;
  const check = () => {
    if (busy) return;
    busy = true;
    autoUpdate(sql)
      .then((r) => r !== 'fresh' && console.log(`InaRISK otomatis: ${r === 'manual' ? 'dilewati, layer berisi data manual' : 'diperbarui'}`))
      .catch((e: Error) => console.error(`InaRISK otomatis gagal (data lama tetap dipakai): ${e.message}`))
      .finally(() => { busy = false; });
  };
  setTimeout(check, 60_000).unref();
  setInterval(check, 24 * 3600_000).unref();
}

const shutdown = () => server.close(() => void sql.end().then(() => process.exit(0)));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
