import { MapPin, Xmark } from '@gravity-ui/icons';
import { Button, Header, Label, ListBox, Select } from '@heroui/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Panel } from '@/components/common/Panel';
import { Map, MapControls, MapGeoJSON, useMap } from '@/components/ui/PetaDasar';
import { ScaleCoords } from '@/components/map/SkalaKoordinat';
import { positions } from '@/lib/Geometri';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import type { KalProps } from '@/lib/Tipe';
import { useNearViewport } from '@/lib/DekatLayar';
import { cn } from '@/lib/Utilitas';
import {
  CLASSES, classIdx, classOf, COLOR, IND_LABEL, INDS, KEYS, KLASSEN_COLOR, LABEL, LISA_COLOR, LISAS, NODATA, quantiles, valueOf,
  type Ind, type klassen, type Lisa, type Prio, type Weights,
} from './Perhitungan';
import { klassenName, lisaName, showInd } from './KomponenBersama';

/** Opasitas isian tetap: basemap kosong, jadi tidak ada yang perlu diintip di bawah poligon. */
const OPACITY = 0.9;
type PrioritasFC = GeoJSON.FeatureCollection<GeoJSON.Geometry, KalProps>;

/** Tampilan peta: empat hasil analisis atau satu indikator (kelas kuantil). */
export const ANALYSES = ['skor', 'klassen', 'lisa'] as const;
export type View = (typeof ANALYSES)[number] | Ind;

