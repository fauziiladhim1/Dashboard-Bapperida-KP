import { useEffect, useState } from 'react';

/**
 * `true` sejak elemen berada dalam `margin` dari viewport (bawaan 300px), atau sejak browser senggang setelah `enabled` (sekali saja, lalu
 * observer dilepas). Observer selalu aktif: kartu yang sudah terlihat tidak menunggu kartu lain selesai memuat.
 * `enabled` false = pemasangan otomatis saat senggang ditunda (mis. kartu di atasnya masih memuat, main thread sibuk).
 * Tanpa IntersectionObserver (browser lama) langsung `true`: konten tetap tampil, hanya tidak ditunda.
 */
export function useNearViewport(enabled = true, margin = '300px') {
  const [el, setEl] = useState<Element | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: margin });
    io.observe(el);
    if (!enabled) return () => io.disconnect();
    // Inisialisasi WebGL MapLibre ±50-100 ms: dipasang saat browser senggang, jadi peta sudah siap sebelum digulir.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const idleId = idle(() => { setNear(true); io.disconnect(); });
    return () => { io.disconnect(); cancelIdle(idleId); };
  }, [el, near, enabled, margin]);
  return [setEl, near] as const;
}
