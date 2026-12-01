-- SHP TutupanLahan memuat 10 poligon kembar persis (geometri & atribut sama), sehingga luas tutupan lahan
-- terhitung ganda. Kembaran dipindah ke tempat sampah (soft-delete); id terkecil tiap kelompok dipertahankan.
-- Impor berikutnya sudah membuang kembaran sebelum menyimpan (importTutupan).
UPDATE features_all f SET deleted_at = now()
FROM (
  SELECT id, row_number() OVER (PARTITION BY layer_id, properties, geom::text ORDER BY id) AS n
  FROM features_all
  WHERE deleted_at IS NULL AND layer_id = (SELECT id FROM layers WHERE slug = 'tutupan-lahan')
) d
WHERE f.id = d.id AND d.n > 1;
