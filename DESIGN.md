# DESIGN.md: Aturan Tampilan Dashboard Bapperida

Dokumen ini menjadi acuan semua halaman di `apps/web`. Token dan kelas dasarnya ada di `apps/web/src/index.css`. Jika ada aturan di sini yang tidak cocok dengan kode, perbaiki salah satunya, jangan biarkan berbeda.

## 1. Font

- Satu keluarga font: **Rubik** (`--font-sans`; `--font-heading` menunjuk ke font yang sama).
- Bobot teks: 400 untuk isi, 500 untuk judul, label, dan angka yang ditonjolkan. Jangan pakai `font-semibold` atau `font-bold`. Satu-satunya pengecualian adalah badge skor di profil kalurahan, karena angka putih di atas warna kelas butuh bobot tebal untuk kontras WCAG.
- Angka di tabel, legenda, dan KPI memakai `tabular-nums` supaya digitnya sejajar.

## 2. Skala teks (hierarki)

| Tingkat | Ukuran / tinggi baris | Bobot | Dipakai untuk | Kelas |
|---|---|---|---|---|
| Judul halaman (h1) | 24px / 32px | 500 | Satu per halaman, di `PageHeader` | `text-2xl font-medium` |
| Judul kartu (h2) | 16px / 24px | 500 | Judul setiap `Panel` | `.card__title` |
| Subjudul di dalam kartu (h3) | 14px / 20px | 500 | Bagian di dalam kartu, label isian | `.section-title` |
| Isi | 14px / 20px | 400 | Paragraf, sel tabel, tombol | bawaan `body` (`text-sm`) |
| Penjelasan di kartu | 14px / 24px | 400, warna `heading` | Temuan di subjudul kartu Pengembangan Wilayah (`Panel lead`), arahan, arti kelas/klaster, cara membaca grafik | `text-sm leading-6 text-heading` |
| Keterangan | 12px / 16–20px | 400, warna `muted` | Subjudul kartu biasa, judul kolom tabel, label kecil, legenda | `text-xs text-muted` |

- Kalimat yang harus dipahami (temuan, arahan, arti) tidak pernah 12px abu-abu: Rubik 400 di 12px warna `muted` terbaca tipis.

- Tidak ada judul bagian yang berdiri di luar kartu. Konteks bagian ditulis sebagai subjudul kartu.
- Angka KPI besar hanya ada di kartu KPI Ringkasan (`Kpi.tsx`), tidak di halaman lain.

## 3. Spasi (kisi 4px)

- Padding kartu: `card-pad` (20px di ponsel, 24px mulai 640px).
- Jarak antarkartu: `gap-4` (16px), baik di grid Ringkasan maupun di halaman lain.
- Jarak antarbagian di dalam kartu: `gap-4`. Bagian yang dipisah garis memakai `border-t border-border pt-4`.
- Jarak judul kartu ke subjudul: `gap-1`. Jarak chip ikon ke judul: `gap-3`.
- `PageHeader` berjarak `mb-8` ke isi pertama.

## 4. Kerangka halaman

