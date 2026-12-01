# Discovery & Audit Bapperida GeoIntelligence (Desember 2026)

Dokumen ini berisi lima laporan awal dan roadmap. Semua angka diambil dari repository dan database lokal per 1 Desember 2026 (commit `57f0073` ditambah perubahan kerja yang belum di-commit). Tidak ada kode yang diubah untuk menyusun dokumen ini.

Label status yang dipakai:
- **Terukur**: dicek langsung (query, tes, atau browser).
- **Dari kode**: dibaca dari source, belum dicek saat berjalan.
- **Belum diukur**: perlu pengujian terpisah.

---

## 1. Project Discovery Report

### 1.1 Stack (terverifikasi dari `package.json`)

Beberapa asumsi di brief tidak sesuai dengan kondisi repo:

| Lapisan | Asumsi brief | Kondisi sebenarnya |
|---|---|---|
| Frontend | React/Next.js, TS, Tailwind | React 19 + Vite 8 (SPA, **bukan Next.js**), TypeScript 7, Tailwind 4, HeroUI v3 (react-aria) |
| Routing / data | — | react-router 8, TanStack Query 5 |
| Peta | "library yang sesuai" | MapLibre GL 6 + komponen mapcn (`components/ui/map.tsx`), vector tile dari PostGIS (`ST_AsMVT`) |
| Grafik | Tableau / ECharts | **Recharts 3**. Tidak ada Tableau maupun ECharts. |
| Backend | REST API | Express 5, `postgres` (porsager), zod, argon2, JWT cookie (jose) |
| Database | PostgreSQL + PostGIS | PostGIS 17-3.5 (Docker), 35 migrasi SQL berurutan |
| GIS desktop | QGIS | **Tidak ada proyek QGIS** (`.qgs`/`.qgz`) di repo. Pengolahan dilakukan lewat skrip impor TypeScript (`apps/api/src/db/import.ts`) dan SQL PostGIS. |
| Deploy | — | Docker Compose (db, api, web/nginx) |

Rekomendasi: jangan pindah ke Next.js. Aplikasi ini internal di belakang login, jadi SSR dan SEO tidak memberi manfaat. Migrasi hanya menambah risiko.

### 1.2 Modul dan halaman

| Rute | Modul | Peran |
|---|---|---|
| `/` | Ringkasan (KPI, tren, peta mini, insight) | semua |
| `/peta` | Peta interaktif: 18 layer, filter kecamatan & tahun, popup, catatan rencana (gambar) | semua |
| `/data` | Tabel CRUD per layer, unggah SHP/CSV/xlsx, kelola field, tempat sampah | viewer baca, editor tulis |
| `/pengguna` | Persetujuan akun & peran | superadmin |
| `/log` | Jejak audit (termasuk revert) | editor, superadmin |
| `/akun` | Profil & password | semua |

### 1.3 Data (Terukur, query ke DB lokal)

| Layer | Geometri | Fitur | Invalid | Null |
|---|---|---|---|---|
| tutupan-lahan | Polygon | 3.849 | 0 | 0 |
| penggunaan-lahan | Polygon | 2.879 | 0 | 0 |
| potensi-bencana | Polygon | 1.261 | 0 | 0 |
| utilitas-umum | Point | 1.065 | 0 | 0 |
| pju | Point | 917 | 0 | 0 |
| jalan-kabupaten | LineString | 415 | 0 | 0 |
| penduduk-miskin | Polygon | 264 | 0 | 0 |
| destinasi-pariwisata | Point | 140 | 0 | 0 |
| batas-administrasi | Polygon | 88 | 0 | 0 |
| kawasan-kumuh | Polygon | 68 | 0 | 0 |
| jalan-provinsi / jalan-nasional | LineString | 22 / 4 | 0 | 0 |
| aerotropolis / geopark / kawasan-strategis | Polygon | 7 / 5 / 4 | 0 | 0 |
| catatan-titik/garis/area | — | 0 | — | — |

Ringkasan pemeriksaan:
- SRID seragam 4326.
- Batas kabupaten 110,0035–110,2737 BT dan 7,6420–7,9855 LS. Ini wajar untuk Kulon Progo, jadi lintang dan bujur tidak tertukar.
- Ditemukan **10 fitur duplikat persis** (geometri dan atribut sama) di `tutupan-lahan`.
- Tabel `kpi` masih kosong: belum ada KPI kustom.

