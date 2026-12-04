-- Kolom km per kondisi (Baik/Sedang/Rusak Ringan/Rusak Berat) dihapus dari layer Ruas Jalan Kabupaten. Kondisi tiap ruas
-- dihitung sekali dari km survei terbaru (kondisi manual tetap menang) lalu disimpan sebagai atribut biasa `kondisi`
-- yang diedit langsung di Data. Tahun survei tetap disimpan.

-- 1. Bekukan kondisi efektif hari ini, lalu buang km, kondisi manual, dan kondisi survei.
UPDATE features_all f SET properties =
  (f.properties - '{baik_km,sedang_km,rusak_ringan_km,rusak_berat_km,kondisi_manual,kondisi_survei}'::text[])
  || jsonb_build_object('kondisi', coalesce(ruas_props(f.properties, NULL)->>'kondisi', 'Belum Disurvei'))
WHERE f.layer_id = (SELECT id FROM layers WHERE slug = 'jalan-kabupaten');

-- 2. Field km keluar dari skema layer (tabel Data, form, ekspor).
UPDATE layers SET fields = coalesce((SELECT jsonb_agg(e ORDER BY o) FROM jsonb_array_elements(fields) WITH ORDINALITY a(e, o)
  WHERE e->>'key' NOT IN ('baik_km', 'sedang_km', 'rusak_ringan_km', 'rusak_berat_km')), '[]'::jsonb)
WHERE slug = 'jalan-kabupaten';

-- 3. Kondisi tidak lagi diturunkan saat query. `ruas_kelas` tetap: dipakai skrip impor survei DD-1 (km -> kondisi).
DROP FUNCTION ruas_props(jsonb, int);
