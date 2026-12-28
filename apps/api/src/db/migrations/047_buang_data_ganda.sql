-- Data mencurigakan dipindah ke tempat sampah (soft delete, bisa dipulihkan dari tab Terhapus di menu Data).
--
-- 1. PJU KAB 543 sampai 546 ("Bantek BPTD '24") adalah catatan kedua dari 4 lampu bantek KAB 219 sampai 222: lokasi
--    (gedung kesenian Jl. Ki Josuto), panel 2 E/S1-372, 90 W LED, dan 5.500 VA sama, dan keterangan KAB 219 sampai 222
--    sudah memuat "+ 4 ttik bantek". Yang disimpan KAB 219 sampai 222 karena kolom pengadaannya terisi.
-- 2. Jiwa miskin 2024 (total 9.821, sedangkan 2025 = 71.432) memakai definisi atau cakupan lain: rasio 2025/2024 per
--    kalurahan 3,5 sampai 13,6 kali, bukan faktor satuan yang tetap. Angka ini membuat tren dan peringkat tahun 2024
--    tidak bisa dibandingkan dengan tahun lain.
UPDATE features_all f SET deleted_at = now()
FROM layers l
WHERE l.id = f.layer_id AND f.deleted_at IS NULL AND (
  (l.slug = 'pju' AND f.properties->>'nama' IN ('APJ WTS KAB 543', 'APJ WTS KAB 544', 'APJ WTS KAB 545', 'APJ WTS KAB 546')
    AND f.properties->>'keterangan' LIKE 'Bantek BPTD%')
  OR (l.slug = 'penduduk-miskin' AND f.properties->>'tahun' = '2024')
);