### 1.4 Kualitas kode (Terukur)

- 59 file `.tsx` di web. Tes: 36 file web (268 tes) dan 18 file API (121 tes). Semuanya lulus pada 1 Desember 2026.
- `tsc --noEmit` bersih di kedua aplikasi.
- Dokumen yang ada: `PRD.md`, `BLUEPRINT.md`, `AUDIT-DASHBOARD.md`, `DATA-GUIDE.md`, `DEPLOY.md`.

---

## 2. UI/UX & Information Architecture Audit

### 2.1 Information architecture

Navigasi datar berisi 6 item: Ringkasan → Peta → Data, lalu Pengguna dan Log untuk peran tertentu, dan Akun. Struktur ini sesuai dengan alur kerja utama (lihat kondisi → telusuri di peta → kelola data). Pencarian global (Ctrl+K) menjangkau wilayah, layer, dan atribut fitur.

| Temuan | Dampak | Bukti |
|---|---|---|
| PRD §4 masih mencantumkan layer **Status Tanah** dan **Kawasan Pariwisata** yang sudah dihapus (migrasi 010 dan 014), dan tidak memuat Geoheritage, Aerotropolis, Kawasan Kumuh, Penduduk Miskin, jalan nasional/provinsi | Pemangku kepentingan membaca daftar data yang salah | `docs/PRD.md` baris 46–60 |
| Sumber kebenaran indikator tidak terdokumentasi di satu tempat (definisi KPI, ambang kelas, sumber) | Angka sulit diverifikasi pihak luar tim | Definisi tersebar di komentar `seed.ts` |
| Tabel Data hanya menampilkan field skema. Layer titik yang wilayahnya diturunkan otomatis (Destinasi Pariwisata) tidak menampilkan kalurahan/kecamatan di tabel, padahal popup menampilkannya | Peta dan tabel tidak sinkron | `seed.ts`: field destinasi hanya `nama` dan `kawasan` |

### 2.2 Visual hierarchy & layout (Ringkasan)

Urutan prioritas sudah tepat:
1. Hero KPI Penduduk Miskin (angka 56 px, delta, sebaran 5 kecamatan, tren).
2. Tiga KPI sejajar: Jalan Rusak Berat, PJU, Utilitas.
3. Tutupan Lahan selebar penuh.
4. Peta, keterpaparan bencana, tren, dan pola ruang.

Tata letak kartu bisa diatur sendiri (lebar dan urutan, lengkap dengan undo/redo).

| Temuan | Rekomendasi |
|---|---|
| Kartu PJU dan Utilitas memakai donut dengan 5–6 kategori, dan proporsinya sudah tertulis sebagai angka di sampingnya | Pertahankan (labelnya lengkap), tetapi jangan pakai donut di atas 6 kategori. Gunakan batang berperingkat (sudah tersedia di `RankBars`). |
| Belum ada catatan sumber dan tanggal per kartu KPI di tampilan utama | Tambahkan baris kecil "Sumber · per tanggal" di kaki kartu. Pola ini sudah ada di popup peta. |

### 2.3 Peta (kartografi & usability)

| Temuan | Status |
|---|---|
| Tidak ada **skala peta** (scale bar) | Belum ada |
| Tidak ada **pembacaan koordinat** kursor | Belum ada |
| Tidak ada **ekspor/cetak peta** (PNG/PDF dengan legenda, skala, dan sumber) | Belum ada. Ekspor data (GeoJSON/SHP/CSV) sudah ada. |
| Legenda, popup atribut, layer on/off, opasitas, filter kecamatan & tahun, pencarian lokasi | Ada |
| Bangunan 3D dari basemap (zoom ≥ 15) | Ada, tetapi tingginya kebanyakan nilai cadangan 6 m. Hanya untuk ilustrasi. |

### 2.4 Usability: ditemukan dan sudah diperbaiki dalam sesi ini

Bagian ini berisi perubahan kerja yang belum di-commit, dicek di Chrome:
- Pencarian global sempat menampilkan "Tidak ditemukan" sebelum hasil tiba. Sekarang menampilkan "Memuat…".
- Geoheritage berlabel nama kalurahan di hasil pencarian. Sekarang memakai nama geosite.
- Kartu Kondisi Jalan tampil ~4 detik setelah kartu lain. Sekarang ~0,16 detik (lihat §5).

