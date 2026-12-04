-- Rekap survei ruas (tabel non-spasial `ruas_jalan`) dilebur ke layer Ruas Jalan Kabupaten: km per kondisi dan tahun
-- survei terbaru jadi atribut tiap ruas (dicocokkan lewat nomor lalu nama ruas, sama dengan ruas_props lama), lalu tabel
-- dihapus. Kondisi ruas tetap dihitung saat query oleh ruas_props, kini dari atribut ruas itu sendiri.

-- 1. Salin survei terbaru (memakai ruas_props lama yang masih membaca tabel).
UPDATE features_all f SET properties = f.properties || jsonb_build_object(
    'tahun_survei', x.s->'tahun_survei', 'baik_km', x.s->'baik_km', 'sedang_km', x.s->'sedang_km',
    'rusak_ringan_km', x.s->'rusak_ringan_km', 'rusak_berat_km', x.s->'rusak_berat_km')
FROM (SELECT id, ruas_props(properties, NULL) AS s FROM features_all
      WHERE layer_id = (SELECT id FROM layers WHERE slug = 'jalan-kabupaten')) x
WHERE f.id = x.id AND x.s ? 'tahun_survei';

-- 2. Atribut survei masuk skema layer (tampil & bisa diedit di Data), sebelum field Kondisi.
UPDATE layers SET fields =
  coalesce((SELECT jsonb_agg(e ORDER BY o) FROM jsonb_array_elements(fields) WITH ORDINALITY a(e, o) WHERE e->>'key' <> 'kondisi'), '[]'::jsonb)
  || '[{"key": "tahun_survei", "label": "Tahun Survei", "type": "integer"},
       {"key": "baik_km", "label": "Baik (km)", "type": "number"},
       {"key": "sedang_km", "label": "Sedang (km)", "type": "number"},
       {"key": "rusak_ringan_km", "label": "Rusak Ringan (km)", "type": "number"},
       {"key": "rusak_berat_km", "label": "Rusak Berat (km)", "type": "number"}]'::jsonb
  || coalesce((SELECT jsonb_agg(e) FROM jsonb_array_elements(fields) e WHERE e->>'key' = 'kondisi'), '[]'::jsonb)
WHERE slug = 'jalan-kabupaten';

-- 3. Kondisi dari atribut ruas sendiri. Survei setelah `p_tahun` (tahun global) belum berlaku: ruas tampil
--    "Belum Disurvei" tanpa angka km, sama dengan perilaku lama. Kondisi manual tetap mengalahkan hasil survei.
CREATE OR REPLACE FUNCTION ruas_props(p jsonb, p_tahun int) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  WITH s AS (
    SELECT CASE WHEN nullif(p->>'tahun_survei', '') IS NOT NULL AND (p_tahun IS NULL OR (p->>'tahun_survei')::int <= p_tahun)
      THEN (p - '{kondisi,kondisi_survei}'::text[]) || jsonb_build_object('kondisi', public.ruas_kelas(
        coalesce((p->>'baik_km')::float, 0), coalesce((p->>'sedang_km')::float, 0),
        coalesce((p->>'rusak_ringan_km')::float, 0), coalesce((p->>'rusak_berat_km')::float, 0)))
      ELSE (p - '{kondisi,kondisi_survei,baik_km,sedang_km,rusak_ringan_km,rusak_berat_km,tahun_survei}'::text[])
        || '{"kondisi": "Belum Disurvei"}'::jsonb
    END AS r
  )
  SELECT CASE WHEN coalesce(p->>'kondisi_manual', '') <> ''
    THEN r || jsonb_build_object('kondisi_survei', r->>'kondisi', 'kondisi', p->>'kondisi_manual') ELSE r END FROM s
$$;

DROP TABLE ruas_jalan;
