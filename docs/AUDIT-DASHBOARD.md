# Audit Halaman Ringkasan dan Rujukan Riset

Status per 2026-11-19. Audit ini membaca kode `apps/web/src/features/overview/` dan `apps/api/src/modules/stats.ts`, lalu membandingkannya dengan [BLUEPRINT.md](BLUEPRINT.md) dan literatur di bagian 4. Aplikasi tidak sedang berjalan (web, API, dan Docker mati), jadi temuan tampilan berasal dari kode, bukan tangkapan layar. Cek ulang di browser sebelum dikerjakan.

Prioritas: **P1** mengubah makna angka atau keputusan, **P2** mengurangi beban baca, **P3** kerapian.

---

## 1. Masalah data dan metrik (paling penting)

| # | Temuan | Lokasi | Kenapa bermasalah | Usulan | Prio |
|---|---|---|---|---|---|
| D1 | Hero dan peringkat wilayah memakai **jumlah jiwa miskin absolut** | `HalamanRingkasan.tsx:83-96` | Kecamatan berpenduduk banyak selalu tampak "terparah". Riset spasial kemiskinan membandingkan wilayah dengan rasio atau persentase, bukan jumlah mentah (Hasibuan dkk. 2019; Khoir dkk. 2025) | Tampilkan **% penduduk miskin** (jiwa miskin / penduduk) sebagai angka utama dan dasar peringkat; jumlah jiwa jadi keterangan. Perlu tabel penduduk per kalurahan (BPS/Dukcapil) | P1 |
| D2 | Satuan kemiskinan 2024 berbeda (tampak KK, bukan jiwa); ditambal heuristik rasio 25% | `Widget.tsx:450-459`, `HalamanRingkasan.tsx:85` | Heuristik menebak; tahun lain yang turun tajam secara wajar bisa salah ditandai "tak sebanding" | Perbaiki di sumber: kolom `satuan` saat `db:import`, atau konversi KK → jiwa dengan faktor resmi. Setelah itu hapus `incomparableYears` | P1 |
| D3 | KPI jalan menghitung **jumlah ruas**, bukan km | `HalamanRingkasan.tsx:113-116, 196` | Ruas 0,3 km dan 12 km dihitung sama. Indikator resmi PUPR untuk jalan kabupaten adalah **kemantapan jalan** (% panjang Baik + Sedang) | Angka utama = **% kemantapan (km)**; km rusak berat jadi keterangan. Data km sudah ada (`panjang_km`, `rusak_berat`) | P1 |
| D4 | Ambang kelas kondisi ruas 20% adalah aturan buatan sendiri | komentar `HalamanRingkasan.tsx:51-52`, fungsi SQL `ruas_props` | Angka "ruas rusak berat" bergantung pada ambang yang tidak dirujuk ke pedoman | Cantumkan dasar ambang (pedoman Bina Marga atau keputusan Dinas PU) di catatan kartu, atau langsung pakai km per kondisi tanpa reklasifikasi ruas | P1 |
| D5 | Kartu bencana menyebut "potensi", padahal yang dihitung **kelas bahaya**, bukan risiko | `HazardCard`, `Widget.tsx:653-682` | Risiko = bahaya × kerentanan ÷ kapasitas. Penentuan bencana prioritas Kulon Progo juga memakai jiwa terpapar dan frekuensi kejadian, bukan luas bahaya saja (Media Komunikasi Geografi 2024) | Ganti label jadi "Kalurahan berkelas bahaya tinggi". Tambahkan **jiwa terpapar** bila InaRISK menyediakannya | P1 |
| D6 | KPI Utilitas Umum menjumlah semua jenis fasilitas | `HalamanRingkasan.tsx:213-217` | Masjid + sekolah + puskesmas dijumlah jadi satu angka yang tidak bisa ditindaklanjuti. Kunci i18n `ov.kpiSpm` menunjukkan niat awal SPM, tapi isinya inventaris | Ganti dengan indikator layanan: mis. fasilitas kesehatan per 10.000 penduduk per kecamatan. Bila data penduduk belum ada, pindahkan kartu ini ke Peta | P2 |
| D7 | KPI Tutupan Lahan menampilkan **luas total** semua kelas | `HalamanRingkasan.tsx:222-227` | Luas total tutupan ≈ luas kabupaten. Angkanya hampir tetap dan tidak menjawab pertanyaan apa pun. Kunci `ov.kpiSawah` menunjukkan niat awal "luas sawah" | Pilih satu: luas sawah/pertanian dan perubahannya, atau hapus kartu dari Ringkasan (komposisi tetap ada di Peta) | P2 |
| D8 | Treemap Pola Ruang menampilkan **luas total rencana** | `PolaRuang`, `Widget.tsx:751-801` | Sama dengan D7: total rencana ≈ luas wilayah. Data `Kesesuaian_Pola_Ruang_dan_Penggunaan_Lahan` sudah diimpor tapi kesesuaiannya tidak ditampilkan | Angka utama = **% luas penggunaan lahan yang tidak sesuai pola ruang**, rincian per kecamatan. Ini yang dibutuhkan perencana | P2 |
| D9 | KPI PJU hanya jumlah titik | `HalamanRingkasan.tsx:205-211` | Blueprint menjanjikan "PJU · % LED" dan rasio per km jalan. Jumlah titik tanpa pembanding tidak menunjukkan cukup atau kurang | Rasio PJU per km jalan per kecamatan, atau pindahkan ke Peta | P2 |
| D10 | Topik "Layer" di grafik tren menghitung jumlah fitur per tahun | `Widget.tsx:484, 490-491` | Jumlah fitur adalah hasil input data, bukan kondisi wilayah. Fitur yang belum diunggah terbaca sebagai "turun" | Hapus topik ini dari tren | P3 |

## 2. Yang belum ada: sintesis lintas indikator

Pertanyaan persona utama di Blueprint A adalah *"Wilayah mana yang paling butuh intervensi tahun ini?"*. Halaman sekarang menjawabnya per sektor secara terpisah: kemiskinan, jalan, bahaya, dan lahan masing-masing punya kartu sendiri, dan pengguna harus menggabungkannya di kepala.

Usulan minimum, tanpa halaman baru:

1. **Tabel prioritas kecamatan/kalurahan** (5–10 baris) dengan kolom: % miskin, % jalan tidak mantap, jumlah jenis bahaya tinggi, dan skor gabungan.
2. Skor gabungan = rata-rata nilai yang dinormalisasi min–max (0–1) per indikator. Bobot sama dulu; bobot AHP baru dipakai bila Bapperida menetapkannya. Tampilkan rumusnya di kartu agar angka bisa ditelusuri (syarat PRD 5.4).
3. Tahap berikutnya: **LISA** (Local Moran's I) pada % miskin per kalurahan untuk menandai klaster *high-high*. Metode ini dipakai pada 165 desa di Bandung Barat (Hasibuan dkk. 2019) dan pada desa di Kulon Progo (Rahayu & Muta'ali 2024). PostGIS tidak punya LISA bawaan, jadi hitung sekali di skrip import (PySAL/GeoDa), bukan per permintaan.

Kartu insight teks (Blueprint F) bisa dibuat dari tabel ini, tanpa query tambahan.

## 3. Tampilan dan interaksi