---

## 3. Frontend Architecture Assessment

### 3.1 Struktur

Folder `app/`, `components/{common,layout,map,ui}`, `features/<modul>`, `lib/` (api, i18n, types, format), dan `hooks/` memisahkan lapisan dengan jelas. Halaman dimuat lazy per rute. Pemanggilan API terpusat di `lib/api.ts`, dan state server dikelola TanStack Query (staleTime 60 dtk).

### 3.2 Technical debt (diurutkan dari dampak terbesar)

| # | Temuan | Ukuran | Rekomendasi |
|---|---|---|---|
| T1 | `features/overview/widgets.tsx` | 1.228 baris | Pecah per widget (Kpi, LandCover, RankBars, PolaTreemap) **saat file ini berikutnya diubah**, bukan sebagai proyek tersendiri |
| T2 | `features/peta/PetaPage.tsx` mencampur halaman, panel layer, popup, dan helper atribut | 802 baris | Pindahkan `FeaturePopup` dan `popupRows` ke `components/map/` |
| T3 | `components/ui/map.tsx` (salinan mapcn) | 2.769 baris | `MapRoute`, `MapArc`, dan `MapClusterLayer` tidak dipakai. Bundel aman karena tree-shaking, tetapi file sulit dirawat. Hapus bagian yang tidak dipakai. |
| T4 | Teks UI di `lib/i18n.ts` | 1.547 baris | Masih wajar (dua bahasa). Belum perlu dipecah. |
| T5 | Image Docker `web` dan `api` lebih tua dari kode kerja | — | Rebuild sebelum uji coba internal |

### 3.3 Kualitas & aksesibilitas

- Typecheck bersih dan 268 tes web lulus (**Terukur**).
- Riwayat commit menyebut Lighthouse desktop a11y/BP 100 (commit `f70355d`). Angka itu **belum diukur ulang** setelah perubahan terbaru. Jalankan `npm run lighthouse -w apps/web`.
- Target WCAG 2.2 AA (brief) lebih tinggi daripada yang tertulis di BLUEPRINT (2.1 AA). Ada dua kriteria tambahan yang relevan, keduanya **belum diaudit**: 2.5.8 ukuran target minimal 24 px (tombol popup 28 px sudah memenuhi) dan 2.4.11 fokus tidak tertutup header sticky.

---

## 4. Tableau & Business Intelligence Strategy

### 4.1 Kondisi

Belum ada aset Tableau sama sekali, baik workbook, data source, maupun server. Semua visual BI dibuat dengan Recharts di dalam aplikasi. Bentuknya KPI kustom tanpa kode (builder: ukuran, rincian, filter, grafik kedua), dan semuanya dihitung API dari PostGIS (`/stats`).

### 4.2 Rekomendasi: Tableau **belum** dipakai untuk dashboard utama

| Pertimbangan | Penjelasan |
|---|---|
| Lisensi & hosting | Embedding butuh Tableau Server/Cloud berlisensi. Tableau Public tidak boleh dipakai karena datanya internal (PRD: "tidak untuk publik"). |
| Keamanan | Embed menambah sistem autentikasi kedua (Connected Apps/JWT) di samping sesi aplikasi. |
| Konsistensi angka | Definisi indikator saat ini ada di satu tempat, yaitu SQL API. Kalau Tableau menghitung ulang dari ekstrak, definisi akan ganda dan angkanya bisa berbeda. |
| Kebutuhan saat ini | KPI, tren, peringkat, dan komposisi sudah terpenuhi oleh builder KPI internal |

**Kapan Tableau masuk akal:** analis Bapperida butuh eksplorasi ad-hoc lintas tahun yang tidak tertampung builder KPI, dan instansi sudah punya lisensi Tableau Server. Jalur yang disarankan saat itu:
1. Hubungkan Tableau langsung ke **view PostGIS khusus baca**, jangan ke ekstrak CSV. Dengan begitu definisi indikator tetap satu.
2. Buat role database read-only.
3. Embed lewat Embedding API v3 dengan Connected Apps.

### 4.3 BI yang perlu dibenahi lebih dulu

