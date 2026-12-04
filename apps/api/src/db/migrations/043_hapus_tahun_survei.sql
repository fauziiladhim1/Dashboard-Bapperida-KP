-- Tahun survei ruas SK dilebur ke kolom tahun_data (Tahun Data, sama dengan layer lain): atribut & field `tahun_survei` dihapus.
UPDATE features_all SET tahun_data = (properties->>'tahun_survei')::int
WHERE layer_id = (SELECT id FROM layers WHERE slug = 'jalan-kabupaten') AND properties->>'tahun_survei' ~ '^[0-9]{4}$';
UPDATE features_all SET properties = properties - 'tahun_survei'
WHERE layer_id = (SELECT id FROM layers WHERE slug = 'jalan-kabupaten') AND properties ? 'tahun_survei';
UPDATE layers SET fields = coalesce((SELECT jsonb_agg(e ORDER BY o) FROM jsonb_array_elements(fields) WITH ORDINALITY a(e, o)
  WHERE e->>'key' <> 'tahun_survei'), '[]'::jsonb)
WHERE slug = 'jalan-kabupaten';
