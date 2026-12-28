-- Zona InaRISK lama memuat piksel NoData (dikirim 0 oleh exportImage) sebagai kelas Rendah: Tsunami & Gelombang Ekstrem
-- tercatat di seluruh daratan. Importer sudah dibetulkan; hapus tanggal_ambil agar autoUpdate di server mengunduh ulang
-- (hanya fitur bersumber InaRISK, data unggahan manual tidak tersentuh).
UPDATE features_all f SET properties = f.properties - 'tanggal_ambil'
FROM layers l
WHERE l.id = f.layer_id AND l.slug = 'potensi-bencana' AND f.properties->>'sumber' = 'InaRISK BNPB';
