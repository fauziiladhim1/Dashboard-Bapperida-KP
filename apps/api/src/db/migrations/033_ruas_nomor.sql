-- Survei ruas dicocokkan ke ruas SK lewat NOMOR ruas dulu (DD1 & SK sama-sama memakai nomor SK, mis. "100.1"),
-- baru lewat nama. Join nama saja gagal pada ejaan berbeda antardokumen (DD1 "Pulodadi" vs SK "Polodadi",
-- "Gereja Katolik" vs "Katholik"), sehingga ruas itu tampil "Belum Disurvei" padahal ada datanya.
ALTER TABLE ruas_jalan ADD COLUMN nomor text;
CREATE INDEX ruas_jalan_nomor_idx ON ruas_jalan (nomor, tahun DESC);

CREATE OR REPLACE FUNCTION ruas_props(p jsonb, p_tahun int) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
  n  text := nullif(trim(p->>'nomor_ruas'), '');
  k  text := public.ruas_key(p->>'nama_ruas');
  kr text := public.ruas_key_rev(p->>'nama_ruas');
  o  jsonb;
  r  jsonb;
BEGIN
  IF n IS NOT NULL OR k <> '' THEN
    SELECT jsonb_build_object(
      'baik_km', r.baik::float, 'sedang_km', r.sedang::float, 'rusak_ringan_km', r.rusak_ringan::float,
      'rusak_berat_km', r.rusak_berat::float, 'tahun_survei', r.tahun,
      'kondisi', public.ruas_kelas(r.baik::float, r.sedang::float, r.rusak_ringan::float, r.rusak_berat::float))
    INTO o
    FROM public.ruas_jalan r
    WHERE (r.nomor = n OR (k <> '' AND r.ruas_k IN (k, kr))) AND (p_tahun IS NULL OR r.tahun <= p_tahun)
    -- Survei terbaru menang; dalam satu tahun nomor sama didahulukan, lalu nama persis, lalu nama terbalik.
    ORDER BY r.tahun DESC, r.nomor IS NOT DISTINCT FROM n DESC, r.ruas_k = k DESC, r.id
    LIMIT 1;
  END IF;
  r := (p - '{kondisi,kondisi_survei,baik_km,sedang_km,rusak_ringan_km,rusak_berat_km,tahun_survei}'::text[]) || coalesce(o, '{"kondisi": "Belum Disurvei"}'::jsonb);
  IF coalesce(p->>'kondisi_manual', '') <> '' THEN
    r := r || jsonb_build_object('kondisi_survei', r->>'kondisi', 'kondisi', p->>'kondisi_manual');
  END IF;
  RETURN r;
END
$$;
