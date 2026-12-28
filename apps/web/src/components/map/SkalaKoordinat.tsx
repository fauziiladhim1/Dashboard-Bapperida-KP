import type { MapMouseEvent } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { loadMapLibre, useMap } from '@/components/ui/PetaDasar';
import { getLocale } from '@/lib/Format';
import { cn } from '@/lib/Utilitas';

/** Lintang/bujur 5 desimal (±1 m) dengan pemisah desimal sesuai bahasa. */
const deg = (n: number) => n.toLocaleString(getLocale(), { minimumFractionDigits: 5, maximumFractionDigits: 5 });

/**
 * Kelengkapan kartografi dasar: skala garis (MapLibre `ScaleControl`, metrik) dan koordinat kursor (WGS84, EPSG:4326)
 * di tengah bawah (pojok kiri tertutup panel layer, kanan berisi kontrol & atribusi). Koordinat hanya muncul saat kursor
 * di atas peta (layar sentuh tidak punya kursor). Tanpa latar: teks diberi halo warna permukaan agar tetap terbaca di peta dasar terang/gelap.
 */
/** `className` menggeser posisi bawaan (mis. ke pojok kanan bila tengah bawah tertutup legenda). */
export function ScaleCoords({ className }: { className?: string }) {
  const { map, isLoaded } = useMap();
  const [pos, setPos] = useState<{ lng: number; lat: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!map || !isLoaded) return;
    let scale: import('maplibre-gl').ScaleControl | undefined;
    let gone = false;
    // Modul maplibre sudah dimuat oleh <Map>; loader yang sama mengembalikan promise tersimpan.
    void loadMapLibre().then(({ ScaleControl }) => {
      if (gone) return;
      scale = new ScaleControl({ maxWidth: 120, unit: 'metric' });
      // IControl dipasang manual (onAdd/onRemove) agar berada di wadah sendiri, bukan sudut bawaan MapLibre.
      box.current?.prepend(scale.onAdd(map));
    });
    const move = (e: MapMouseEvent) => setPos({ lng: e.lngLat.lng, lat: e.lngLat.lat });
    const out = () => setPos(null);
    map.on('mousemove', move);
    map.on('mouseout', out);
    return () => {
      gone = true;
      map.off('mousemove', move);
      map.off('mouseout', out);
      scale?.onRemove();
    };
  }, [map, isLoaded]);

  return (
    <div ref={box} data-testid="map-scale"
      className={cn('pointer-events-none absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 [text-shadow:0_0_2px_var(--surface),0_0_2px_var(--surface)] [&_.maplibregl-ctrl-scale]:m-0 [&_.maplibregl-ctrl-scale]:border-heading! [&_.maplibregl-ctrl-scale]:bg-transparent! [&_.maplibregl-ctrl-scale]:text-heading!', className)}>
      {pos && (
        <span aria-hidden data-testid="map-coords" className="font-mono text-[11px] tabular-nums text-heading">
          {deg(pos.lat)}, {deg(pos.lng)}
        </span>
      )}
    </div>
  );
}