/** Kotak batas semua poligon: peta selalu menampilkan kabupaten utuh, di ukuran layar mana pun. */
type BBox = [number, number, number, number];
const bboxOf = (fs: GeoJSON.Feature[]): BBox => {
  const pts = fs.flatMap((f) => positions((f.geometry as GeoJSON.Polygon).coordinates));
  const xs = pts.map((p) => p[0]!);
  const ys = pts.map((p) => p[1]!);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** Perbesar ke kotak `to` tiap kali objeknya berganti (klik poligon, baris peringkat, atau nama kelas legenda). */
function Fit({ to }: { to?: { b: BBox } }) {
  const { map } = useMap();
  useEffect(() => { if (map && to) map.fitBounds(to.b, { padding: 48, maxZoom: 13, duration: 700 }); }, [map, to]);
  return null;
}

/**
 * Peta selalu memuat kabupaten utuh sampai pengguna menyentuhnya: kartu bisa melebar/memanjang setelah peta dibuat
 * (grid, daftar di sampingnya), dan `bounds` awal MapLibre hanya dipakai sekali, jadi tanpa ini kabupaten tampil kecil.
 */
function KeepFit({ bounds }: { bounds: BBox }) {
  const { map } = useMap();
  useEffect(() => {
    if (!map) return;
    const fit = () => map.fitBounds(bounds, { padding: 24, duration: 0 });
    const stop = () => { map.off('resize', fit); for (const e of USER) map.off(e, stop); };
    fit();
    map.on('resize', fit);
    for (const e of USER) map.on(e, stop);
    return stop;
  }, [map, bounds]);
  return null;
}
const USER = ['mousedown', 'wheel', 'touchstart'] as const;

/** Kelas legenda: warna, label, dan aturan keanggotaan kalurahan. */
type Cls = { color: string; label: string; of: (r: Prio) => boolean };

/**
 * Ruang kerja peta: pemilih tampilan di kepala kartu, bobot setara (baca saja), choropleth
 * kalurahan dengan legenda yang menghitung kalurahan per kelas. Kecamatan tersaring tetap terlihat, sisanya diredupkan.
 */
export default function Peta({ note, geo, rows, sel, hover, onHover, kec, view, onView, w, kl, li, onPick, onClearKec, className }: {
  note: ReactNode; hover?: string; onHover: (k?: string) => void; geo: PrioritasFC; rows: Prio[]; sel: string; kec?: string; view: View; onView: (v: View) => void; w: Weights;
  kl: ReturnType<typeof klassen>; li: globalThis.Map<string, { c: Lisa }>;
  onPick: (k: string) => void; onClearKec: () => void; className?: string;
}) {
  const t = useT();
  // MapLibre (±290 kB, ±400 ms main thread) baru dimuat saat area peta masuk viewport: di layar laptop peta berada di bawah
  // ringkasan, jadi angka kondisi wilayah tampil dan halaman responsif lebih dulu. Tanpa pemasangan saat senggang.
  const [mapBox, near] = useNearViewport(false, '0px');
  const hov = rows.find((r) => r.kalurahan === hover);
  const bounds = useMemo(() => bboxOf(geo.features), [geo]);
  const featuresOf = (ks: Set<string>) => geo.features.filter((f) => ks.has(f.properties.kalurahan));
  const [to, setTo] = useState<{ b: BBox }>();
  // Pemanggil hanya mengirim kalurahan yang ada di peta (kelas kosong = tombol nonaktif).
  const zoomTo = (ks: Set<string>) => setTo({ b: bboxOf(featuresOf(ks)) });
  // Kalurahan terpilih berganti (poligon, Daftar peringkat, tab lain) = peta memperbesar ke batasnya. Bukan saat pertama tampil.
  const prevSel = useRef(sel);
  useEffect(() => {
    if (prevSel.current === sel) return;
    prevSel.current = sel;
    zoomTo(new Set([sel]));
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps -- zoomTo hanya membaca geo
  const ind = (ANALYSES as readonly string[]).includes(view) ? undefined : (view as Ind);
  const breaks = useMemo(() => (ind ? quantiles(rows.flatMap((r) => { const v = valueOf(r, ind); return v === null ? [] : [v]; })) : []), [rows, ind]);
  // Satu daftar kelas untuk semua tampilan: warna peta, legenda, jumlah, dan zoom memakai aturan yang sama.
  const classes: Cls[] = ind
    ? CLASSES.map((c, i) => ({ color: c, label: i ? `> ${showInd(ind, breaks[i - 1]!)}` : `≤ ${showInd(ind, breaks[0]!)}`,
      of: (r) => { const v = valueOf(r, ind); return v !== null && classIdx(v, breaks) === i; } }))
    : view === 'skor' ? CLASSES.map((c, i) => ({ color: c, label: `${i * 20}–${i * 20 + 20}`, of: (r) => classOf(r.skor) === c }))
      : view === 'lisa' ? LISAS.map((c) => ({ color: LISA_COLOR[c], label: lisaName(t, c), of: (r) => li.get(r.kalurahan)!.c === c }))
        : [1, 2, 3, 4].map((k) => ({ color: KLASSEN_COLOR[k - 1]!, label: klassenName(t, k), of: (r) => kl.q.get(r.kalurahan) === k }));
  const listed = [...classes];
  if (rows.some((r) => !classes.some((c) => c.of(r)))) listed.push({ color: NODATA, label: t('prio.noData'), of: (r) => !classes.some((c) => c.of(r)) });
  const members = listed.map((c) => new Set(rows.filter(c.of).map((r) => r.kalurahan)));
  // Kelas "tanpa data" menampung sisanya, jadi setiap kalurahan pasti masuk satu kelas.
  const colorOf = (r: Prio) => listed[members.findIndex((m) => m.has(r.kalurahan))]!.color;

  return (
    // Kartu standar (Panel, ikon + judul + subjudul cakupan data); `id` di pembungkus agar tombol "tampilkan di peta" bisa menggulir ke sini.
    <div id="prio-peta" className={cn('scroll-mt-24', className)}>
    <Panel lead icon={MapPin} title={t('prio.mapTitle')} subtitle={note} className="h-full">
      {/* Kontrol: tampilan peta; saringan kecamatan bisa dilepas di kanan. */}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Select selectedKey={view} onSelectionChange={(k) => k !== null && onView(String(k) as View)} className="flex w-full flex-col gap-1.5 sm:w-60">
          <Label className="text-sm font-medium text-heading">{t('prio.view')}</Label>
          <Select.Trigger className="w-full text-sm text-heading"><Select.Value className="truncate" /><Select.Indicator /></Select.Trigger>
          <Select.Popover>
            <ListBox>
              {([['prio.viewAnalysis', ANALYSES.map((m) => [m, t(`prio.m.${m}` as TKey)])], ['prio.viewInd', INDS.map((k) => [k, t(IND_LABEL[k])])]] as const).map(([h, items]) => (
                <ListBox.Section key={h}>
                  <Header className="px-3 pt-2 pb-1 text-xs font-medium text-muted">{t(h)}</Header>
                  {items.map(([id, name]) => <ListBox.Item key={id} id={id} textValue={name}>{name}<ListBox.ItemIndicator /></ListBox.Item>)}
                </ListBox.Section>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        {kec && <Button variant="secondary" aria-label={t('prio.kecClearName', { kec })} onPress={onClearKec} className="sm:ml-auto"><Xmark className="size-3.5" />{kec}</Button>}
      </div>
      {/* Bobot setara (baca saja) dan dasarnya dalam satu blok. */}
      <div className="flex flex-col gap-1.5">
        <ul aria-label={t('prio.weights')} className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-heading">
          {KEYS.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: COLOR[k] }} />
              {t(LABEL[k])}<span className="font-medium tabular-nums">{w[k]}%</span>
            </li>
          ))}
        </ul>
        <p className="text-sm leading-6 text-heading">{t('prio.scenarioBase')}</p>
      </div>

      <div ref={mapBox} className="relative h-[420px] overflow-hidden rounded-xl border border-border sm:h-[480px] lg:h-[540px]">
        {near && <Map blank bounds={bounds} fitBoundsOptions={{ padding: 24 }} attributionControl={false}>
          <MapGeoJSON id="prio" data={geo} promoteId="kalurahan" interactive
            fillPaint={{ 'fill-color': ['match', ['get', 'kalurahan'], ...rows.flatMap((r) => [r.kalurahan, colorOf(r)]), NODATA] as unknown as string,
              'fill-opacity': kec ? ['case', ['==', ['get', 'kecamatan'], kec], OPACITY, OPACITY * 0.22] as unknown as number : OPACITY }}
            fillHoverPaint={{ 'fill-opacity': 1 }} linePaint={{ 'line-color': '#ffffff', 'line-width': 0.75 }}
            onClick={(e) => { const k = e.feature.properties.kalurahan; if (k === sel) zoomTo(new Set([k])); else onPick(k); }} onHover={(e) => onHover(e?.feature.properties.kalurahan)} />
          <MapGeoJSON id="prio-sel" data={{ ...geo, features: geo.features.filter((f) => f.properties.kalurahan === sel) }}
            fillPaint={false} linePaint={{ 'line-color': '#111827', 'line-width': 2.5 }} />
          {/* Sorotan dari Daftar peringkat (atau kursor di peta): garis tebal di atas poligon, tanpa mengubah warna kelas. */}
          <MapGeoJSON id="prio-hover" data={{ ...geo, features: geo.features.filter((f) => f.properties.kalurahan === hover && hover !== sel) }}
            fillPaint={false} linePaint={{ 'line-color': '#111827', 'line-width': 1.75, 'line-dasharray': [2, 1] }} />
          {/* Scroll = zoom, seret = geser (tanpa Ctrl), seperti menu Peta; skala di kanan atas agar tidak menumpuk kontrol. */}
          <MapControls position="bottom-right" showZoom showFullscreen home={{ bounds, label: t('prio.resetView') }} />
          <Fit to={to} />
          <KeepFit bounds={bounds} />
          <ScaleCoords className="top-4 right-4 bottom-auto left-auto translate-x-0 flex-col items-end" />
        </Map>}

        {hov && (
          <div className="pointer-events-none absolute top-4 left-4 flex w-56 flex-col gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm shadow-card">
            <p className="flex items-baseline justify-between gap-3 font-medium text-heading"><span className="truncate">{hov.kalurahan}</span><span className="tabular-nums">{Math.round(hov.skor)}</span></p>
            <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-default"><span className="block h-full rounded-full" style={{ width: `${Math.max(4, hov.skor)}%`, background: classOf(hov.skor) }} /></span>
            <p className="text-sm leading-5 text-heading">{t('prio.hover', { kec: hov.kecamatan, skor: Math.round(hov.skor), rank: hov.rank })}</p>
          </div>
        )}

      </div>

      {/* Legenda di bawah peta: klik kelas = perbesar ke kalurahan kelas itu (seperti klik poligon). */}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-heading">
          {ind ? t('prio.legend.ind', { name: t(IND_LABEL[ind]) }) : t(`prio.legend.${view}` as TKey, { dari: kl.tren?.dari ?? '', ke: kl.tren?.ke ?? '' })}
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {listed.map((c, i) => {
            const n = members[i]!.size;
            return (
              <li key={c.label}>
                <button type="button" disabled={!n} onClick={() => zoomTo(members[i]!)} title={t('map.classZoom', { name: c.label })}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-md pr-2 text-sm text-heading underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-default disabled:opacity-50 disabled:no-underline">
                  <span aria-hidden className="h-3 w-4 shrink-0 rounded-sm" style={{ background: c.color }} />
                  <span className="tabular-nums">{c.label}</span>
                  <span className="font-medium tabular-nums">{n}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
    </div>
  );
}
