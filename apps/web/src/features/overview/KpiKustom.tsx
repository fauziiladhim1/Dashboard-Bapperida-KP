import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowsExpand, ChartColumn, Copy, Hashtag, Plus, Square, TrashBin } from '@gravity-ui/icons';
import { endpoints, refreshData } from '@/lib/Api';
import { fmt, fmtCompact, pct } from '@/lib/Format';
import { classLabel, colorOf } from '@/lib/GayaLayer';
import { confirmDanger, toast, toastError } from '@/lib/Notifikasi';
import { useT } from '@/lib/Preferensi';
import { fill, useCardStyle } from '@/components/common/GayaKartu';
import type { CustomKpi, KpiMeasure, Layer, StatRow } from '@/lib/Tipe';
import { seriOf } from '@/lib/RentangTahun';
import { ToolBtn } from './TataLetak';
import { useStats } from './DataStatistik';
import { HeroKpi, Kpi, LAND_TOP, LandCover, PolaTreemap, LEGEND_BOX, LEGEND_TITLE, MiniDonut, pickChart, RankBars, Spark } from './Widget';
import { ColumnBars, TablePanel, TreemapPanel } from './PanelRingkasan';

/** Nilai satu baris statistik sesuai ukuran KPI. */
const valueOf = (r: StatRow, k: CustomKpi) =>
  ({ count: r.count, length_km: r.lengthKm, area_ha: r.areaHa } as Record<string, number>)[k.measure] ?? r.value ?? 0;

/** Agregasi satu atribut angka (SUM/AVG/MIN/MAX), dikirim ke /stats sebagai `agg`. */
export const AGG = ['sum', 'avg', 'min', 'max'] as const;
export const isAgg = (m: string): m is (typeof AGG)[number] => (AGG as readonly string[]).includes(m);
/** Hanya ukuran yang bisa dijumlahkan antarkategori yang bermakna sebagai porsi (donut) atau total. */
export const additive = (m: string) => !['avg', 'min', 'max'].includes(m);

const UNIT: Record<KpiMeasure, string> = { count: '', length_km: 'km', area_ha: 'ha', sum: '', avg: '', min: '', max: '' };
/** Ikon kartu mengikuti ukuran KPI (jumlah, panjang, luas, agregasi atribut), bukan satu ikon untuk semua. */
const ICON = { count: Hashtag, length_km: ArrowsExpand, area_ha: Square, sum: ChartColumn, avg: ChartColumn, min: ChartColumn, max: ChartColumn } as const;

/**
 * Angka utama dari baris per kategori. SUM/jumlah/panjang/luas = dijumlah; MIN/MAX = min/max kategori.
 * AVG tidak bisa disusun dari rata-rata kategori (fitur tanpa nilai tak ikut dihitung SQL): diambil dari query tanpa rincian.
 */
const totalOf = (rows: StatRow[], k: CustomKpi) => {
  const v = rows.map((r) => valueOf(r, k));
  if (!v.length) return 0;
  if (k.measure === 'min') return Math.min(...v);
  if (k.measure === 'max') return Math.max(...v);
  return v.reduce((a, b) => a + b, 0);
};
/** Warna kategori bila rincian bukan field kelas layer (warna kelas tak berlaku): palet chart tema. */
const PALETTE = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', '#c08a6b', '#8a9bb5', '#b5a26b'];
/**
 * Peringkat (batang/kolom) satu ukuran = satu rona yang memudar per peringkat, sama dengan kartu Penduduk Miskin bawaan:
 * merah untuk KPI peringatan, aksen untuk lainnya. Warna kategori (palet) hanya untuk porsi (donut/treemap).
 */
const rankColor = (warn: boolean, i: number) => `color-mix(in srgb, var(--${warn ? 'danger' : 'accent'}) ${[100, 80, 60, 45, 30][Math.min(i, 4)]}%, transparent)`;
const isYearKey = (k: string) => /^\d{4}$/.test(k);

