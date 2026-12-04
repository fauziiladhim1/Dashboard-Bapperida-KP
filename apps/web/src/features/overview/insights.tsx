import { ArrowDownToLine, MapPin, Shield } from '@gravity-ui/icons';
import { Button, buttonVariants } from '@heroui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppModal } from '@/components/common/AppModal';
import { ErrorAlert } from '@/components/common/ErrorAlert';
import { AnimatedNumber } from '@/components/common/motion';
import { Panel } from '@/components/common/Panel';
import { useCardStyle } from '@/components/common/card-style';
import { endpoints } from '@/lib/api';
import { fmt } from '@/lib/format';
import { usePrefs } from '@/lib/prefs';
import { useSettings } from '@/lib/settings';
import type { ExposureKind } from '@/lib/types';
import { cn } from '@/lib/utils';
import { retryOf } from './use-stats';
import { Empty, pctLabel } from './widgets';

/**
 * Kartu analisis untuk keputusan pengembangan wilayah (Ringkasan): keterpaparan bahaya. Pola Panel + Empty sama
 * dengan kartu lain.
 */

const TH = 'pb-2 text-xs font-normal text-subtle';
type Row = Awaited<ReturnType<typeof endpoints.exposure>>[number];
/** `u` = satuan: di ringkasan menempel pada angka, di tabel/daftar pindah ke judul kolom agar sel hanya angka. */
type Col = { k: 'ins.schools' | 'ins.health' | 'ins.tourism' | 'ins.roads' | 'ins.settlement'; kind: ExposureKind; v: (r: Row) => number; u?: string };
/** Lima ukuran keterpaparan, urutan sama di ringkasan, tabel, dan daftar seluler. `kind` = objek di /stats/exposure/objects. */
const COLS: Col[] = [
  { k: 'ins.schools', kind: 'sekolah', v: (r) => r.sekolah }, { k: 'ins.health', kind: 'faskes', v: (r) => r.faskes },
  { k: 'ins.tourism', kind: 'wisata', v: (r) => r.wisata }, { k: 'ins.roads', kind: 'jalan', v: (r) => Math.round(r.jalanKm), u: 'km' },
  { k: 'ins.settlement', kind: 'permukiman', v: (r) => Math.round(r.permukimanHa), u: 'ha' },
];

/** Angka yang membuka daftar objek di baliknya (transparansi hitungan). Nilai 0 tidak punya daftar: tampil biasa. */
function Drill({ v, label, onOpen, children }: { v: number; label: string; onOpen: () => void; children: ReactNode }) {
  if (!v) return <>{children}</>;
  return (
    <button type="button" aria-label={label} title={label} onClick={onOpen}
      className="-m-1 cursor-pointer rounded-md p-1 transition-colors hover:bg-danger/5 focus-visible:outline-2 focus-visible:outline-focus">
      {children}
    </button>
  );
}