- **Kamus indikator:** satu tabel atau dokumen berisi nama, rumus SQL, sumber, satuan, dan tahun untuk tiap KPI.
- **Klasifikasi:** ambang Penduduk Miskin ditulis "dari kuintil, dibulatkan" (80/233/594/1.107), tetapi stop yang dipakai adalah 100/250/600/1.100. Ambangnya perlu didokumentasikan sebagai klasifikasi manual yang dibulatkan, lengkap dengan alasannya.

---

## 5. GIS & Geospatial Engineering Assessment

### 5.1 Alur data

```
SHP / KML / CSV / xlsx (folder sumber)
  → import.ts (shpjs: reproyeksi lewat .prj ke 4326, validasi tipe geometri)
  → PostGIS features_all (+ view features tanpa soft-delete)
  → API: /stats, /tiles (ST_AsMVT, 3857), /export
  → MapLibre (vector tile) + Recharts
```

QGIS tidak menjadi bagian dari alur. Semua pengolahan (clip ke batas kabupaten, dissolve per geosite, irisan wilayah ≥ 10%) dilakukan dengan SQL di `import.ts`. Kelebihannya, proses bisa diulang dan tercatat di git. Kekurangannya, staf GIS yang biasa memakai QGIS tidak bisa memeriksa langkah antara.

### 5.2 Temuan

| # | Temuan | Status | Rekomendasi |
|---|---|---|---|
| G1 | Luas dan panjang dihitung dengan `::geography` (geodesik), sehingga tidak ada distorsi satuan meski geometri disimpan di 4326 | Dari kode | Pertahankan. Untuk analisis jarak/buffer yang berat, gunakan UTM 49S (EPSG:32749) di query. |
| G2 | Indeks GiST geometri, B-tree `layer_id`, dan GIN atribut ada di `features_all` | Terukur | Sudah memadai |
| G3 | Tile vektor tanpa generalisasi per zoom (hanya kuantisasi `ST_AsMVTGeom` 4096) | Dari kode | Belum perlu untuk 3.849 poligon. Tambahkan `ST_SimplifyPreserveTopology` per zoom kalau ada layer di atas ~20 ribu poligon. |
| G4 | 10 duplikat di tutupan-lahan | Terukur | Hapus lewat migrasi (soft-delete), setelah dicek ke data sumber |
| G5 | Ruas jalan dicocokkan ke survei lewat nomor lalu nama. Kueri `ruas-jalan` memakai `EXISTS … OR` dan butuh 3,9 dtk. | Terukur, **sudah diperbaiki** (24 ms, hasil identik 415/415) | — |
| G6 | `ruas_props` memakai `OR` yang mematikan indeks (migrasi 033) | **Sudah diperbaiki** (migrasi 035) | — |
| G7 | `/stats/exposure` butuh ~4 dtk saat cache kosong (setiap API restart) | Terukur | Hangatkan cache saat server start, atau simpan hasilnya di materialized view |
| G8 | Kalurahan/kecamatan untuk poligon dari irisan ≥ 10% luas; kalau lebih dari 3 kalurahan, ditulis "N kalurahan" | Dari kode | Untuk SRS Menoreh tertulis "39 kalurahan". Pertimbangkan daftar lengkap di popup yang bisa dibuka (progressive disclosure). |
| G9 | Bangunan 3D tanpa data tinggi resmi | Dari kode | Jangan dipakai untuk analisis KLB/KDB sampai ada data tinggi bangunan |
| G10 | Tidak ada metadata dataset terstruktur (tanggal sumber, skala, CRS asli, pemilik) selain teks `sumber` | Dari kode | Tambahkan kolom metadata per layer, mengacu ke SNI ISO 19115 / format Satu Data Indonesia |

### 5.3 Kartografi

Simbologi kelas mengikuti Permen ATR/BPN 14/2021 untuk pola ruang dan kawasan strategis, serta ColorBrewer OrRd-5 untuk kemiskinan. Ini sudah tepat secara metodologis. Kelengkapan peta yang belum ada: skala, koordinat, dan tata letak cetak (lihat §2.3).

---

## 6. Implementation Roadmap

Diurutkan berdasarkan dampak dibagi usaha. Setiap butir punya bukti selesai yang bisa dicek.