/**
 * Versi layer yang dipakai kartu: layer bertahun (mis. "PJU 2025") diganti versi seri yang sama pada tahun global,
 * sama seperti KPI bawaan; `undefined` = belum ada data di tahun itu.
 */
export const resolve = (k: CustomKpi, all: Layer[], current: Layer[]) => {
  const base = all.find((l) => l.slug === k.layerSlug);
  return base && current.find((l) => l.slug === base.slug || (base.year !== null && l.year !== null && seriOf(l) === seriOf(base)));
};

export function CustomKpiCard({ k, layer, kecamatan, tahun, to, pending = false }: { k: CustomKpi; layer?: Layer; kecamatan?: string; tahun?: number; to: (slug: string) => string; pending?: boolean }) {
  const t = useT();
  const q = useStats(layer?.slug ?? k.layerSlug, kecamatan, !!layer, {
    // Rincian per tahun = deret waktu: tahun global tidak menyaringnya (akan tinggal satu titik).
    by: k.byField ?? undefined, sum: k.sumField ?? undefined, agg: isAgg(k.measure) && k.measure !== 'sum' ? k.measure : undefined, tahun: k.byField === 'tahun' ? undefined : tahun,
    ...(k.whereField && k.whereEq !== null && { where: k.whereField, eq: k.whereEq }),
  });
  // AVG: angka utama = avg SQL atas semua fitur (satu baris, nogroup), bukan rata-rata dari rata-rata kategori/kelas.
  const overall = useStats(layer?.slug ?? k.layerSlug, kecamatan, !!layer && k.measure === 'avg', {
    sum: k.sumField ?? undefined, agg: 'avg', nogroup: '1', tahun: k.byField === 'tahun' ? undefined : tahun,
    ...(k.whereField && k.whereEq !== null && { where: k.whereField, eq: k.whereEq }),
  });
  // Grafik kedua (format dua grafik): rincian lain; deret per tahun tidak disaring tahun global.
  const q2 = useStats(layer?.slug ?? k.layerSlug, kecamatan, !!layer && !!k.by2Field, {
    by: k.by2Field ?? undefined, sum: k.sumField ?? undefined, agg: isAgg(k.measure) && k.measure !== 'sum' ? k.measure : undefined, tahun: k.by2Field === 'tahun' ? undefined : tahun,
    ...(k.whereField && k.whereEq !== null && { where: k.whereField, eq: k.whereEq }),
  });
  // Daftar layer belum tiba (layer belum bisa di-resolve) atau angka AVG belum ada: kerangka, bukan "—"/0 yang lalu melompat.
  const loading = pending || q.loading || overall.loading;
  const rows = q.data ?? [];
  const total = k.measure === 'avg' ? (overall.data?.[0]?.value ?? 0) : totalOf(rows, k);
  const unit = k.unit ?? UNIT[k.measure];
  const format = (n: number) => `${fmt(Math.round(n * 100) / 100)}${unit ? ` ${unit}` : ''}`;
  const byClass = !!layer && k.byField === layer.style.classField;
  const ranked = !byClass && ['auto', 'bar', 'column'].includes(k.chart);
  const parts = k.byField && layer
    ? rows.filter((r) => valueOf(r, k) > 0).map((r, i) => ({
      key: r.key ?? '', label: r.key ? classLabel(layer.style, r.key) : t('ov.noClass'), value: valueOf(r, k),
      color: byClass ? colorOf(layer.style, r.key) : PALETTE[i % PALETTE.length]!,
    }))
    : [];
  const byLabel = layer?.fields.find((f) => f.key === k.byField)?.label ?? k.byField ?? '';
  const picked = k.chart === 'auto' ? pickChart(parts.map((p) => p.key || null)) : k.chart;
  // Rata-rata/min/maks antarkategori bukan porsi dari total: donut diganti batang.
  const kind = (picked === 'donut' || picked === 'treemap') && !additive(k.measure) ? 'bar' : picked;
  const byLabelKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key, 'id', { numeric: true });
  const sorted = [...parts].sort(k.sort === 'label' ? byLabelKey : k.sort === 'asc' ? (a, b) => a.value - b.value : (a, b) => b.value - a.value)
    .slice(0, k.topN ?? (kind === 'bar' ? 6 : kind === 'column' ? 8 : undefined))
    .map((p, i) => (ranked && (kind === 'bar' || kind === 'column') ? { ...p, color: rankColor(k.warn, i) } : p));
  // Garis per tahun: angka utama = titik tahun terakhir s.d. tahun global, bukan jumlah semua tahun. Garis atas kategori
  // (bukan tahun) tidak punya "titik terakhir" yang bermakna, jadi angka utama tetap total.
  const series = [...parts].sort(byLabelKey);
  const last = kind === 'line' ? series.filter((p) => isYearKey(p.key) && (tahun === undefined || Number(p.key) <= tahun)).at(-1) : undefined;
  const figure = last ? last.value : total;
  const whereLabel = layer?.fields.find((f) => f.key === k.whereField)?.label ?? k.whereField;
  // Judul legenda bisa diganti template dari Tampilan kartu (`{by}` = nama rincian).
  const style = useCardStyle();
  const legend = (def: string) => (style.legend ? fill(style.legend, { by: byLabel }) : def);
  const chart = !parts.length || kind === 'number' ? null
    : kind === 'line' ? <Spark className="mt-2 h-20" labels={fmtCompact}
      points={series.map((p) => ({ label: p.label, value: p.value, x: isYearKey(p.key) ? Number(p.key) : undefined }))} />
    : kind === 'donut' ? <MiniDonut title={legend(t('kpi.compBy', { by: byLabel }))} items={sorted} total={total} format={format} />
    // Panel tambahan: kolom (batang vertikal), treemap (porsi), tabel rincian; judul legenda sama dengan batang.
    : kind === 'column' || kind === 'treemap' || kind === 'table' ? (
      <div className={LEGEND_BOX}>
        <p className={LEGEND_TITLE}>{legend(t(kind === 'treemap' ? 'kpi.compBy' : k.sort === 'asc' ? 'kpi.bottom' : k.sort === 'label' ? 'kpi.per' : 'kpi.top', { by: byLabel }))}</p>
        {kind === 'column' ? <ColumnBars items={sorted} format={format} />
          : kind === 'treemap' ? <TreemapPanel items={sorted} total={total} format={format} hidden={parts.length - sorted.length} className={style.arrange === 'panorama' ? 'h-64' : undefined} />
          : <TablePanel items={sorted} total={total} format={format} by={byLabel} additive={additive(k.measure)} hidden={parts.length - sorted.length} />}
      </div>
    )
    : (
      <div className={LEGEND_BOX}>
        <p className={LEGEND_TITLE}>{legend(t(k.sort === 'asc' ? 'kpi.bottom' : k.sort === 'label' ? 'kpi.per' : 'kpi.top', { by: byLabel }))}</p>
        <RankBars items={sorted} format={format} highlight={sorted[0]?.key} />
      </div>
    );
  const by2Label = layer?.fields.find((f) => f.key === k.by2Field)?.label ?? k.by2Field ?? '';
  const parts2 = (q2.data ?? []).filter((r) => r.key && valueOf(r, k) > 0)
    .map((r, i) => ({ key: r.key!, label: r.key!, value: valueOf(r, k), color: PALETTE[i % PALETTE.length]! })).sort(byLabelKey);
  const chart2 = k.by2Field && parts2.length > 0 && (
    <div className={LEGEND_BOX}>
      <p className={LEGEND_TITLE}>{t('kpi.trendBy', { by: by2Label })}</p>
      {k.chart2 === 'line'
        ? <Spark className="h-28" labels={fmtCompact} points={parts2.map((p) => ({ label: p.label, value: p.value }))} />
        : <RankBars items={parts2.map((p, i) => ({ ...p, color: rankColor(k.warn, parts2.length - 1 - i) }))} format={format} />}
    </div>
  );
  // Pembanding tahunan seperti kartu bawaan: deret per tahun (grafik kedua, atau rincian utama per tahun) → titik terakhir
  // s.d. tahun global vs tahun sebelumnya. Naik = buruk untuk KPI peringatan.
  const years = (k.by2Field && /^tahun/.test(k.by2Field) ? parts2 : k.byField && /^tahun/.test(k.byField) ? series : [])
    .filter((p) => isYearKey(p.key) && (tahun === undefined || Number(p.key) <= tahun));
  const [prevY, lastY] = [years.at(-2), years.at(-1)];
  const d = prevY && lastY ? lastY.value - prevY.value : 0;
  const sign = d > 0 ? '+' : '';
  const delta = d ? { text: t('ov.kpiYoY', { delta: `${sign}${format(d)} (${sign}${pct(d, prevY!.value)}%)`, tahun: prevY!.key }), up: d > 0, bad: k.warn ? d > 0 : d < 0 } : undefined;
  const sub = layer && [last ? `${layer.name}, ${last.label}` : layer.name, k.whereField && `${whereLabel}: ${k.whereEq}`].filter(Boolean).join(', ');
  const head = { tone: k.warn ? 'bad' as const : undefined, icon: ICON[k.measure], label: k.label, value: q.data ? figure : null, format,
    loading, to: layer ? to(layer.slug) : undefined, delta, sub };
  // Template "Sorotan" (kartu Penduduk Miskin): angka besar + grafik utama di kiri, grafik kedua (mis. tren) di kanan.
  if (style.arrange === 'hero') return (
    <HeroKpi {...head} extra={chart} caption={chart2 ? t('kpi.trendBy', { by: by2Label }) : undefined}>
      {chart2 && parts2.length > 0 && (k.chart2 === 'line'
        ? <Spark className="h-40" labels={fmtCompact} points={parts2.map((p) => ({ label: p.label, value: p.value }))} />
        : <RankBars items={parts2.map((p, i) => ({ ...p, color: rankColor(k.warn, parts2.length - 1 - i) }))} format={format} />)}
    </HeroKpi>
  );
  // Template "Donut + Tabel" (kartu Tutupan Lahan): total di tengah donut, angka utama tidak diulang di atasnya.
  // Komponen yang sama dengan kartu bawaan: N teratas (topN, bawaan 5), "Lainnya (n)", "Tanpa Kelas", Total.
  // ponytail: urutan selalu terbesar dulu (komposisi); pilihan urut "abjad/terkecil" hanya untuk grafik peringkat.
  // Keterangan templat = teks kartu bawaannya (bisa diganti dari "Edit ringkasan" → `style.sub`, field `{n}` `{top}` dst.).
  const top = k.topN ?? LAND_TOP;
  const named = parts.filter((p) => p.key);
  const biggest = [...named].sort((a, b) => b.value - a.value)[0];
  const subVars = { n: fmt(named.length), top: fmt(Math.min(top, named.length)), total: format(total),
    kelas: biggest?.label ?? '…', pct: biggest ? pct(biggest.value, total) : '…' };
  const subOf = (key: 'ov.kpiLandSub' | 'ov.polaKpiSub') => (style.sub ? fill(style.sub, subVars) : t(key, subVars));
  if (style.arrange === 'donut' && additive(k.measure) && parts.length) return (
    <Kpi {...head} bare><LandCover parts={parts} total={total} format={format} head={byLabel} top={top}
      center={k.measure === 'area_ha' ? undefined : t('ov.lcTotal')} sub={subOf('ov.kpiLandSub')} /></Kpi>
  );
  // Template "Grafik Penuh" (kartu Rencana Pola Ruang): treemap + angka utama yang sama persis dengan kartu bawaannya.
  if (style.arrange === 'panorama' && kind === 'treemap' && parts.length) return (
    <Kpi {...head} bare><PolaTreemap parts={parts} total={total} label={k.label} format={format} top={top}
      short={(n) => `${fmtCompact(n)}${unit ? ` ${unit}` : ''}`} sub={subOf('ov.polaKpiSub')} /></Kpi>
  );
  return (
    <Kpi tone={k.warn ? 'bad' : undefined} icon={ICON[k.measure]} label={k.label} value={q.data ? figure : null} format={format}
      loading={loading} to={layer ? to(layer.slug) : undefined} delta={delta}
      // Tanpa versi layer di tahun global: kartu "belum ada data" (layer dihapus = KPI ikut terhapus, FK cascade).
      sub={layer && [last ? `${layer.name}, ${last.label}` : layer.name, k.whereField && `${whereLabel}: ${k.whereEq}`].filter(Boolean).join(', ')}>
      {/* Dua grafik berdampingan bila kartu cukup lebar (container query), bertumpuk di kartu sempit. */}
      {chart2 ? <div className="grid gap-4 @3xl:grid-cols-2">{chart}{chart2}</div> : chart}
    </Kpi>
  );
}

