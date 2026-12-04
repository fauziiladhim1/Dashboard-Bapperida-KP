-- Audit data 2026-12-04: kesalahan sumber yang lolos impor. Importer (db/import.ts, db/parse.ts) ikut dibetulkan.

-- 1. Ruas SK jalan kabupaten. Dua sumber independen (panjang SK dan km survei DD-1) sepakat per nama ruas, geometrinya
--    yang tertukar: Lingkar Kedungdowo I (0,709 km) bergeometri 0,126 km, III (0,12 km) bergeometri 0,707 km; Lingkar Rumah
--    Dinas Bupati I–IV bernomor terbalik. Lalu panjang SK ganda: ruas pecahan I/II mewarisi panjang ruas induk (Wakapan
--    I & II masing-masing 0,2 km, survei 0,115 + 0,08), Jl. Husada 1,25 km padahal survei & geometri 0,45 km.
--    Idempoten: dipanggil lagi oleh importer setelah impor SK / DD-1.
CREATE OR REPLACE FUNCTION koreksi_ruas_sk() RETURNS void LANGUAGE sql AS $$
  WITH r AS (
    SELECT f.id, f.properties->>'nomor_ruas' AS no, f.geom, f.length_m / 1000 AS g, (f.properties->>'panjang_km')::float AS p
    FROM features_all f JOIN layers l ON l.id = f.layer_id AND l.slug = 'jalan-kabupaten'
  ), tukar AS (
    -- Ditukar hanya bila geometri pasangan jauh lebih cocok dengan panjang ruas ini (sesudah ditukar: tidak lagi).
    SELECT a.id, b.geom FROM r a JOIN r b ON (a.no, b.no) IN (VALUES ('54.1', '54.3'), ('54.3', '54.1'),
      ('109.1', '109.4'), ('109.4', '109.1'), ('109.2', '109.3'), ('109.3', '109.2'))
    WHERE abs(b.g - a.p) < abs(a.g - a.p) / 2
  )
  UPDATE features_all f SET geom = tukar.geom FROM tukar WHERE f.id = tukar.id;

  -- Panjang SK menyimpang > 20% dari geometri, sedangkan jumlah km survei cocok (<= 5%) dengan geometri: pakai km survei.
  UPDATE features_all f SET properties = f.properties || jsonb_build_object('panjang_km', round(s.km::numeric, 3))
  FROM (
    SELECT x.id, (x.properties->>'baik_km')::float + (x.properties->>'sedang_km')::float
      + (x.properties->>'rusak_ringan_km')::float + (x.properties->>'rusak_berat_km')::float AS km
    FROM features_all x JOIN layers l ON l.id = x.layer_id AND l.slug = 'jalan-kabupaten'
  ) s
  WHERE f.id = s.id AND s.km > 0
    AND abs((f.properties->>'panjang_km')::float - f.length_m / 1000) > 0.2 * f.length_m / 1000
    AND abs(s.km - f.length_m / 1000) <= 0.05 * f.length_m / 1000 + 0.005;
$$;
SELECT koreksi_ruas_sk();

-- 2. Jalan nasional/provinsi: `LENGTH` SHP = panjang seluruh ruas, berulang di tiap potongan (provinsi 272 km dijumlah,
--    geometri 146 km). Potongan < 10 m = sisa digitasi. Nama = fungsi ("Jalan Lokal") diganti nama dari nomor ruas.
DELETE FROM features_all f USING layers l
WHERE l.id = f.layer_id AND l.slug IN ('jalan-nasional', 'jalan-provinsi') AND f.length_m < 10;
UPDATE features_all f SET properties = f.properties
  || jsonb_build_object('panjang_km', round((f.length_m / 1000)::numeric, 3))
  || CASE WHEN f.properties->>'nama_ruas' IN ('Jalan Kolektor', 'Jalan Lokal', 'Jalan Lain', l.name)
       THEN jsonb_build_object('nama_ruas', l.name || coalesce(' Ruas ' || (f.properties->>'nomor_ruas'), ''))
       ELSE '{}'::jsonb END
FROM layers l WHERE l.id = f.layer_id AND l.slug IN ('jalan-nasional', 'jalan-provinsi');

-- 3. PJU: daya KWH 3501–3517 berurutan di satu ruas (Jl Kemiri 3) = seri isi-otomatis Excel dari 3500 VA.
UPDATE features_all f SET properties = jsonb_set(f.properties, '{daya_kwh_va}', '3500')
FROM layers l WHERE l.id = f.layer_id AND l.slug = 'pju' AND (f.properties->>'daya_kwh_va')::float BETWEEN 3501 AND 3599;

-- 4. Titik kembar (atribut identik, jarak < 1 m) di layer titik, mis. rumah ibadah Janten dari RBI dua kali. Sisakan id terkecil.
DELETE FROM features_all f USING features_all g, layers l
WHERE l.id = f.layer_id AND l.geom_type = 'Point' AND g.layer_id = f.layer_id AND g.id < f.id
  AND g.deleted_at IS NULL AND f.deleted_at IS NULL AND g.properties = f.properties
  AND ST_DWithin(g.geom::geography, f.geom::geography, 1);
