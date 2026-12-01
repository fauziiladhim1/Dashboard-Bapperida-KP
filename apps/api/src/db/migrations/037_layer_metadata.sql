-- Metadata layer untuk panel layer dan ekspor peta: skala peta sumber (mis. 1:25.000), CRS file asli sebelum
-- diproyeksikan ke EPSG:4326, dan tanggal data (teks bebas: tanggal persis tidak selalu diketahui, mis. "Mei 2025").
-- Nilai awal diisi seed (hanya bila kosong), selanjutnya diedit dari menu Data.
ALTER TABLE layers ADD COLUMN skala text, ADD COLUMN crs_asli text, ADD COLUMN tanggal_data text;