| # | Temuan | Lokasi | Usulan | Prio |
|---|---|---|---|---|
| U1 | Halaman terlalu panjang untuk persona pimpinan: hero, 3 KPI, tutupan lahan selebar penuh, peta + jalan, tren, pola ruang + bencana (9 blok). Blueprint menargetkan "muat 1 layar di 1440px, 4 KPI" | `HalamanRingkasan.tsx:172-254` | Urutan baru: (1) 4 KPI: % miskin, % kemantapan jalan, kalurahan bahaya tinggi, % lahan tidak sesuai pola ruang; (2) tabel prioritas + peta; (3) tren. Tutupan lahan, PJU, dan utilitas pindah ke Peta | P2 |
| U2 | Jalan tampil dua kali: KPI ruas rusak berat dan panel Kondisi Jalan | `HalamanRingkasan.tsx:196-203, 234-235` | Gabungkan: panel Kondisi Jalan memuat angka kemantapan (D3) dan daftar 3 ruas terburuk | P2 |
| U3 | Kalimat pembuka "Kondisi wilayah ... **hari ini**" padahal data tahunan (survei/BPS 2023–2025) | `Terjemahan.ts:111` | "Kondisi wilayah Kabupaten Kulon Progo menurut data terakhir {tahun}." | P2 |
| U4 | Dua kontrol waktu: tahun global di header dan rentang lokal di panel tren | `HalamanRingkasan.tsx:42-45, 241` | Dengan 3–5 titik tahunan, rentang lokal hampir tidak berguna. Hapus `YearRange`; tren selalu menampilkan semua tahun | P3 |
| U5 | Rincian hanya muncul saat kursor diarahkan: donut tutupan lahan (`li` tanpa `tabIndex`), `RowTip`, sparkline `aria-hidden` | `Widget.tsx:177-183, 285, 321` | Pengguna sentuh dan keyboard tidak mendapat angka tersebut. Tampilkan angka inti tanpa hover; tambah tombol "Lihat sebagai tabel" (Blueprint G) | P2 |
| U6 | Sumber dan tanggal data hanya ada di kartu bencana | `Widget.tsx:677-679` | Tiap kartu menyebut sumber + tahun data (aturan Blueprint F) | P2 |
| U7 | Warna seri dan kelas jalan ditulis hex di komponen (`POOR_COLOR`, `SEGMENT_PARTS`), bukan token `index.css`; hijau–merah kelas jalan rawan bagi deuteranopia | `Widget.tsx:383-386, 599-606` | Pakai token `--div-*` dari Blueprint C. Label teks sudah ada, jadi risikonya kecil | P3 |
| U8 | Judul halaman = salam + nama pengguna; konteks wilayah dan tahun tidak tampil di judul | `HalamanRingkasan.tsx:136` | Judul "Ringkasan Kulon Progo · {tahun}", salam jadi subjudul | P3 |
| U9 | Konten melebar tanpa batas di layar ≥ 1440px (Gap Blueprint C) | `KerangkaAplikasi.tsx` | `max-w-[1600px] mx-auto` | P3 |

## 4. Yang dikurangi

Berdasarkan bagian 1–3, berikut yang dihapus dari Ringkasan (tetap ada di Peta atau Data):

- Kartu Tutupan Lahan selebar penuh (D7)
- KPI PJU dan KPI Utilitas Umum, sampai ada rasio atau data penduduk (D6, D9)
- KPI "ruas rusak berat", digabung ke panel Kondisi Jalan (U2)
- Topik "Layer" di grafik tren (D10)
- `YearRange` lokal di panel tren (U4)
- Heuristik `incomparableYears`, setelah satuan diperbaiki di data (D2)

Hasilnya halaman lebih pendek dan setiap angka yang tersisa bisa ditindaklanjuti.

## 5. Evaluasi setelah perbaikan

Belum ada pengukuran kegunaan dengan pengguna Bapperida. Dua studi di bawah memakai **System Usability Scale (SUS)** untuk dashboard dan WebGIS pemerintah, dengan skor 69,72 dan 70,50. Rencana minimum:

1. 5–10 responden dari Bapperida dan OPD (pimpinan, analis, operator).
2. Tugas berwaktu, mis. "Sebutkan 3 kalurahan prioritas tahun 2025", "Berapa km jalan rusak berat di Kec. Wates?". Catat waktu, klik, dan galat, seperti metrik efisiensi dan error rate pada studi Zetroem 2025.
3. Kuesioner SUS 10 butir. Acuan umum skor rata-rata adalah 68; di bawahnya berarti perlu perbaikan.

## 5a. Cek ulang 2026-11-20

**Sudah diperbaiki.** Lint web gagal karena redesign Ringkasan (bagian 4) sempat dikerjakan lalu di-rewind: komponen kembali ke versi lama, tetapi `lib/Terjemahan.ts`, `test/Halaman.test.tsx`, dan `test/Celah.test.tsx` tertinggal di versi redesign. Atas keputusan pemilik proyek, ketiganya dikembalikan ke versi lama (dari backup riwayat sesi), jadi dashboard tetap versi lama dan usulan di bagian 1–4 masih berupa backlog.

Coverage API kembali 100% dengan tiga tes baru: registrasi dengan password yang memuat nama, PATCH `/auth/me` dengan `nip: ''`, dan raster InaRISK tanpa data serta seed layer tanpa `sumber`.

**Cek 2026-11-21.** Coverage web kembali 100% (200 tes) lewat tiga berkas tes baru: `test/Bahaya.test.tsx`, `test/CelahRingkasan.test.tsx`, dan `test/CelahAkhir.test.tsx`. Cabang yang tidak mungkin tercapai dihapus, bukan dibuatkan tes: properti `where` di `VectorLayers` (tidak pernah diisi), cabang legenda tanpa `onHidden`, guard `matchMedia` di `PolaRuang`, dan fallback `|| undefined` untuk Tahun data (isiannya wajib). Tes yang gagal acak saat suite penuh disebabkan batas `findBy` 1 detik; batas itu dinaikkan ke 5 detik di `test/Persiapan.tsx`. Mode "Ganti semua" pada unggah SHP sudah dicoba di browser pada layer uji (fitur lama terhapus, tahun data ikut berubah), lalu layer uji dihapus.

## 5c. Cek 2026-11-25: status D1–D5

| No | Status | Catatan |
|---|---|---|
| D1 | **Terbuka, butuh data** | Persentase penduduk miskin perlu jumlah penduduk per kalurahan (BPS/Dukcapil). Tabel itu belum ada di database. |
| D2 | **Terbuka, butuh data** | Satuan data 2024 (KK atau jiwa) harus dipastikan ke Dinsos sebelum dikonversi. Heuristik `incomparableYears` tetap dipakai sampai ada kepastian. |
| D3 | **Selesai** | KPI jalan dihitung dalam **km** dari tabel survei `ruas_jalan`, bukan jumlah ruas. Atas permintaan pengguna, angka utama = **km rusak berat**; pembanding = selisih km dari survei sebelumnya. Kemantapan jalan (% km Baik + Sedang, survei 2025 = 71,0%) dan jumlah ruas tersurvei ada di keterangan. |
| D4 | **Selesai untuk KPI** | Angka utama tidak lagi bergantung pada ambang 20%. Ambang itu masih dipakai untuk warna ruas di peta dan rincian kelas per ruas di kartu jalan; dasar ambangnya tetap perlu dikonfirmasi ke Dinas PU. |
| D5 | **Selesai (label)** | Kartu diganti jadi "Wilayah kelas bahaya tinggi", dengan catatan bahwa angkanya luas kelas bahaya InaRISK, bukan risiko. Jiwa terpapar belum ditambahkan karena datanya belum ada. |