/** Kartu KPI kustom di grid Ringkasan (versi layer mengikuti tahun global). */
export function KpiTile({ k, all, layers, kecamatan, tahun, to }: {
  k: CustomKpi; all: Layer[]; layers: Layer[]; kecamatan?: string; tahun?: number; to: (slug: string) => string;
}) {
  return <CustomKpiCard k={k} layer={resolve(k, all, layers)} kecamatan={kecamatan} tahun={tahun} to={to} pending={!all.length} />;
}

/**
 * Aksi KPI (ubah, duplikat, hapus) di toolbar tata letak kartu (mode edit), bukan mengambang di atas judul kartu:
 * satu baris ikon 28px yang sejajar dengan geser/lebar/sembunyikan, seperti toolbar objek dasbor Tableau.
 */
export function KpiActions({ k }: { k: CustomKpi }) {
  const t = useT();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: endpoints.deleteKpi,
    onSuccess: () => { toast(t('kpi.deleted')); return refreshData(qc, ['kpi', 'layout']); },
    onError: (e) => toastError(e.message),
  });
  // Duplikat (seperti "Duplicate sheet" Tableau): resep sama, judul bertanda salinan, kartu baru di akhir.
  const duplicate = useMutation({
    mutationFn: () => { const { id: _id, sortOrder: _s, ...body } = k; return endpoints.createKpi({ ...body, label: t('kpi.copyOf', { label: k.label }).slice(0, 80) }); },
    onSuccess: () => { toast(t('table.saved')); return refreshData(qc, ['kpi']); },
    onError: (e) => toastError(e.message),
  });
  const confirmDelete = async () => {
    if (await confirmDanger({ title: t('kpi.confirmDelete'), text: t('kpi.confirmText'), confirm: t('confirm.yesDelete'), cancel: t('confirm.no'), subject: k.label })) remove.mutate(k.id);
  };
  return (
    <>
      <ToolBtn label={`${t('kpi.duplicate')} ${k.label}`} disabled={duplicate.isPending} onPress={() => duplicate.mutate()}><Copy className="size-3.5" /></ToolBtn>
      <ToolBtn label={`${t('common.delete')} ${k.label}`} className="text-danger" onPress={() => void confirmDelete()}><TrashBin className="size-3.5" /></ToolBtn>
    </>
  );
}

/** Kartu "Tambah KPI" di akhir grid (mode edit saja). */
export function AddKpiTile({ onPress }: { onPress: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onPress}
      className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl bg-default/50 card-pad text-sm text-muted transition-colors hover:bg-accent/10 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent lg:col-span-4">
      <Plus className="size-5" aria-hidden />
      <span className="font-medium">{t('kpi.add')}</span>
      <span className="max-w-56 text-center text-xs">{t('kpi.addHint')}</span>
    </button>
  );
}
