import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { endpoints } from '@/lib/Api';
import { useSettings } from '@/lib/Pengaturan';
import { useYear } from '@/lib/RentangTahun';
import { rekapKec } from './KomponenBersama';
import { indikator, klassen, masalah, PRESETS, skor, spasial, type Lisa, type Moran, type Preset, type Prio } from './Perhitungan';

/**
 * Semua hasil analisis Pengembangan Wilayah, dihitung di peramban dari /stats/prioritas dan pengaturan `prioritas` di DB.
 * Dipakai halaman utama dan halaman Data dan metode; kueri yang sama di-cache react-query, jadi tidak diunduh dua kali.
 */
export function usePrioritas(sc: Preset) {
  const { years, tahun, set } = useYear();
  const st = useSettings().data;
  const gabungan = st?.keterpaparan.zona.gabungan ?? '';
  const geo = useQuery({ queryKey: ['prioritas'], queryFn: endpoints.prioritas, staleTime: 3600_000 });
  const base = useMemo(() => (st && geo.data ? indikator(geo.data.features.map((f) => f.properties), tahun, gabungan, st.prioritas) : []), [geo.data, tahun, gabungan, st]);
  const w = PRESETS[sc];
  const rows = useMemo(() => skor(base, w), [base, w]);
  const kl = useMemo(() => klassen(base), [base]);
  const sp = useSpasial(rows);
  const mas = useMemo(() => masalah(base), [base]);
  const kecs = useMemo(() => (sp ? rekapKec(rows, kl.q, sp.li) : []), [rows, kl, sp]);
  // Hasil worker belum ada = masih memuat; sesudahnya hasil lama dipakai sampai yang baru tiba.
  return { st, gabungan, geo, base, w, rows, kl, li: sp?.li as LisaMap, mo: sp?.mo ?? null, mas, kecs, years, tahun, set, pending: geo.isPending || !st || (rows.length > 0 && !sp) };
}

type LisaMap = globalThis.Map<string, { c: Lisa; p: number }>;
type Spasial = { li: LisaMap; mo: Moran };
/**
 * LISA + Moran's I di Web Worker (PekerjaLisa.ts). Tiap permintaan bernomor: jawaban untuk skor lama (skenario sudah
 * diganti lagi) dibuang. Tanpa Worker (uji jsdom) dihitung langsung.
 */
function useSpasial(rows: Prio[]): Spasial | undefined {
  const sync = typeof Worker === 'undefined';
  const direct = useMemo(() => (sync ? spasial(rows) : undefined), [sync, rows]);
  const [res, setRes] = useState<Spasial>();
  const worker = useRef<Worker>(undefined);
  const seq = useRef(0);
  useEffect(() => {
    if (sync || !rows.length) return;
    worker.current ??= new Worker(new URL('./PekerjaLisa.ts', import.meta.url), { type: 'module' });
    const id = ++seq.current;
    worker.current.onmessage = (e: MessageEvent<{ id: number; out: [string, { c: Lisa; p: number }][]; mo: Moran }>) => {
      if (e.data.id === seq.current) setRes({ li: new globalThis.Map(e.data.out), mo: e.data.mo });
    };
    worker.current.postMessage({ id, rows });
  }, [sync, rows]);
  // Lepas worker saat halaman ditinggal (StrictMode memasang ulang efek: ref dikosongkan agar worker baru dibuat).
  useEffect(() => () => { worker.current?.terminate(); worker.current = undefined; }, []);
  return direct ?? res;
}