## 5d. Cek 2026-12-07: audit data dan Prioritas Wilayah interaktif

### Data mencurigakan

| No | Temuan | Bukti | Tindakan |
|---|---|---|---|
| A1 | Zona **Tsunami Rendah** (301,7 km²) dan **Gelombang Ekstrem & Abrasi Rendah** (425,9 km², 74% kabupaten) mencakup perbukitan Menoreh, mis. Kalibawang ±30 km dari pantai | `identify` InaRISK di 110,25; -7,66 = `NoData`, tetapi `exportImage` mengirim piksel itu sebagai `0` tanpa tag nodata, lalu `kelasOf(0)` = Rendah | **Diperbaiki** di `toRows` (`inarisk.ts`): nilai ≤ 0 = tanpa data. Migrasi `046_inarisk_nodata.sql` menghapus `tanggal_ambil` agar `autoUpdate` mengunduh ulang. Per 2026-12-07 layanan gempa bumi BNPB masih HTTP 503, jadi zona lama tetap dipakai sampai unduhan berhasil (impor bersifat semua-atau-tidak) |
| A2 | Total jiwa miskin 2024 = 9.821, sedangkan 2025 = 71.432 dan 2026 = 67.250 | Rasio 2025/2024 per kalurahan berkisar 3,5 sampai 13,6 kali (persentil 10 dan 90, median 6,6). Selisih satuan KK ke jiwa akan memberi rasio yang hampir tetap (±3 sampai 4), jadi 2024 memakai definisi atau cakupan lain. Tanjungharjo dan Kalidengen bernilai 0 pada 2024 | **Tidak dipakai untuk perubahan.** Prioritas Wilayah menghitung tren hanya mulai 2025 (`MISKIN_SEBANDING`). Data tidak diubah, menunggu konfirmasi Dinsos |
| A3 | Hitungan "bahaya tinggi per kalurahan" di Prioritas bergantung pada banyaknya potongan poligon, bukan luas | Galur bernilai 4,4 karena zona terpecah per kalurahan | **Diganti**: Σ luas kelas Tinggi (tanpa Multi-Bahaya) ÷ luas kecamatan |
| A4 | 4 titik PJU Jl. Ki Josuto (KAB 219 sampai 222, keterangan "4 ttik bantek") dan 4 titik KAB 543 sampai 546 ("Bantek BPTD '24") memakai koordinat dan nomor tiang yang sama | 17 pasang titik PJU berkoordinat identik; sebagian besar wajar (beberapa lampu pada satu panel) | **Tidak dihapus.** Perlu cek Dishub apakah lampu bantuan 2024 tercatat dua kali |
| A5 | Pantai Glagah 145 m di luar batas kabupaten | Titik di garis pantai | Wajar, dibiarkan |
| A6 | Perubahan jiwa miskin 2025 ke 2026 yang ekstrem: Panjatan 39 ke 136 (+249%), Jangkaran 29 ke 96 (+231%), Sindutan 123 ke 293; sebaliknya Bojong 897 ke 433 (−52%) dan Banguncipto 877 ke 436 (−50%) | Median rasio 2026/2025 = 0,95; persentil 10 dan 90 = 0,68 dan 1,50 | **Dibiarkan dan diperlihatkan.** Titik-titik ini tampil sebagai pencilan di sebar Klassen sehingga mudah dicek ulang ke Dinsos |
| A7 | Kawasan kumuh hanya tercatat di 7 kalurahan (68 titik, 76 ha) | Kueri layer `kawasan-kumuh` | Tidak dijadikan indikator skor (81 kalurahan akan bernilai 0). Ditampilkan sebagai catatan di rincian kalurahan |

Jalan kabupaten (km survei ≤ panjang SK), daya PJU, destinasi (tanpa nama ganda), dan kawasan kumuh (angka sudah numerik setelah migrasi 045) tidak menunjukkan anomali.

### Menu Prioritas Wilayah (disusun ulang per kalurahan)

Versi pertama menghitung 12 kecamatan. Data kemiskinan, bahaya InaRISK, kumuh, dan batas wilayah sebenarnya tersedia per kalurahan, jadi unit analisis diganti ke **88 kalurahan** dan metodenya disesuaikan dengan data yang ada:

| Data | Isi | Dipakai sebagai |
|---|---|---|
| `penduduk-miskin` | Jiwa miskin per kalurahan 2024, 2025, 2026 | Indikator kemiskinan (tahun terakhir) dan tren 2025 ke 2026 |
| `jalan-kabupaten` | 415 ruas, survei 2025, km per kondisi | % panjang ruas rusak ringan atau berat yang melintasi kalurahan (ruas dipotong batas kalurahan, km rusak dibagi menurut proporsi survei). Kalurahan dengan ruas tersurvei < 1 km dianggap tanpa data |
| `potensi-bencana` | Zona InaRISK per kalurahan | Σ luas kelas Tinggi (tanpa Multi-Bahaya) ÷ luas kalurahan |
| `batas-administrasi` | 88 poligon | Luas, peta, dan ketetanggaan queen untuk LISA |
| `kawasan-kumuh` | 7 kalurahan | Catatan di rincian |

Isi halaman:

1. **Bobot indikator**: empat skenario dan slider 0 sampai 5, ditambah ringkasan jumlah kalurahan dengan skor 60 ke atas, kantong kemiskinan, dan anggota klaster tinggi.
2. **Peta kalurahan dengan tiga analisis** yang bisa dipindah:
   - *Skor*: indeks komposit OECD & JRC (2008), lima kelas interval 20.
   - *Klassen*: tipologi Klassen kemiskinan. Jiwa miskin dibanding rata-rata kalurahan, perubahan 2025 ke 2026 dibanding laju kabupaten (−5,9%). Kuadran I kantong kemiskinan, II rawan meningkat, III terkendali, IV membaik. Metode ini dipakai Prawoto & Basuki untuk kantong kemiskinan Kulon Progo.
   - *Klaster*: Local Moran's I (Anselin, 1995, *Geographical Analysis* 27(2), https://doi.org/10.1111/j.1538-4632.1995.tb00338.x) pada skor, bobot queen dibakukan baris, 999 permutasi bersyarat dengan benih tetap, p ≤ 0,05. Warna mengikuti konvensi GeoDa. Hasil saat ini: 9 kalurahan klaster tinggi (Kokap barat, pesisir Galur dan Panjatan).
3. **Peringkat 88 kalurahan** dengan batang sumbangan indikator dan perubahan peringkat terhadap bobot seimbang.
4. **Sebar Klassen**: tiap titik bisa diklik dan dipilih lewat keyboard. Pencilan A6 terlihat di sini.
5. **Rincian kalurahan**: skor, rentang peringkat di empat skenario, indikator dibanding rata-rata kalurahan, tipe Klassen beserta angka dua tahunnya, klaster LISA dengan p semu, catatan kumuh, dan tautan ke Ringkasan dan Peta kecamatannya.
6. **Unduh CSV** berisi indikator, perubahan, skor, tipe Klassen, klaster, dan bobot.

