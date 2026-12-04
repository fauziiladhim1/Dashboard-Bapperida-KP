-- Salinan respons InaRISK BNPB (tile raster & nilai indeks per titik) agar peta tetap jalan saat server BNPB mati.
-- Diisi & diperbarui otomatis oleh proxy API (modules/inarisk.ts): entri lebih tua dari 30 hari diambil ulang.
CREATE TABLE IF NOT EXISTS inarisk_cache (
  key text PRIMARY KEY,
  body bytea NOT NULL,
  content_type text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
