# Kamus Indikator Ringkasan

Definisi tiap kartu bawaan di halaman Ringkasan, untuk tim pengelola dan pembaca laporan. Kamus ini tidak ditampilkan di aplikasi. Sumber data tiap layer tercatat di kolom `sumber` (menu Data, Edit layer).

| Kartu (`key`) | Apa yang diukur | Cara hitung | Layer sumber | Endpoint |
|---|---|---|---|---|
| Jumlah Penduduk Miskin (`hero`) | Jiwa penduduk miskin per tahun data | Jumlah atribut `jumlah` per tahun. Perubahan dihitung dari tahun pembanding; tahun yang menyimpang jauh diberi tanda * dan tidak dipakai sebagai pembanding | `penduduk-miskin` | `/stats/timeseries`, `/stats/layers/penduduk-miskin` |
| Jalan Kabupaten Rusak Berat (`road`) | Km ruas rusak berat menurut survei terbaru | Jumlah km rusak berat pada tahun survei terakhir. Kemantapan = (km baik + km sedang) / km disurvei x 100%. Kelas ruas di peta mengikuti `ruas_kelas()`: Rusak Berat bila >= 20% panjangnya rusak berat | `jalan-kabupaten` + tabel `ruas_jalan` | `/tables/ruas-jalan`, `/stats/ruas-jalan` |
| Titik Penerangan Jalan Umum (`pju`) | Jumlah titik lampu | Hitung titik per `jenis_lampu`. Perubahan hanya muncul bila layer punya versi tahunan | `pju` | `/stats/layers/pju` |
| Utilitas Umum (`util`) | Jumlah fasilitas umum | Hitung titik per `jenis` | `utilitas-umum` | `/stats/layers/utilitas-umum` |
| Tutupan Lahan (`tutupan`) | Luas per kelas tutupan | Jumlah `area_m2` (geography, elipsoid WGS84) / 10.000 per `kelas`. Lima kelas terluas ditampilkan, sisanya digabung ke Lainnya | `tutupan-lahan` | `/stats/layers/tutupan-lahan` |
| Wilayah Kelas Bahaya Tinggi (`hazard`) | Luas kelas bahaya Tinggi per jenis bahaya | Jumlah luas poligon `kelas = Tinggi` per `jenis_bahaya`; persen dihitung terhadap luas batas administrasi. Angka ini menunjukkan bahaya, bukan risiko | `potensi-bencana` | `/stats/layers/potensi-bencana` |
| Keterpaparan Bahaya Tinggi (`exposure`) | Sekolah, faskes, wisata, jalan, dan permukiman di zona Tinggi | Irisan spasial per jenis bahaya. Titik dihitung `DISTINCT`; jalan dan permukiman hanya dihitung bagian yang berada di dalam zona. Zona antarjenis bisa bertumpuk, jadi angka per jenis tidak dijumlahkan. Layer dan atribut diatur di tabel `pengaturan` (key `keterpaparan`) | sesuai pengaturan | `/stats/exposure` |
| Rencana Pola Ruang (`pola`) | Luas per kelas pola ruang | Jumlah luas per `pola_ruang`; persen dihitung terhadap luas total | `penggunaan-lahan` | `/stats/layers/penggunaan-lahan` |

Kartu Peta dan Tren Tahunan tidak tercantum karena keduanya menampilkan ulang indikator di atas. KPI kustom buatan pengguna juga tidak tercantum: definisinya adalah resep di builder KPI, dan pembuatnya bisa menambah keterangan lewat kolom Catatan di dialog Edit kartu.