Endpoint `GET /stats/prioritas` menggantikan `GET /stats/kecamatan-geo` dan mengirim semua bahan dalam satu FeatureCollection (±3 detik, ditahan peramban 1 jam). Fungsi klien `statsKec` dan `timeseriesKec` dihapus karena tidak dipakai lagi. Endpoint API yang tidak dipanggil klien mana pun juga dihapus beserta tesnya: `GET /layers/:slug`, `GET /stats/layers/:slug/kecamatan`, `GET /stats/timeseries/kecamatan`, dan `GET /stats/batas-kabupaten`. `PUT /settings/:key` juga dihapus: tidak ada layar yang memanggilnya. Pengaturan (urgensi, keputusan, keterpaparan) kini diubah lewat SQL atau migrasi. Validasi regex ikut hilang, jadi pola baru wajib dicek sah di JavaScript dan PostgreSQL sebelum disimpan.

## 5e. Cek 2026-12-11: pembersihan data dan penataan ulang Prioritas Wilayah

Dicek di Chrome (dev server lokal, data Docker).

### Data

| No | Temuan | Tindakan |
|---|---|---|
| A2 | Jiwa miskin 2024 (88 baris, total 9.821) berbeda definisi dengan 2025 dan 2026 | **Dipindah ke tempat sampah** lewat migrasi `047_buang_data_ganda.sql`. Bisa dipulihkan dari tab Terhapus di menu Data bila Dinsos mengirim angka 2024 yang sebanding |
| A4 | PJU KAB 543 sampai 546 ("Bantek BPTD '24") adalah catatan kedua dari 4 lampu bantek KAB 219 sampai 222: lokasi, panel 2 E/S1-372, 90 W LED, dan 5.500 VA sama | **Dipindah ke tempat sampah** (migrasi 047). PJU kini 913 titik. Pasangan titik berkoordinat sama yang lain bernama APJ berbeda pada satu panel, jadi dibiarkan |
| A1 | Zona Tsunami dan Gelombang Ekstrem kelas Rendah palsu masih ada (Girimulyo, Kalibawang) | `db:inarisk` dicoba ulang 2026-12-11, gagal: `layer_bahaya_gelombang_ekstrim_dan_abrasi` HTTP 503. Data lama utuh; `autoUpdate` harian mencoba lagi. Skor Prioritas tidak terdampak karena hanya memakai kelas Tinggi |
| B1 | Apakah indeks Multi-Bahaya resmi InaRISK bisa menggantikan indikator bahaya buatan sendiri? | **Tidak.** Diuji dengan skor kelas berbobot luas (Rendah 1/3, Sedang 2/3, Tinggi 1): P75 = maksimum = 1,0, dan 34 kalurahan tertutup ≥ 95% kelas Tinggi. Indeks jenuh dan tidak membedakan kalurahan. Indikator tetap Σ luas kelas Tinggi per jenis ÷ luas kalurahan (sebaran 0,22 sampai 4,0, skew 0,22) |
| B2 | Apakah min–max cocok untuk data ini? | **Ya.** Skew jiwa miskin 0,48, jalan rusak 0,58, bahaya 0,22: tidak ada pencilan berat yang memampatkan nilai lain, jadi winsorisasi atau peringkat persentil tidak diperlukan (OECD & JRC, 2008, bab normalisasi) |

Join nama kalurahan antarlayer (batas, miskin, bencana, kumuh) bersih: tidak ada nama ganda lintas kecamatan dan tidak ada nama yatim. Data jalan kabupaten konsisten (km survei ≤ panjang SK, panjang geometri sesuai).

### Tampilan Prioritas Wilayah

- Angka utama (kalurahan dianalisis, skor 60 ke atas, kantong kemiskinan, klaster tinggi) dipindah dari dasar kartu bobot ke strip di puncak halaman, sesuai pola KPI di atas rincian (Bach dkk., 2023).
- **Rekap per kecamatan** baru: rata-rata skor kalurahan per kecamatan, diurutkan. Klik kecamatan untuk menyaring peringkat dan meredupkan kecamatan lain di peta; klik lagi untuk melepas.
- Rincian kalurahan dan sebar Klassen ditumpuk di kolom kanan, sejajar dengan peringkat, sehingga tidak ada kolom kosong.
- Sumbu tegak sebar Klassen berskala logaritmik (log rasio tahun ke/dari). Pencilan +249% (Panjatan) tidak lagi menekan sebagian besar titik ke satu garis.
- Bulatan warna dekoratif di depan label indikator, tipologi, dan klaster dihapus. Warna indikator tetap terbaca dari slider, batang, dan legenda garis di kartu peringkat.
- Paragraf metode jadi panel "Metode dan sumber data" yang bisa dibuka-tutup.

### Prioritas Wilayah menjadi Analisis Wilayah

Menu diberi nama baru **Analisis Wilayah** (route tetap `/prioritas`). Isinya tidak lagi hanya skor prioritas: tiap kalurahan kini punya profil layanan dan ruang.

| Perubahan | Dasar |
|---|---|
| Indikator skor keempat **Jarak ke faskes**: jarak rata-rata tiap poligon permukiman (tutupan lahan) ke titik utilitas umum jenis Kesehatan terdekat, dibobot luas permukiman | Dimensi pelayanan dasar Indeks Pembangunan Desa (BPS dan Bappenas). Sebaran 0,1 sampai 5,7 km (87 kalurahan); terjauh Jatimulyo 5,7, Hargotirto 5,2, Kalirejo 3,5 |
| Skenario bobot jadi lima (tambah **Akses**). Bobot ganda = 40% skor, sisanya 20% | Uji sensitivitas OECD dan JRC (2008) |
| **Peta indikator tunggal** (pilihan di atas peta): 4 indikator skor + ketidaksesuaian pola ruang, 5 kelas kuantil | Sebaran tiap indikator berbeda; interval tetap memampatkan warna |
| **Layanan dan ruang** di rincian: % luas penggunaan lahan tidak sesuai pola ruang, luas permukiman, kawasan kumuh, jumlah faskes, sekolah, tempat ibadah, titik PJU, destinasi wisata | Konteks; tidak ikut skor |
| CSV memuat kolom jarak faskes dan ketidaksesuaian ruang | |
| Endpoint `/stats/prioritas` memakai `SET LOCAL jit = off`: 6,4 detik menjadi 3,2 detik | JIT PostgreSQL mengompilasi kueri PostGIS sekali jalan |

Panel metode kini mencantumkan rujukan: OECD & JRC (2008), Anselin (1995), Klaassen (1965), Bappenas & BPS (2015).

Catatan data: Kulur tanpa poligon permukiman (kawasan bandara) sehingga jarak faskes kosong. Tuksono 70% tidak sesuai pola ruang, kemungkinan karena rencana kawasan industri; perlu dicek ke RTRW.

### Penataan ulang dengan tab dan uji keterkaitan indikator

Halaman dipecah menjadi empat tab (tersimpan di URL `?tab=`): **Peta dan peringkat**, **Tipologi dan klaster**, **Banding**, **Metode**. Angka utama di atas tab bisa diklik dan membawa ke tab penjelasnya.

- Tab Tipologi: sebar Klassen, daftar kalurahan per kuadran dan per klaster LISA. Rincian kalurahan menempel di kolom kanan, jadi klik titik atau nama langsung memperbarui rincian.
- Tab Metode: definisi tiap indikator dalam bentuk daftar, rujukan, dan **matriks korelasi Spearman** (langkah analisis multivariat, OECD & JRC, 2008).
- **Jarak ke sekolah** (semua jenjang, 341 titik) ditambahkan ke profil, peta indikator, banding, dan CSV. Sebaran 0,14 sampai 1,63 km, rata-rata 0,53 km. Tidak ikut skor karena jenjang belum tercatat.

