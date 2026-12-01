-- ruas_props (033) mencari survei dengan `nomor = n OR ruas_k IN (k, kr)`: OR membuat Postgres tak bisa memakai indeks
-- ruas_jalan_nomor_idx maupun ruas_jalan_key_idx, jadi tiap ruas memindai seluruh tabel survei. Kartu Kondisi Jalan,
-- tabel Data, dan tile peta memanggilnya per ruas, sehingga data jalan tampil paling akhir. Kini dua cabang terpisah
-- (masing-masing memakai indeksnya) digabung UNION ALL; urutan & hasil sama dengan 033.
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
      'baik_km', c.baik::float, 'sedang_km', c.sedang::float, 'rusak_ringan_km', c.rusak_ringan::float,
      'rusak_berat_km', c.rusak_berat::float, 'tahun_survei', c.tahun,
      'kondisi', public.ruas_kelas(c.baik::float, c.sedang::float, c.rusak_ringan::float, c.rusak_berat::float))
    INTO o
    FROM (
      SELECT r.* FROM public.ruas_jalan r WHERE n IS NOT NULL AND r.nomor = n AND (p_tahun IS NULL OR r.tahun <= p_tahun)
      UNION ALL
      SELECT r.* FROM public.ruas_jalan r WHERE k <> '' AND r.ruas_k IN (k, kr) AND (p_tahun IS NULL OR r.tahun <= p_tahun)
    ) c
    -- Survei terbaru menang; dalam satu tahun nomor sama didahulukan, lalu nama persis, lalu nama terbalik.
    ORDER BY c.tahun DESC, c.nomor IS NOT DISTINCT FROM n DESC, c.ruas_k = k DESC, c.id
    LIMIT 1;
  END IF;
  r := (p - '{kondisi,kondisi_survei,baik_km,sedang_km,rusak_ringan_km,rusak_berat_km,tahun_survei}'::text[]) || coalesce(o, '{"kondisi": "Belum Disurvei"}'::jsonb);
  IF coalesce(p->>'kondisi_manual', '') <> '' THEN
    r := r || jsonb_build_object('kondisi_survei', r->>'kondisi', 'kondisi', p->>'kondisi_manual');
  END IF;
  RETURN r;
END
$$;