const csvCell = (v: unknown) => (v == null ? '' : /[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/**
 * Daftar objek di balik satu angka keterpaparan: kriteria hitung (layer, saringan atribut, zona, kecamatan) ditulis
 * di atas, tiap objek bisa dibuka di Peta, dan daftarnya bisa diunduh sebagai CSV untuk diperiksa ulang.
 */
function ExposureList({ jenis, col, kecamatan, onClose }: { jenis: string; col: Col; kecamatan?: string; onClose: () => void }) {
  const { t } = usePrefs();
  const q = useQuery({ queryKey: ['exposure-objects', jenis, col.kind, kecamatan], queryFn: () => endpoints.exposureObjects(jenis, col.kind, kecamatan) });
  const layers = useQuery({ queryKey: ['layers'], queryFn: endpoints.layers });
  const d = q.data;
  const layerName = layers.data?.find((l) => l.slug === d?.layer)?.name ?? d?.layer;
  const rows = d?.rows ?? [];
  const download = () => {
    const head = [t('ins.colName'), t('ins.colKec'), t('ins.colKal'), ...(col.u ? [`${t(col.k)} (${col.u})`] : []), 'lng', 'lat'];
    const body = rows.map((r) => [r.nama, r.kecamatan, r.kalurahan, ...(col.u ? [r.nilai] : []), r.lng, r.lat].map(csvCell).join(','));
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' })),
      download: `keterpaparan-${col.kind}-${jenis}${kecamatan ? `-${kecamatan}` : ''}.csv`.toLowerCase().replace(/\s+/g, '-'),
    });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <AppModal size="lg" title={t('ins.listTitle', { what: t(col.k), jenis })} onClose={onClose}
      description={d && t('ins.criteria', { n: fmt(rows.length), layer: layerName!, filter: d.field ? ` (${d.field} = ${d.nilai})` : '', jenis,
        kec: kecamatan ? t('ins.criteriaKec', { kec: kecamatan }) : '' }) + (col.u ? ` ${t('ins.measureNote', { unit: col.u })}` : '')}
      footer={<>
        {/* Tombol kecil: dialog daftar ini sekadar rincian angka, bukan form. */}
        <Button size="sm" variant="tertiary" className="mr-auto" isDisabled={!rows.length} onPress={download}><ArrowDownToLine className="size-4" />{t('ins.csv')}</Button>
        <Button size="sm" variant="secondary" onPress={onClose}>{t('common.close')}</Button>
        {/* Overlay analisis di Peta: zona yang dipakai + objek terpapar, klik objek = variabel penentunya. */}
        <Link to={`/peta?analisis=keterpaparan&bahaya=${encodeURIComponent(jenis)}&objek=${col.kind}${kecamatan ? `&kec=${encodeURIComponent(kecamatan)}` : ''}`}
          className={buttonVariants({ size: 'sm' })}><MapPin className="size-4" />{t('ins.toMap')}</Link>
      </>}>
      {q.error ? <ErrorAlert message={q.error.message} /> : q.isPending ? <span aria-busy className="skeleton block h-48 rounded-xl" /> : (
        <>
          {rows.length >= 2000 && <p className="text-xs text-warning">{t('ins.truncated', { n: fmt(2000) })}</p>}
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-subtle">
              <tr>
                <th scope="col" className="pb-2 font-normal">{t('ins.colName')}</th>
                <th scope="col" className="pb-2 font-normal">{t('ins.colKec')}</th>
                <th scope="col" className="pb-2 font-normal">{t('ins.colKal')}</th>
                {col.u && <th scope="col" className="pb-2 text-right font-normal">{col.u}</th>}
                <th scope="col" className="pb-2"><span className="sr-only">{t('ins.onMap')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator border-t border-separator">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 pr-3 text-heading">{r.nama ?? `#${r.id}`}</td>
                  <td className="py-1.5 pr-3 text-muted">{r.kecamatan ?? '–'}</td>
                  <td className="py-1.5 pr-3 text-muted">{r.kalurahan ?? '–'}</td>
                  {col.u && <td className="py-1.5 pr-3 text-right tabular-nums">{fmt(r.nilai!)}</td>}
                  <td className="py-1.5 text-right">
                    <Link to={`/peta?f=${r.id}&layer=${d!.layer}&lng=${r.lng}&lat=${r.lat}`} className="text-xs text-accent-text hover:underline">{t('ins.onMap')}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </AppModal>
  );
}

/**
 * Sel angka tanpa latar: angka polos + garis tipis di bawahnya, panjangnya sebanding nilai terhadap maksimum kolom
 * (perbandingan antarjenis sekali lihat). Nilai 0 diredupkan tanpa garis. `end` = rata kanan (tabel).
 */
function Heat({ v, max, end, of }: { v: number; max: number; end?: boolean;
  /** Keterangan "dari N (p%)" saat diarahkan: porsi terhadap semua objek sejenis di wilayah. */
  of?: string }) {
  return (
    <span title={of} className={cn('inline-flex w-16 flex-col gap-1', end ? 'items-end' : 'items-start')}>
      <span className={cn('tabular-nums', v ? 'text-heading' : 'text-subtle')}>{fmt(v)}</span>
      {/* Lintasan tipis (skala 0-maks kolom) + isian merah. */}
      <span aria-hidden className={cn('flex h-[3px] w-full overflow-hidden rounded-full bg-separator/70', end && 'justify-end')}>
        <span className="rounded-full bg-danger/75" style={{ width: v ? `${Math.max(6, (v / max) * 100)}%` : 0 }} />
      </span>
    </span>
  );
}

const hazardLink = (jenis: string) => `/peta?layer=potensi-bencana&bahaya=${encodeURIComponent(jenis)}`;

/**
 * Keterpaparan zona bahaya kelas Tinggi: sekolah, fasilitas kesehatan, destinasi wisata, ruas jalan (km) dan permukiman
 * (ha) di dalam zona, per jenis bahaya. Multi-bahaya = gabungan, jadi tampil terpisah di atas, bukan dijumlah.
 * Kartu sempit (< 36rem, container query): tabel diganti daftar bertumpuk agar tidak menggulir ke samping.
 */
export function HazardExposure({ kecamatan, legend, foot }: { kecamatan?: string;
  /** Judul bagian rincian & keterangan bawah (teks kartu, bisa diedit dari "Edit ringkasan"); kosong = bawaan i18n. */
  legend?: string; foot?: string }) {
  const { t } = usePrefs();
  const q = useQuery({ queryKey: ['exposure', kecamatan], queryFn: () => endpoints.exposure(kecamatan), placeholderData: keepPreviousData, staleTime: 5 * 60_000 });
  const rows = (q.data ?? []).filter((r) => r.sekolah + r.faskes + r.wisata + r.jalanKm + r.permukimanHa > 0);
  const gabungan = useSettings().data?.keterpaparan.zona.gabungan;
  const multi = gabungan ? rows.find((r) => r.jenis === gabungan) : undefined;
  const others = rows.filter((r) => r !== multi);
  const max = COLS.map((c) => Math.max(1, ...others.map(c.v)));
  // Urut dari jenis paling terpapar: jumlah porsi tiap kolom terhadap maksimumnya (kelima ukuran berbobot sama).
  const score = (r: Row) => COLS.reduce((s, c, i) => s + c.v(r) / max[i]!, 0);
  const each = [...others].sort((a, b) => score(b) - score(a));
  // Penempatan dari "Edit ringkasan": auto = ringkasan + tabel (daftar di kartu sempit); stack = selalu daftar;
  // panorama = tabel saja, tanpa ringkasan multi-bahaya.
  const { arrange = 'auto' } = useCardStyle();
  const list = arrange === 'stack';
  const [open, setOpen] = useState<{ jenis: string; col: Col } | null>(null);
  // Penyebut "x dari N": semua objek sejenis di wilayah yang sama (kabupaten / kecamatan terpilih), dari API.
  const ofTotal = (r: Row, c: Col) => {
    if (!r.total) return undefined;
    const n = c.v({ ...r.total, jenis: r.jenis });
    return n ? t('ins.ofTotal', { total: `${fmt(n)}${c.u ? ` ${c.u}` : ''}`, pct: pctLabel(c.v(r), n) }) : undefined;
  };
  const drill = (r: Row, c: Col, children: ReactNode) => (
    <Drill v={c.v(r)} label={t('ins.openList', { n: fmt(c.v(r)), what: t(c.k), jenis: r.jenis })} onOpen={() => setOpen({ jenis: r.jenis, col: c })}>{children}</Drill>
  );
  return (
    <Panel icon={Shield} title={t('ins.exposure')} className="@container h-full" foot={!retryOf(q) && !q.isPending && rows.length > 0 && (foot ?? t('ins.exposureNote'))}>
      {retryOf(q) ? <Empty retry={retryOf(q)} /> : q.isPending ? <span aria-busy className="skeleton block h-56 rounded-xl" /> : !rows.length ? <Empty /> : (
        <>
          {multi && arrange !== 'panorama' && (
            // Ringkasan multi-bahaya: kelima angka disorot merah dengan gaya angka utama KPI lain (font-heading, text-danger,
            // menghitung naik), satuan kecil lebih redup, label di bawah. Kolom sama lebar, rata tengah, tanpa bingkai/garis.
            // Sempit: 3 + 2 (grid 6; tiga pertama span 2, dua terakhir span 3) agar baris kedua tetap simetris di tengah.
            <section aria-label={t('ins.sumLabel')} className="flex flex-col items-center pb-2">
              <dl className="grid w-full max-w-4xl grid-cols-6 gap-x-4 gap-y-6 @3xl:grid-cols-5">
                {COLS.map((c, i) => (
                  <div key={c.k} className={cn('flex min-w-0 flex-col items-center text-center @3xl:col-span-1', i < 3 ? 'col-span-2' : 'col-span-3')}>
                    {/* dt sebelum dd (urutan sah HTML); tampilannya dibalik: angka di atas, label di bawah. */}
                    <dt className="order-2 mt-2 text-xs text-muted">{t(c.k)}</dt>
                    <dd className="order-1">{drill(multi, c, (
                      <span className="flex items-baseline gap-1 text-danger">
                        <AnimatedNumber value={c.v(multi)} format={fmt}
                          className="font-heading text-[28px] leading-none font-medium tracking-[-0.03em] text-danger @3xl:text-[34px]" />
                        {/* Satuan redup lewat warna teks (bukan opacity merah: kontras 3,9:1 < 4,5:1). */}
                        {c.u && <span className="text-sm font-medium text-muted">{c.u}</span>}
                      </span>
                    ))}</dd>
                    {/* Porsi dari semua objek sejenis di wilayah: angka terpapar tidak berdiri tanpa konteks. */}
                    {ofTotal(multi, c) && <dd className="order-3 mt-0.5 text-[11px] text-subtle tabular-nums">{ofTotal(multi, c)}</dd>}
                  </div>
                ))}
              </dl>
              {/* Angka di atas = zona gabungan, bukan jumlah baris rincian di bawah: disebut terang-terangan. */}
              <p className="mt-4 text-center text-xs text-muted">{t('ins.sumCaption', { zona: multi.jenis })}</p>
            </section>
          )}
          {/* Judul bagian rincian: memisahkan ringkasan gabungan dari baris per jenis. */}
          <h3 className="-mb-1 text-sm font-medium text-heading">{legend ?? t('ins.byHazard')}</h3>
          {/* Lebar: tabel peta-panas. */}
          <table className={cn('hidden w-full border-collapse text-xs', !list && '@xl:table')}>
            <thead>
              <tr className="text-left">
                <th scope="col" className={TH}>{t('ins.hazardType')}</th>
                {COLS.map((c) => <th key={c.k} scope="col" className={cn(TH, 'text-right')}>{t(c.k)}{/* Satuan ikut warna judul kolom (text-subtle/70 di tema gelap hanya 3,35:1). */}{c.u && <span className="font-normal"> ({c.u})</span>}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-separator border-t border-separator">
              {each.map((r) => (
                <tr key={r.jenis} className="transition-colors hover:bg-accent/5">
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-heading">
                    {/* Klik jenis = peta dengan raster jenis bahaya itu menyala. */}
                    <Link to={hazardLink(r.jenis)} className="rounded-sm transition-colors hover:text-accent-text">{r.jenis}</Link>
                  </th>
                  {COLS.map((c, i) => <td key={c.k} className="py-2 text-right">{drill(r, c, <Heat v={c.v(r)} max={max[i]!} of={ofTotal(r, c)} end />)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {/* Sempit: label kolom sekali di atas, tiap jenis = nama + 5 angka sejajar kolom (tanpa gulir ke samping). */}
          <div className={cn(!list && '@xl:hidden')}>
            <div aria-hidden className="grid grid-cols-5 gap-1 pb-2 text-[11px] leading-tight text-subtle">
              {COLS.map((c) => <span key={c.k} className="min-w-0">{t(c.k)}{c.u && <span className="block">({c.u})</span>}</span>)}
            </div>
            <ul className="divide-y divide-separator border-t border-separator">
              {each.map((r) => (
                <li key={r.jenis} className="py-2.5">
                  <Link to={hazardLink(r.jenis)} className="text-sm font-medium text-heading transition-colors hover:text-accent-text">{r.jenis}</Link>
                  <dl className="mt-1.5 grid grid-cols-5 gap-1 text-xs">
                    {COLS.map((c, i) => (
                      <div key={c.k} className="min-w-0">
                        <dt className="sr-only">{t(c.k)}</dt>
                        <dd>{drill(r, c, <Heat v={c.v(r)} max={max[i]!} of={ofTotal(r, c)} />)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      {open && <ExposureList jenis={open.jenis} col={open.col} kecamatan={kecamatan} onClose={() => setOpen(null)} />}
    </Panel>
  );
}
