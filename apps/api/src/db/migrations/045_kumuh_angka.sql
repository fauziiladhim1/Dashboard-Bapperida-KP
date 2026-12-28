-- Kawasan kumuh diimpor dari CSV tanpa koersi tipe: luas_ha, penduduk, nilai_kekumuhan, nilai_pertimbangan tersimpan
-- sebagai teks ("0.58"), jadi urut/filter angka di menu Data salah ("10" < "9"). Importer sudah dibetulkan.
UPDATE features_all f SET properties = f.properties || (
  SELECT jsonb_object_agg(k, to_jsonb((f.properties->>k)::numeric))
  FROM unnest(ARRAY['luas_ha', 'penduduk', 'nilai_kekumuhan', 'nilai_pertimbangan']) k
  WHERE jsonb_typeof(f.properties->k) = 'string' AND f.properties->>k ~ '^-?[0-9]+(\.[0-9]+)?$')
FROM layers l
WHERE l.id = f.layer_id AND l.slug = 'kawasan-kumuh'
  AND EXISTS (SELECT 1 FROM unnest(ARRAY['luas_ha', 'penduduk', 'nilai_kekumuhan', 'nilai_pertimbangan']) k
              WHERE jsonb_typeof(f.properties->k) = 'string' AND f.properties->>k ~ '^-?[0-9]+(\.[0-9]+)?$');