Hasil korelasi (88 kalurahan): tidak ada pasangan dengan |ρ| ≥ 0,7, jadi keempat indikator skor tidak saling tumpang tindih. Jiwa miskin dan bahaya tinggi berkorelasi negatif sedang (ρ = −0,57): kalurahan dengan banyak penduduk miskin cenderung tidak berada di zona bahaya tinggi, sehingga kedua indikator saling melengkapi dalam skor. Jarak ke faskes dan jarak ke sekolah ρ = 0,43.

### Bangun ulang: ruang kerja Analisis Prioritas (2026-12-12)

Menu berganti nama menjadi **Analisis Prioritas**. Seluruh perhitungan kini ada di `apps/web/src/features/prioritas/Perhitungan.ts` (indikator, skor, Klassen, LISA, Spearman, kuantil, Theil, skalogram). Rumus skor tidak berubah. Halaman dipadatkan menjadi tiga blok:

1. **Kepala**: skenario bobot (5 preset), tombol *Atur bobot* untuk membuka slider, tahun, unduh CSV. Di bawahnya empat angka utama dan **Temuan utama**, empat kalimat yang dihitung ulang dari data setiap kali bobot atau tahun berganti.
2. **Ruang kerja**: peta (8 kolom) dan profil kalurahan terpilih (4 kolom) dengan tinggi sama. *Tampilan peta* bisa memilih Skor, Klassen, Klaster, **Orde pelayanan**, atau satu indikator (kelas kuantil).
3. **Satu panel bertab** (`?tab=`), jadi hanya satu analisis yang tampil pada satu waktu:
   - **Daftar kalurahan**: urut per kolom, cari nama, saring kecamatan, centang untuk banding.
   - **Kecamatan**: rekap rata-rata skor dan indikator; klik nama untuk menyaring.
   - **Ketimpangan**: dekomposisi Theil T skor antar dan dalam kecamatan (Shorrocks, 1980, *Econometrica*; Akita, 2003, *The Annals of Regional Science*).
   - **Skalogram**: matriks Guttman tujuh jenis fasilitas pelayanan, koefisien reproduksibilitas, orde I sampai III (Rondinelli, 1985).
   - **Tipologi dan klaster**, **Banding**, **Metode**.

Hasil dengan data saat ini (bobot seimbang, 2026):

- 88 kalurahan, 3 berskor 60 ke atas, 25 kantong kemiskinan, 5 dalam klaster tinggi. Kokap punya rata-rata tertinggi (59). Hargotirto, Hargowilis, dan Hargorejo sekaligus kantong kemiskinan dan klaster tinggi.
- **Theil**: T = 0,067, terdiri atas 46% antarkecamatan dan 54% dalam kecamatan. Penyasaran program cukup per kecamatan tidak memadai, karena kalurahan dalam satu kecamatan sama berbedanya dengan kecamatan satu sama lain.
- **Skalogram**: CR = 0,88, sedikit di bawah ambang 0,90, karena kantor pemerintahan, sekolah, dan tempat ibadah ada di hampir semua kalurahan. Orde dibagi dengan lebar kelas (maks − min) / 3 dari sebaran yang teramati, hasilnya 15 kalurahan orde I, 53 orde II, 20 orde III. PJU tidak ikut skalogram karena baru tercatat di 15 kalurahan.

### Celah fitur dan route yang tersisa

Route sekarang: `/` (Ringkasan), `/peta`, `/prioritas`, `/data/:slug`, `/pengguna`, `/log`, `/akun`.

| Prioritas | Celah | Usulan |
|---|---|---|
| Sebagian selesai | Profil kalurahan kini bisa ditautkan lewat `/prioritas?kal=Nama&kec=Nama` | Bila perlu halaman cetak penuh: route `/wilayah/:kalurahan` dengan semua layer dan tren |
| Tinggi | Jiwa miskin masih **absolut**, tanpa jumlah penduduk per kalurahan | Minta data penduduk Dukcapil per kalurahan lalu ganti indikator ke % penduduk miskin |
| Selesai | Perbandingan kalurahan | Tabel **Banding kalurahan**: sampai 4 kalurahan berdampingan dengan rata-rata semua kalurahan |
| Sedang | Tidak ada **laporan cetak / PDF** untuk rapat Musrenbang | Tampilan cetak profil kalurahan |
| Sebagian selesai | Jarak ke sekolah sudah tampil sebagai profil, belum ikut skor | Masukkan ke skor setelah jenjang sekolah (SD/SMP/SMA) tercatat |
| Rendah | Tidak ada pemantauan **program/realisasi** (anggaran, kegiatan per kalurahan) | Butuh sumber data baru dari Bapperida |

## 5f. Cek 2026-12-13: optimasi Analisis Prioritas dan tab Kawasan strategis

### Temuan audit

