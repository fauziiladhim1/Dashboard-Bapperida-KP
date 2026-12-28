-- Trigger 038 gagal dibuat ulang saat pg_restore: restore memakai search_path kosong, sehingga `geometry = geometry`
-- (operator PostGIS di schema public) tidak ditemukan dan restore melewatkan trigger ini ("operator is not unique").
-- Bandingkan EWKB (bytea, operatornya di pg_catalog): sama persis dengan kesamaan geometri PostGIS, termasuk SRID.
DROP TRIGGER IF EXISTS features_touch_row ON features_all;
CREATE TRIGGER features_touch_row BEFORE UPDATE ON features_all FOR EACH ROW
  WHEN (OLD.properties IS DISTINCT FROM NEW.properties OR OLD.geom::bytea IS DISTINCT FROM NEW.geom::bytea)
  EXECUTE FUNCTION touch_feature();