**Status 1 Desember 2026:** semua butir P0 dan P1 sudah dikerjakan; commit dilakukan oleh pemilik repo. Bukti:
- Image Docker web dan api dibangun ulang. Di `localhost:8080`, `/stats/ruas-jalan` selesai dalam 104 ms.
- PRD §4 sekarang mencantumkan 18 layer sesuai tabel `layers`.
- Skala dan koordinat kursor tampil di tengah bawah `/peta` (komponen `ScaleCoords`, dengan tes).
- Duplikat tutupan lahan dihapus lewat migrasi `036_tutupan_duplikat.sql` (3.849 menjadi 3.839 fitur, kueri duplikat = 0). Impor berikutnya juga membuang duplikat.
- Cache keterpaparan dipanaskan saat API start. Permintaan pertama `/stats/exposure` setelah restart selesai dalam 10 ms.
- Kamus indikator tersedia di `docs/KAMUS-INDIKATOR.md`. Tautan Definisi di kartu sempat dibuat lalu dihapus atas permintaan pemilik; kamus cukup berupa dokumen.

**Status P2 (1 Desember 2026):**
- Ekspor peta: dibuat lalu dihapus atas permintaan pengguna (1 Desember 2026). Ekspor data (GeoJSON/SHP/CSV) tetap ada.
- Metadata layer: migrasi `037_layer_metadata.sql` menambah kolom `skala`, `crs_asli`, dan `tanggal_data`. Seed mengisi CRS dari file `.prj` sumber (11 layer), skala RBI 1:25.000, serta tanggal PJU dan Geopark, tetapi hanya bila kolomnya masih kosong. Metadata disimpan dan bisa diedit lewat Kelola Field, tetapi tidak ditampilkan di panel layer peta (dihapus atas permintaan pengguna).
- Terrain/hillshade belum dikerjakan karena file DEM belum tersedia.
- Muat Ringkasan: data awal (sesi, layer, pengaturan, KPI, tata letak, tren) kini diminta bersamaan dengan unduhan kode halaman. Di Chrome `localhost:8080`, semua data selesai dalam 2,0 detik, sebelumnya 3,2 detik.

| Prioritas | Butir | Usaha | Bukti selesai |
|---|---|---|---|
| **P0** | Commit perubahan sesi ini, lalu rebuild image Docker web & api | Kecil | `docker compose up` menampilkan kartu jalan ≤ 0,5 dtk |
| **P0** | Perbarui PRD §4 sesuai 18 layer sebenarnya | Kecil | Daftar di PRD cocok dengan `SELECT slug FROM layers` |
| **P1** | Skala peta + pembacaan koordinat (MapLibre `ScaleControl`, tanpa dependensi baru) | Kecil | Terlihat di `/peta`, ada tesnya |
| **P1** | Hapus 10 duplikat tutupan-lahan (migrasi, soft-delete) | Kecil | Kueri duplikat = 0 |
| **P1** | Hangatkan cache keterpaparan saat start | Kecil | `/stats/exposure` pertama < 500 ms |
| **P1** | Kamus indikator (definisi, rumus, sumber KPI) | Sedang | Dokumen + tautan "Definisi" di tiap kartu |
| **P2** | Ekspor peta PNG/PDF dengan legenda, skala, sumber, dan tanggal | Sedang | File cetak memuat kelima elemen itu |
| **P2** | Metadata layer (sumber, tanggal, skala, CRS asli) | Sedang | Tampil di panel layer dan ekspor |
| **P2** | Terrain/hillshade dari DEM (jika file DEM tersedia) | Sedang | Peta miring menampilkan relief Menoreh |
| **P3** | Pecah `widgets.tsx` & `PetaPage.tsx`, hapus bagian mapcn yang tidak dipakai | Sedang | Tes tetap lulus, tidak ada file > 800 baris |
| **P3** | Audit WCAG 2.2 AA + Lighthouse ulang | Sedang | Laporan skor terbaru |
| **Ditunda** | Integrasi Tableau | Besar | Ditinjau ulang jika ada lisensi Tableau Server dan kebutuhan eksplorasi ad-hoc |
| **Ditunda** | Proyek QGIS (`.qgz`) untuk staf GIS | Sedang | Hanya jika staf GIS perlu memeriksa langkah impor secara visual |
