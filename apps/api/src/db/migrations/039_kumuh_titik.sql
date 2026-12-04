-- Kawasan kumuh SK 53/C/2025 jadi titik di koordinat RT (lampiran SK hanya memuat titik + luas). Sebelumnya titik
-- dibuat lingkaran seluas luas_ha; pusat geodesik lingkaran itu = koordinat RT semula. Luas tetap di atribut luas_ha.
UPDATE features_all SET geom = ST_Multi(ST_Centroid(geom::geography)::geometry)
WHERE layer_id = (SELECT id FROM layers WHERE slug = 'kawasan-kumuh') AND GeometryType(geom) LIKE '%POLYGON';
UPDATE layers SET geom_type = 'Point' WHERE slug = 'kawasan-kumuh';
