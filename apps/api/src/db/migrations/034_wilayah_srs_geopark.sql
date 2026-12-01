-- Kalurahan & kecamatan untuk kawasan SRS dan geosite Geoheritage yang sudah diimpor (impor baru mengisinya lewat
-- wilayahPoligon di import.ts). Aturan sama: kalurahan yang menutup >= 10% luas fitur (maks. 3 nama, lebih dari itu
-- "N kalurahan"), kecamatan dengan ambang sama, cadangan 1% untuk poligon sangat luas. Fitur yang sudah berwilayah tidak diubah.
UPDATE features f SET properties = f.properties || jsonb_strip_nulls(jsonb_build_object(
  'kalurahan', CASE WHEN w.n_besar BETWEEN 1 AND 3 THEN w.kal ELSE w.n_semua || ' kalurahan' END, 'kecamatan', w.kec))
FROM (
  SELECT f2.id,
    string_agg(o.kal, ', ' ORDER BY o.luas DESC) FILTER (WHERE o.luas >= 0.1 * o.luas_f) AS kal,
    count(*) FILTER (WHERE o.luas >= 0.1 * o.luas_f) AS n_besar, count(*) AS n_semua,
    coalesce((SELECT string_agg(DISTINCT x.kec, ', ') FROM unnest(array_agg(o.kec) FILTER (WHERE o.luas >= 0.1 * o.luas_f)) x(kec)),
             (SELECT string_agg(DISTINCT x.kec, ', ') FROM unnest(array_agg(o.kec) FILTER (WHERE o.luas >= 0.01 * o.luas_f)) x(kec))) AS kec
  FROM features f2
  JOIN layers l ON l.id = f2.layer_id AND l.slug IN ('kawasan-strategis', 'geopark')
  CROSS JOIN LATERAL (
    SELECT a.properties->>'kalurahan' AS kal,
           coalesce(a.properties->>'kecamatan', a.properties->>'WADMKC', a.properties->>'KECAMATAN') AS kec,
           ST_Area(ST_Intersection(a.geom, f2.geom)::geography) AS luas, ST_Area(f2.geom::geography) AS luas_f
    FROM features a JOIN layers b ON b.id = a.layer_id AND b.slug = 'batas-administrasi'
    WHERE ST_Intersects(a.geom, f2.geom)) o
  WHERE NOT (f2.properties ? 'kalurahan' AND f2.properties ? 'kecamatan')
  GROUP BY f2.id) w
WHERE f.id = w.id;