- Setiap halaman dibuka dengan `PageHeader`: judul, breadcrumb di bawahnya, dan aksi di kanan.
- Urutan aksi di kanan: filter, lalu aksi sekunder, lalu aksi primer di ujung kanan. Pemisah tipis (`h-6 w-px bg-separator`) memisahkan filter dari tombol.
- Halaman yang punya aksi (Ringkasan, Pengembangan Wilayah, Data dan metode) merender `PageHeader` sendiri. Halaman lain mendapat `PageHeader` dari `KerangkaAplikasi.tsx`.
- Isi halaman berupa kartu yang ditumpuk dengan `flex flex-col gap-4`, atau grid 12 kolom `gap-4`.
- Halaman yang isinya banyak dibagi dengan `Tabs` HeroUI, seperti menu Pengguna. Daftar tab ada di bawah `PageHeader` (`w-full sm:w-fit`), lalu satu panel berisi kartu dengan `gap-4`. Tab aktif disimpan di URL (`?tab=`). Contoh: Pengembangan Wilayah punya tab Peta, Permasalahan, dan Pola spasial. Label tab dibuat pendek agar ketiganya muat di layar 390px tanpa digulir.
- Ruang kerja peta (pola GIS: peta, daftar atribut, detail): baris pertama berisi peta (`lg:col-span-8`) dan daftar peringkat (`lg:col-span-4`, setinggi peta, bergulir di dalam kartu). Baris kedua berisi kartu detail selebar penuh yang isinya dibagi tiga kolom (`md:grid-cols-2 xl:grid-cols-3`), supaya kartu tidak memanjang. Kursor di daftar menyorot wilayah di peta, dan sebaliknya. Klik baris sama dengan klik poligon.
- Subjudul kartu analisis berisi **temuan**, bukan petunjuk pakai: kalimat pertama memuat wilayah dan angka nyata yang dihitung dari data (mis. "Hargotirto (Kecamatan Kokap) paling mendesak dengan skor 70 dari 100."), lalu artinya bagi perencana. Cara membaca grafik ditulis di bawah grafik. Petunjuk klik/centang tidak ditulis; tombol dan kursor sudah menunjukkannya.
- Sumber data, tanggal data, dan sitasi tidak ditulis di menu Pengembangan Wilayah; rujukan jurnal hanya di halaman Data dan metode.
- Bobot skor mengikuti OECD & JRC (2008) dan Greco dkk. (2019): bobot setara 25% adalah baku; empat skenario lain (satu indikator 40%, sisanya 20%) hanya uji sensitivitas peringkat. Tidak ada slider bobot bebas. Bobot aktif ditampilkan baca saja di kartu peta.
- Perhitungan permutasi (LISA dan Moran's I) berjalan di Web Worker (`PekerjaLisa.ts`), bukan di thread utama.
- Istilah statistik (p semu, Moran's I) tidak menjadi teks utama: tampilkan artinya dalam bahasa biasa, angka teknisnya di tooltip atau dalam kurung.

## 5. Kartu

- Selalu pakai `Panel` (`components/common/Panel.tsx`): chip ikon 36px, judul 16px, subjudul 12px muted, slot `action` di kanan.
- Isi yang menempel ke tepi kartu (peta, grafik) diberi `rounded-xl overflow-hidden` di dalam padding kartu, bukan kartu tanpa padding.
- Kotak sorotan di dalam kartu: `rounded-xl bg-default px-4 py-3 text-sm leading-6 text-heading`.
- Daftar di dalam kartu memakai baris bergaris (`divide-y divide-border`), bukan ubin `bg-default/50` bertumpuk.

## 6. Ikon

- Hanya `@gravity-ui/icons`.
- Ukuran: `size-4` di tombol, tabel, dan menu; `size-3.5` di chip atau tag; ikon di chip kepala kartu `size-4` dalam lingkaran 36px.
- Ikon hiasan diberi `aria-hidden`. Tombol yang hanya berisi ikon wajib punya `aria-label`.
- Satu konsep memakai satu ikon:

| Konsep | Ikon |
|---|---|
| Ringkasan | `LayoutCellsLarge` |
| Peta, lokasi, tampilkan di peta | `MapPin` |
| Pengembangan Wilayah | `BarsDescendingAlignLeft` |
| Data | `Database` |
| Profil satu kalurahan | `Person` |
| Daftar peringkat kalurahan | `ListOl` |
| Permasalahan | `CircleExclamation` |
| Kelompok orang (Pengguna, Jiwa miskin) | `Persons` |
| Jalan tidak mantap | `Route` |
| Bahaya tinggi | `TriangleExclamation` |
| Jarak ke faskes | `HeartPulse` |
| Jarak ke sekolah | `GraduationCap` |
| Tidak sesuai pola ruang | `LayersVertical` |
| Kawasan kumuh | `House` |
| Tren atau grafik | `ChartLine` |
| Klaster spasial | `CirclesConcentric` |
| Daftar atau tabel | `ListUl` |
| Dokumen (Data dan metode, Log aktivitas) | `FileText` |
| Rujukan | `Book` |
| Unduh | `ArrowDownToLine` |

## 7. Tabel

- Semua tabel memakai HeroUI `Table` dengan kelas `data-table`, seperti menu Data. Di Pengembangan Wilayah lewat `PrioTable` (`features/prioritas/KomponenBersama.tsx`) dengan `sortCol`, `col`, `noCol`, `noCell`, `useSort`, `FilterBar`.
- Susunan sama dengan menu Data: baris saring (cari melebar, lalu `KecamatanSelect` `sm:w-60`) di atas tabel, kaki tabel di bawah (jumlah baris di kiri, `Pagination` dengan pilihan 10/20/50 baris di kanan; `usePaged` + `TableFooter`). Tabel tidak digulir di dalam kartu.
- Kolom pertama **No** (nomor urut baris, abu-abu, tidak diurutkan), bukan `#` atau ID basis data. Berlaku juga untuk menu Data dan tab Terhapus; ID tetap ada di dialog fitur. Peringkat tidak ditaruh di kolom No; urutkan lewat kolom Skor. Nama wilayah dan kecamatan di kolom masing-masing, bukan ditumpuk dalam satu sel.
- Judul kolom 12px 500 muted dan tidak dipatah. Sel 14px. Baris kedua dalam sel (mis. nama kecamatan) 12px muted.
- Perataan: kolom angka rata tengah (bawaan `.data-table`). Kolom teks (nama, dimensi, arahan) rata kiri, judul dan isinya, lewat kelas `col-left` (`thL`, `tdL`, `LEFT` di `KomponenBersama.tsx`).
- Padding sel: 10px kiri-kanan, 8px atas-bawah.
- Tombol ikon di dalam tabel polos: tanpa latar dan tepi, ikon muted, berubah warna aksen saat diarahkan.

## 8. Tombol dan isian

- Semua tombol tingginya 40px (`size="sm"` dan `"lg"` disamakan). Tombol ikon berukuran 40×40.
- `primary` hanya untuk satu aksi utama per area. Selebihnya `secondary`.
- Tombol di dalam isian (mis. lihat password) polos: tanpa latar, tepi, dan bayangan (`.input-group .button--ghost`).
- Tombol aksi di tabel (Edit, Hapus, Putuskan, Pulihkan, Hapus permanen, tampilkan di peta) polos netral: tanpa latar, tepi, dan warna; abu-abu saat diam, gelap saat diarahkan (`.data-table .button--ghost`). Hapus pun tidak merah; konfirmasi dialog yang menanggung peringatan. Chip keputusan yang sudah diisi tetap berwarna status.
- Label isian 14px, keterangan di bawah isian 12px muted.

## 9. Warna

- Gunakan token, bukan hex: `text-heading`, `text-muted`, `bg-default`, `bg-surface`, `border-border`, `text-accent`, `text-danger`.
- Merah adalah sinyal, bukan tekstur: hanya untuk nilai yang perlu tindakan (mis. lencana jumlah masalah 3+). Jangan pakai merah untuk ikon, bar, atau chip berulang.
- Tanpa ikon berulang dalam kotak/lingkaran berwarna di baris daftar atau sel tabel; tanda ada/tidak di matriks = titik tinta `bg-heading`, kosong bila tidak.
- Angka ambang lebih informatif daripada jumlah yang pasti tetap (ambang 20% selalu menandai ±18 dari 88): tampilkan nilai ambangnya.
- Hex hanya untuk data, misalnya kelas choropleth, warna indikator (`COLOR`), dan warna Klassen atau LISA di `Perhitungan.ts`.

## 10. Nama file

- File di `apps/web/src` dan `apps/web/test` memakai **PascalCase berbahasa Indonesia**: `HalamanPrioritas.tsx`, `PilihKecamatan.tsx`, `Utilitas.ts`, `Prioritas.test.tsx`.
- Halaman: `Halaman<Nama>.tsx`. Dialog: `Dialog<Nama>.tsx`.
- Nama hook di dalam file tetap `useXxx`, karena aturan React. Yang memakai bahasa Indonesia hanya nama filenya, mis. `usePrioritas` ada di `DataPrioritas.ts`.
- Yang tetap mengikuti konvensi alat: `main.tsx`, `index.css`, `types/terraformer-wkt.d.ts`, dan nama folder.