- **Data kawasan strategis tersedia tetapi tidak dianalisis.** Layer `kawasan-strategis` (4 SRS), `aerotropolis` (7 zona), dan `geopark` (5 geosite) hanya tampil sebagai poligon di Peta. Tidak ada halaman yang menjawab "apa isi kawasan ini dibanding kabupaten".
- **Menu tidak berkelompok.** Ringkasan, Peta, Analisis Prioritas, dan Data berada di satu bagian "Menu" tanpa membedakan ikhtisar, analisis, dan pengelolaan data.
- **Analisis Prioritas lambat dibuka pertama kali.** `GET /stats/prioritas` dihitung ulang tiap permintaan: 5.601 ms (diukur di Chrome, `cache: no-store`). Seluruh halaman menunggu kueri ini.
- **Kontras di bawah WCAG.** Lencana skor di profil kalurahan memakai teks putih di kelas 40–60 (#fc8d59, ±2,3:1); lencana jumlah peringatan di header 2,16:1 pada mode gelap. Aksesibilitas Lighthouse semua halaman setelah login 96–97.
- **Penyangga KSPN Borobudur tidak ada di basis data.** Tidak ada layer atau fitur dengan batas kawasan ini, sehingga tidak dapat dianalisis. Halaman menuliskannya sebagai keterbatasan, tidak diisi data pengganti.
- **Zona Aerotropolis radius 15 km (25.580 ha) mencakup semua zona Aerotropolis lain.** Angkanya tidak boleh dijumlahkan dengan zona di dalamnya.
- **Geosite Geopark hanya 0,1 sampai 12 ha**, lebih kecil dari ketelitian peta tutupan lahan dan InaRISK. Angkanya indikatif.

### Perubahan

| Menu (bagian) | Route | Fungsi | Dataset | Interaksi | Status |
|---|---|---|---|---|---|
| Ringkasan (Ikhtisar) | `/` | Kondisi umum, KPI, tren | Semua layer | Filter kecamatan & tahun, kartu dapat diatur | Dipertahankan |
| Peta (Analisis Wilayah) | `/peta` | Eksplorasi spasial, atribut, pencarian | Semua layer | Layer on/off, filter, popup atribut | Dipertahankan |
| Analisis Prioritas (Analisis Wilayah) | `/prioritas` | Skor komposit, Klassen, LISA, Theil, skalogram | Miskin, jalan, InaRISK, tutupan, penggunaan lahan, utilitas | Bobot, tahun, pilih kalurahan, banding, CSV | Dipertahankan |
| Tab Kawasan strategis di Analisis Prioritas | `/prioritas?tab=kawasan` | Overlay kawasan vs tutupan lahan, pola ruang, bahaya, fasilitas, jalan, kalurahan | `kawasan-strategis`, `aerotropolis`, `geopark` + 8 layer tematik | Filter kelompok, pilih di peta/tabel, urutkan kolom, CSV | **Baru (tab, bukan menu)** |
| Data (Pengelolaan Data) | `/data/:slug?` | Katalog, CRUD, unggah SHP/GeoJSON, sampah | Semua layer | Tabel, form, unggah | Dipertahankan |
| Pengguna, Log Aktivitas (Administrasi) | `/pengguna`, `/log` | Akun dan riwayat perubahan | `users`, `audit_log` | Sesuai peran | Dipertahankan |

- API baru `GET /stats/kawasan` (`apps/api/src/modules/stats.ts`). Kawasan dan poligon target dipecah dengan `ST_Subdivide` ke tabel sementara berindeks GiST, lalu luas irisan dihitung geodesik. Kueri langsung butuh ±57 dtk, versi pecahan ±25 dtk. Hasil ditahan di memori per versi data (max `updated_at` layer terkait) dan dihitung di latar saat API start. Uji coba titik-di-permukaan (±4 dtk) ditolak karena salah hitung poligon hutan besar di tepi kawasan.
- Tampilan `apps/web/src/features/kawasan/` (perhitungan di `Perhitungan.ts`, teruji), dimuat malas sebagai tab di Analisis Prioritas: kode dan kuerinya baru diminta saat tab dibuka. Atas permintaan pengguna tidak ada menu baru; sidebar hanya dikelompokkan (Ikhtisar, Analisis Wilayah, Pengelolaan Data).
- `GET /stats/prioritas` kini ditahan server per versi data (`byVersion`, dipakai bersama dengan `/stats/kawasan`) dan dihangatkan saat API start: 5.601 ms menjadi 34 ms. Kueri SQL tidak berubah (dibandingkan dengan salinan terkompilasi sebelum perubahan).
- Kontras: lencana skor teks putih hanya untuk skor 60+ dan `font-bold`; lencana peringatan memakai teks gelap di mode gelap.

### Metode

| Fitur | Dataset | Variabel | Metode | Output |
|---|---|---|---|---|
| Komposisi tutupan lahan | `tutupan-lahan` | luas per `kelas` | Overlay irisan; location quotient LQ = (luas kelas / luas kawasan) / (luas kelas kabupaten / luas kabupaten) | % luas, LQ per kelas; kelas LQ ≥ 1,2 dan ≥ 5% luas disebut di Temuan |
| Kesesuaian pola ruang | `penggunaan-lahan` | `kesesuaian` | Overlay irisan (pendekatan Hasriyanti dkk. 2025) | % luas Tidak Sesuai vs kabupaten |
| Keterpaparan bahaya | `potensi-bencana` (InaRISK) | `jenis_bahaya`, `kelas` = Tinggi | Overlay irisan | % luas kawasan di kelas Tinggi per jenis vs kabupaten |
| Fasilitas & jalan | `utilitas-umum`, `pju`, `destinasi-pariwisata`, jalan kab/prov/nas | jumlah titik, panjang | Spatial join titik-dalam-poligon; panjang irisan garis | Jumlah, per 1.000 ha, km/km², pembanding kabupaten |
| Kalurahan tercakup | `batas-administrasi`, `penduduk-miskin` | luas irisan, jiwa miskin | Overlay; irisan < 1 ha dibuang (sisa garis batas) | Daftar kalurahan, % luas kalurahan tercakup, jiwa miskin tahun terbaru |

Jiwa miskin **tidak** dijumlahkan per kawasan: data kemiskinan per kalurahan, dan membaginya menurut luas irisan berarti mengasumsikan penduduk miskin tersebar merata. Asumsi itu tidak didukung data (lihat D1, data penduduk belum ada).

### Hasil uji (2026-12-13)

- API: 17 berkas, 130 tes lulus, cakupan 100% (statements, branches, functions, lines).
- Web: lint lulus; 47 berkas, 341 tes lulus, cakupan 100%. Catatan: `Data.test.tsx` sesekali gagal karena batas waktu bila dijalankan dengan banyak worker paralel; lulus 27/27 sendirian dan lulus di suite penuh `--maxWorkers=4`.
- Chrome (manual, login superadmin): `/`, `/peta`, `/prioritas` (8 tab), `/data`, `/pengguna`, `/log`, `/akun` termuat tanpa galat konsol; `/kawasan` menampilkan 404 (sengaja, bukan menu).
- Lighthouse desktop (`npm run lighthouse -w apps/web`, Performance/Accessibility/Best Practices/SEO): login 99/100/100/100, ringkasan 58/100/100/100, peta 66/100/100/100, prioritas 72/100/100/100, data 95/100/100/100, pengguna 98/100/100/100, log 96/100/100/100, akun 98/100/100/100. Skor performa berpeta (ringkasan, peta, prioritas) bervariasi antar-run (ringkasan 58–79, prioritas 72–77); waktu blokir didominasi parsing MapLibre (±390 + 140 ms). Ringkasan di bawah batas skrip (0,88), belum ditangani di sesi ini.

### Keterbatasan

- Setelah data berubah (unggah, edit, pembaruan otomatis InaRISK), permintaan pertama menghitung ulang: Prioritas ±6 dtk, Kawasan ±25 dtk. Pemanasan otomatis hanya saat API start.
- Penyangga KSPN Borobudur belum ada batasnya. Bila poligon diunggah ke layer Kawasan Strategis, halaman otomatis menghitungnya.
- Tutupan lahan 208 poligon (±11 ha) tanpa kelas tampil sebagai "Tanpa kelas".
- LQ menyatakan konsentrasi relatif, bukan besaran: kelas berluas kecil bisa ber-LQ tinggi (Esri, *How Calculate Location Quotients works*).

## 5g. Cek 2026-12-13 (lanjutan): redesign Analisis Prioritas menjadi analisis sebaran dan ketimpangan

Menu dan route tidak bertambah. Seluruh perubahan berada di `/prioritas`.

### Temuan audit

| Tingkat | Temuan |
|---|---|
| Critical | Theil dihitung pada skor komposit min–max. Skor itu relatif terhadap kalurahan lain, sehingga nilai ketimpangannya tidak bermakna. |
| High | Hierarki halaman berorientasi prioritas: skenario bobot di paling atas, keempat KPI menghitung kelas prioritas, dan tab bawaan berupa daftar peringkat. |
| High | Belum ada uji autokorelasi spasial global per indikator. LISA hanya diterapkan pada skor. |
| High | Tabel kecamatan merata-ratakan jumlah jiwa miskin, padahal agregat yang benar adalah jumlah. Persen jalan tidak mantap juga dirata-rata tanpa bobot panjang ruas. |
| Medium | Daftar tab melebar melebihi layar pada 640–1023 px karena `sm:w-fit` tanpa `max-w-full`. Kartu Metode melebar 17 px pada layar 390 px. |
| Medium | Temuan "Jiwa miskin menyumbang x% skor sepuluh teratas" hanya mengulang bobot, bukan kondisi wilayah. |

### Perubahan

- Kartu teratas menjadi **Kondisi wilayah**. Angkanya dihitung dari data mentah dan tidak berubah oleh bobot:
  - jumlah jiwa miskin beserta laju kabupaten dari tahun yang sebanding;
  - konsentrasi kemiskinan, yaitu pangsa 20% kalurahan teratas;
  - persen jalan kabupaten tidak mantap, dibobot panjang ruas;
  - jarak permukiman ke faskes, dirata-rata dengan bobot luas permukiman, beserta kalurahan terjauh.
- Temuan utama ditambah dua butir: konsentrasi kemiskinan dan Moran's I jiwa miskin. Temuan kontribusi bobot dihapus.
- Skenario bobot dipindah ke bilah tersendiri di atas peta, dengan catatan bahwa bobot hanya memengaruhi skor, peringkat, dan klaster skor.
- Tab baru bawaan **Sebaran dan ketimpangan** (`Ketimpangan.tsx`), menggantikan Theil pada skor. Isinya:
  - matriks per indikator mentah: kalurahan berdata, rata-rata, rentang, koefisien variasi, Theil T, porsi antarkecamatan, Moran's I dengan p semu, dan pola spasial;
  - definisi setiap istilah statistik langsung di bawah tabel;
  - rincian per kecamatan untuk indikator yang dipilih, disertai kalimat interpretasi;
  - tombol "Tampilkan di peta" yang mengganti tampilan peta ke indikator itu lalu menggulir ke peta.
- Urutan tab mengikuti alur baca: sebaran dan ketimpangan, kecamatan, tipologi, skalogram, kawasan, data kalurahan, banding, metode. Tab "Daftar kalurahan" diganti namanya menjadi "Data kalurahan".
- Tabel kecamatan sekarang menjumlahkan jiwa miskin dan memakai persen jalan tidak mantap yang dibobot panjang ruas.
- Metode diperbarui: Theil dihitung pada indikator mentah, Moran's I ditambahkan, dan rujukan Moran (1950) ditambahkan.
- Responsif: daftar tab kini bergulir di dalam wadahnya (`max-w-full`), dan kartu grid Metode diberi `min-w-0`.

### Metode

- **Moran's I global** (Moran, 1950):
  - ketetanggaan queen, dibakukan per baris;
  - p semu dari 999 permutasi dengan seed tetap, sehingga hasilnya dapat diulang;
  - hasilnya null bila kalurahan berdata kurang dari 3, tidak ada variasi, atau tidak ada tetangga.
- Moran's I menyatakan hubungan letak saja, bukan sebab-akibat. Hasilnya bergantung pada batas kalurahan (MAUP), dan pola di tingkat kalurahan tidak berlaku untuk rumah tangga (ecological fallacy).
- **Koefisien variasi** dihitung dengan simpangan baku populasi dibagi rata-rata.
- **Theil T** memakai fungsi `theil()` yang sudah ada dan didekomposisi menjadi komponen antar- dan dalam kecamatan (Shorrocks, 1980; Akita, 2003).

### Hasil uji (2026-12-13, lanjutan)

- Web:
  - lint (`tsc --noEmit`) lulus;
  - 47 berkas, 343 tes lulus;
  - cakupan 100% untuk statements, branches, functions, dan lines.
- Puppeteer headless, login superadmin, delapan tab:
  - lebar dokumen sama dengan viewport pada 390, 820, dan 1440 px di semua tab;
  - tidak ada galat konsol.
- Chrome manual:
  - klik indikator mengganti rincian kecamatan;
  - tombol peta mengganti tampilan ke indikator terpilih dan menggulir ke peta.
- Lighthouse desktop:

  | Halaman | Skor | Keterangan |
  |---|---|---|
  | prioritas | 79/100/100/100 | Sebelumnya 72. TBT 310 ms, LCP 1,5 dtk, CLS 0. |
  | login | 99/100/100/100 | |
  | ringkasan | 66/100/100/100 | Di bawah batas skrip 0,88. Bukan bagian menu ini. |
  | peta | 64/100/100/100 | |
  | data | 94/100/100/100 | |
  | pengguna | 98/100/100/100 | |
  | log | 96/100/100/100 | |
  | akun | 98/100/100/100 | |

### Tambahan kartografi (2026-12-13)

- Peta Prioritas kini memakai komponen `ScaleCoords` yang sama dengan halaman Peta. Komponen ini menampilkan skala garis metrik dan koordinat kursor.
  - Posisinya di kanan bawah peta.
  - Pada layar sempit, letaknya dinaikkan ke atas legenda karena legenda selebar peta.
- `ScaleCoords` mendapat properti opsional `className` untuk menggeser posisinya.
- Tab Metode kini mencantumkan sumber data setiap layer masukan, diambil dari metadata layer (nama, sumber, tahun).
- Hasil uji:
  - web: 344 tes lulus, cakupan 100%;
  - Lighthouse prioritas: tiga run berturut-turut 71, 76, dan 76 untuk Performance, sementara Accessibility, Best Practices, dan SEO tetap 100.

### Keterbatasan

- Data penduduk per kalurahan belum tersedia. Karena itu:
  - Indeks Williamson dan Theil berbobot penduduk belum dapat dihitung;
  - jiwa miskin berupa jumlah, bukan tingkat kemiskinan, sehingga mengukur konsentrasi.
- Data PDRB atau sektor per kalurahan belum tersedia, sehingga LQ ekonomi dan shift-share tidak dapat diterapkan.

## 5b. Keamanan dan infrastruktur

| Aspek | Kondisi | Keputusan |
|---|---|---|
| Brute force login | express-rate-limit: 10 gagal/15 menit per IP | **Ditambah** limit per email (5 gagal/15 menit, `app.ts`) dan nginx `limit_req` 10/menit per IP, burst 5 (`docker/nginx.conf`) |
| `TRUST_PROXY` | Dikunci `2` di compose, padahal produksi tanpa proxy depan: header `X-Forwarded-For` palsu dipercaya dan limit per IP bisa dilewati | **Diperbaiki**: `PROD_TRUST_PROXY` di `.env`, default `1` |
| Rate limit lain / throttling | Global 1500/15 menit (tile dikecualikan), registrasi 5, upload 30 | Sudah cukup |
| Caching | Aset hash `max-age` maksimal, `index.html` divalidasi ulang, tile `private` 1 hari dengan versi di URL, foto `immutable`, TanStack Query di klien | `/stats/batas-kabupaten` memakai `public` padahal di balik login. Risiko rendah (batas wilayah = data publik); ganti ke `private` bila ingin konsisten. Cache sisi server (Redis) belum perlu |
| Load balancing | 1 VM, 1 container API | Belum perlu. Bila API diskalakan, store rate limit harus dipindah ke Postgres/Redis karena sekarang di memori proses |
| Reverse proxy | nginx: gzip, header keamanan, CSP, batas body 55 MB | TLS + HSTS wajib dipasang di nginx karena tidak ada proxy depan |
| API gateway | nginx sudah merutekan `/api` dan `/uploads` | Tidak perlu gateway terpisah |
| CI/CD | Belum ada | **Ditambah** `.github/workflows/ci.yml`: lint, tes dengan PostGIS, build, build image Docker. Deploy tetap manual (`docs/DEPLOY.md` bagian 6) |
| Health check & shutdown | `/health` menguji DB; SIGTERM menutup server lalu pool DB | Sudah ada |

---

## 6. Rujukan

Peringkat SINTA dicek langsung di profil jurnal pada sinta.kemdiktisaintek.go.id pada 2026-11-19. Peringkat bisa berubah tiap periode akreditasi.

### Kemiskinan dan analisis spasial

| Rujukan | SINTA | Dipakai untuk |
|---|---|---|
| Khoir, R. A., Sambodo, N. P., & Salim, A. (2025). Analisis Pola Spasial Persebaran Penduduk Miskin di Kota Yogyakarta. *Jurnal Pembangunan Wilayah dan Kota*, 21(3), 331–344. https://doi.org/10.14710/pwk.v21i3.68421 | S2 | D1, bagian 2. Data DTKS 2023 (29.481 sasaran), pola berkelompok dengan Average Nearest Neighbor. Salah satu penulis dari Bappeda Kota Yogyakarta |
| Hasibuan, Juanda, & Mulatsih (2019). Analisis Sebaran dan Faktor Penyebab Kemiskinan di Kabupaten Bandung Barat. *Jurnal Agribisnis Indonesia*, 7(2), 79–91. https://doi.org/10.29244/jai.2019.7.2.79-91 | S2 | Bagian 2. Moran's I 0,464 pada 165 desa; LISA: 17 desa high-high, 31 low-low |
| Rahayu, D., & Muta'ali, L. (2024). Pola Spasial Pergeseran Pusat Pertumbuhan Desa di Kabupaten Kulon Progo. *Journal of Regional and Rural Development Planning*, 8(3), 197–212. https://doi.org/10.29244/jp2wd.2024.8.3.197-212 | S3 | Bagian 2. Kulon Progo kabupaten termiskin dan paling timpang di DIY; Moran's I dan LISA; pusat pertumbuhan desa tidak menimbulkan efek tetes ke bawah |
| Widiyanto, D. (2018). An Exploration of Food Insecurity, Poverty, Livelihood and Local Food Potentials in Kulon Progo Regency, Indonesia. *Forum Geografi*, 32(1). https://doi.org/10.23917/forgeo.v32i1.5818 | S1 | D1, bagian 2. 20 dari 88 desa berkategori parah (11 kemiskinan, 7 rawan pangan, 2 keduanya); mayoritas di zona perbukitan. Contoh tipologi 3×3 kemiskinan × kerawanan pangan |
| Prawoto, N., & Basuki, A. T. Penyusunan indikator dan pemetaan kantong kemiskinan Kabupaten Kulon Progo. *Jurnal Ekonomi & Studi Pembangunan* (UMY). https://journal.umy.ac.id/index.php/esp/article/download/1239/1297/3492 | S2 | Bagian 2. Kantong kemiskinan per kecamatan dengan LQ dan Tipologi Klassen. Volume dan tahun belum terverifikasi (PDF tidak bisa diakses otomatis); cek sebelum dikutip |

### Bencana

| Rujukan | SINTA | Dipakai untuk |
|---|---|---|
| Menentukan Jenis Bencana Prioritas pada Level Kabupaten: Studi Kasus Kabupaten Kulon Progo. *Media Komunikasi Geografi*, 25(1), 243–256 (2024). https://ejournal.undiksha.ac.id/index.php/MKG/article/view/74329 | S3 | D5. Prioritas Kulon Progo: longsor dan banjir; kriteria luas bahaya, jiwa terpapar, frekuensi kejadian dari InaRISK. Nama penulis belum terverifikasi (halaman menolak akses otomatis) |

### Dashboard, WebGIS, dan evaluasi kegunaan

| Rujukan | SINTA | Dipakai untuk |
|---|---|---|
| Mulyani, E., Yusuf, D., & Rini, E. M. (2025). Implementasi Usability Testing dengan System Usability Scale pada Dashboard Monitoring Dinas Kesehatan Kabupaten Banyuwangi. *Journal Zetroem*, 7(1), 1–10. https://doi.org/10.36526/ztr.v7i1.4184 | S2 | Bagian 5. SUS 69,72; efisiensi 96,13%; error rate 2,22%; klik turun dari 8 ke 5 |
| Evaluasi Usability pada Web GIS Pemantauan Kesehatan Hutan Menggunakan Metode System Usability Scale (SUS). *MATRIK*, Universitas Bumigora (2020). https://journal.universitasbumigora.ac.id/index.php/matrik/article/view/709 | S2 | Bagian 5. SUS 70,50 (kategori *good*) untuk WebGIS. Nama penulis belum terverifikasi |
| Fatoni (2026). Optimizing Regional Financial Information Systems in Indonesia: A CIPP Evaluation Approach to Institutional Capacity Asymmetry. *Jurnal Bina Praja*, 18(1), 35–45. https://doi.org/10.21787/jbp.18.2026.3280 | S2 | Konteks: kesenjangan SDM dan infrastruktur digital pemda dalam sistem data terpadu (SIPD). Relevan untuk bab latar belakang, bukan desain |

### Kawasan strategis (overlay dan LQ)

| Rujukan | SINTA | Dipakai untuk |
|---|---|---|
| Hasriyanti, Asriana, Syarif, Munirah Latief, Alonge, A., & Abiola, E. (2025). Analisis Kesesuaian Pemanfaatan Ruang di Lingkungan Pesisir Kecamatan Barru Kabupaten Barru Sulawesi Selatan. *Jurnal Wilayah dan Lingkungan*, 13(1), 63–74. https://doi.org/10.14710/jwl.13.1.63-74 | Belum dicek di portal SINTA | 5f. Overlay pemanfaatan ruang eksisting terhadap pola ruang RTRW, dilaporkan sebagai % luas sesuai/tidak sesuai. Metadata DOI dicek di Crossref 2026-12-13 |
| ESPON. Indicator: Location Quotient for Land Use at LAU2 level. https://database.espon.eu/indicator-other-data/1833 | Pedoman lembaga | 5f. LQ untuk kelas penggunaan lahan (lahan pertanian, lahan terbangun, hutan) terhadap wilayah pembanding |
| Esri. How Calculate Location Quotients works (ArcGIS Pro). https://doc.esri.com/en/arcgis-pro/latest/tool-reference/spatial-statistics/how-calculate-location-quotients-works.html | Dokumentasi teknis | 5f. Definisi LQ dan peringatan bahwa LQ tinggi belum tentu berarti luas besar |

### Pendukung internasional (bukan SINTA, terindeks Scopus Q1)

- Sarikaya, A., Correll, M., Bartram, L., Tory, M., & Fisher, D. (2019). What Do We Talk About When We Talk About Dashboards? *IEEE TVCG*, 25(1). https://doi.org/10.1109/TVCG.2018.2864903 — tipologi tujuan dashboard (strategis vs operasional). Dasar memisahkan Ringkasan (pimpinan) dari Peta/Data (analis/operator).
- Bach, B., dkk. (2023). Dashboard Design Patterns. *IEEE TVCG*, 29(1). https://doi.org/10.1109/TVCG.2022.3209448 — pola tata letak, jumlah halaman, dan abstraksi metrik. Dasar U1.

### Dicek tetapi tidak dipakai (di bawah SINTA 3 atau peringkat tidak ditemukan)

JATISI (S5 saat ini), Jurnal Pendidikan Teknologi dan Kejuruan Undiksha (S4, studi E-Musrenbang Badung), Teknika Sains (S5, prioritas jalan Ogan Ilir dengan TOPSIS), Resolusi (S4–S5), Jurnal Geodesi Undip (peringkat tidak ditemukan). Untuk prioritas penanganan jalan dengan AHP/SIG belum ada rujukan SINTA ≤ 3 yang terverifikasi. Kandidat yang bisa dicari manual: *Jurnal Aplikasi Teknik Sipil* ITS (S3) dan *Jurnal Teknik Sipil* ITB (S2).
