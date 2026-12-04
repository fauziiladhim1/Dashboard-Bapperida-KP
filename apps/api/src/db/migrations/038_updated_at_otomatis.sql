-- Tanggal "Diperbarui" fitur ikut setiap perubahan isi: atribut atau geometri yang berubah lewat jalur mana pun
-- (API, skrip impor, migrasi perbaikan data) menaikkan updated_at. Sebelumnya hanya API yang mengisinya, jadi
-- perbaikan data lewat SQL tidak tampil di kolom Diperbarui. Perubahan lain (soft delete, tahun_data) tidak ikut;
-- API tetap mengisi updated_at sendiri untuk edit form.
CREATE FUNCTION touch_feature() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER features_touch_row BEFORE UPDATE ON features_all FOR EACH ROW
  WHEN (OLD.properties IS DISTINCT FROM NEW.properties OR OLD.geom IS DISTINCT FROM NEW.geom)
  EXECUTE FUNCTION touch_feature();
