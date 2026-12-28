-- Aturan data analisis Pengembangan Wilayah yang bergantung pada data, bukan metode (ubah lewat SQL bila data berubah):
-- miskinSebanding = tahun pertama data jiwa miskin yang definisinya sebanding antartahun (angka 2024 memakai definisi
-- lain: rasio 2025/2024 per kalurahan 3,5 sampai 13,6 kali), jadi perubahan hanya dihitung mulai tahun ini.
-- minJalanKm = panjang ruas kabupaten tersurvei minimum (km) agar persen jalan tidak mantap satu kalurahan dipakai.
INSERT INTO pengaturan (key, value, keterangan) VALUES
  ('prioritas', '{"miskinSebanding": 2025, "minJalanKm": 1}',
   'Aturan data analisis Pengembangan Wilayah: tahun awal data kemiskinan sebanding, panjang jalan minimum per kalurahan.');
