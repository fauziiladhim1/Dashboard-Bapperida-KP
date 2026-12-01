-- Kondisi ruas SK bisa dipilih tangan saat edit (atribut `kondisi_manual`, mis. ruas baru diperbaiki sebelum survei
-- berikutnya). Bila terisi, menimpa kelas dari survei; kelas survei tetap tersedia sebagai `kondisi_survei`.
-- Kosong/null = ikut survei seperti sebelumnya. Isi fungsi lain sama dengan migrasi 012.
CREATE OR REPLACE FUNCTION ruas_props(p jsonb, p_tahun int) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
  k  text := public.ruas_key(p->>'nama_ruas');
  kr text := public.ruas_key_rev(p->>'nama_ruas');
  o  jsonb;
  r  jsonb;
BEGIN
  IF k <> '' THEN
    SELECT jsonb_build_object(
      'baik_km', r.baik::float, 'sedang_km', r.sedang::float, 'rusak_ringan_km', r.rusak_ringan::float,
      'rusak_berat_km', r.rusak_berat::float, 'tahun_survei', r.tahun,
      'kondisi', public.ruas_kelas(r.baik::float, r.sedang::float, r.rusak_ringan::float, r.rusak_berat::float))
    INTO o
    FROM public.ruas_jalan r
    WHERE r.ruas_k IN (k, kr) AND (p_tahun IS NULL OR r.tahun <= p_tahun)
    ORDER BY r.ruas_k = k DESC, r.tahun DESC, r.id
    LIMIT 1;
  END IF;
  r := (p - '{kondisi,kondisi_survei,baik_km,sedang_km,rusak_ringan_km,rusak_berat_km,tahun_survei}'::text[]) || coalesce(o, '{"kondisi": "Belum Disurvei"}'::jsonb);
  IF coalesce(p->>'kondisi_manual', '') <> '' THEN
    r := r || jsonb_build_object('kondisi_survei', r->>'kondisi', 'kondisi', p->>'kondisi_manual');
  END IF;
  RETURN r;
END
$$;
