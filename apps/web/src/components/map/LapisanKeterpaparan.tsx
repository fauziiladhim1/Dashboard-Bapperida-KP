import type { MapLayerMouseEvent } from 'maplibre-gl';
import { useEffect, useId } from 'react';
import { useMap } from '@/components/ui/PetaDasar';
import type { ExposureKind, ExposureObjects } from '@/lib/Tipe';

/** Label & satuan tiap jenis objek keterpaparan (sama dengan kolom kartu Ringkasan). */
export const KIND_LABEL = { sekolah: 'ins.schools', faskes: 'ins.health', wisata: 'ins.tourism', jalan: 'ins.roads', permukiman: 'ins.settlement' } as const;
export const KIND_UNIT: Partial<Record<ExposureKind, string>> = { jalan: 'km', permukiman: 'ha' };
export const isKind = (k: string | null): k is ExposureKind => !!k && k in KIND_LABEL;

export const ZONE_COLOR = '#DC2626';
export const OBJ_COLOR = '#7F1D1D';

/** Kotak batas semua koordinat geometri: [barat, selatan, timur, utara]. Koleksi geometri tidak dipakai zona (API mengekstrak poligon). */
export const bboxOf = (g: GeoJSON.Geometry): [number, number, number, number] | null => {
  if (g.type === 'GeometryCollection') return null;
  const b = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number];
  const walk = (c: unknown): void => {
    if (typeof (c as number[])[0] === 'number') {
      const [x, y] = c as [number, number];
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    } else (c as unknown[]).forEach(walk);
  };
  walk(g.coordinates);
  return Number.isFinite(b[0]) ? b : null;
};

/**
 * Layer hasil overlay keterpaparan: zona bahaya Tinggi yang dipakai analisis (isian merah, garis tepi)
 * dan objek terpapar di atasnya (titik/garis/area merah tua; garis & area = bagian di dalam zona). Klik objek =
 * `onPick(indeks baris, lokasi klik)`. Peta diarahkan ke zona saat data berganti.
 */
export function ExposureOverlay({ data, kind, onPick }: { data: ExposureObjects; kind: ExposureKind; onPick: (i: number, p: { lng: number; lat: number }) => void }) {
  const { map, isLoaded } = useMap();
  const id = `exposure-${useId()}`;
  useEffect(() => {
    if (!map || !isLoaded) return;
    const zone = `${id}-zona`;
    const obj = `${id}-objek`;
    const objLayers = kind === 'jalan' ? [`${obj}-line`] : kind === 'permukiman' ? [`${obj}-fill`, `${obj}-line`] : [`${obj}-circle`];
    map.addSource(zone, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: data.zona ?? { type: 'MultiPolygon', coordinates: [] } } });
    // Layer hasil overlay: zona berwarna pekat sendiri (tanpa raster di bawahnya), jadi batas zona terbaca tanpa tumpukan transparan.
    map.addLayer({ id: `${zone}-fill`, type: 'fill', source: zone, paint: { 'fill-color': ZONE_COLOR, 'fill-opacity': 0.3 } });
    map.addLayer({ id: `${zone}-line`, type: 'line', source: zone, paint: { 'line-color': ZONE_COLOR, 'line-width': 1.2, 'line-opacity': 0.9 } });
    map.addSource(obj, { type: 'geojson', data: { type: 'FeatureCollection',
      features: data.rows.flatMap((r, i) => (r.geometry ? [{ type: 'Feature' as const, properties: { i }, geometry: r.geometry }] : [])) } });
    if (kind === 'permukiman') map.addLayer({ id: `${obj}-fill`, type: 'fill', source: obj, paint: { 'fill-color': OBJ_COLOR, 'fill-opacity': 0.55 } });
    if (kind === 'jalan' || kind === 'permukiman') {
      map.addLayer({ id: `${obj}-line`, type: 'line', source: obj, paint: { 'line-color': OBJ_COLOR, 'line-width': kind === 'jalan' ? 4 : 1 } });
    } else {
      map.addLayer({ id: `${obj}-circle`, type: 'circle', source: obj,
        paint: { 'circle-radius': 6, 'circle-color': OBJ_COLOR, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    }
    const click = (e: MapLayerMouseEvent) => {
      const i = e.features?.[0]?.properties.i as number | undefined;
      if (i !== undefined) onPick(i, { lng: e.lngLat.lng, lat: e.lngLat.lat });
    };
    const enter = () => { map.getCanvas().style.cursor = 'pointer'; };
    const leave = () => { map.getCanvas().style.cursor = ''; };
    for (const l of objLayers) { map.on('click', l, click); map.on('mouseenter', l, enter); map.on('mouseleave', l, leave); }
    const b = data.zona && bboxOf(data.zona);
    if (b) map.fitBounds(b, { padding: 60, duration: 600 });
    return () => {
      for (const l of objLayers) { map.off('click', l, click); map.off('mouseenter', l, enter); map.off('mouseleave', l, leave); }
      // Layer/source bisa sudah hilang (gaya peta dimuat ulang): galat dibuang.
      try {
        for (const l of [...objLayers, `${zone}-line`, `${zone}-fill`]) map.removeLayer(l);
        map.removeSource(obj); map.removeSource(zone);
      } catch { /* gaya peta sedang dimuat ulang */ }
    };
  }, [map, isLoaded, id, data, kind, onPick]);
  return null;
}
