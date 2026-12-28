/// <reference lib="webworker" />
/**
 * Web Worker statistik spasial: LISA skor (999 permutasi × 88 kalurahan) dan Moran's I global jiwa miskin (999 permutasi)
 * dihitung di luar thread utama, jadi peta, daftar, dan pemilih skenario tetap responsif.
 */
import { spasial, type Prio } from './Perhitungan';

self.onmessage = (e: MessageEvent<{ id: number; rows: Prio[] }>) => {
  const { li, mo } = spasial(e.data.rows);
  self.postMessage({ id: e.data.id, out: [...li], mo });
};
