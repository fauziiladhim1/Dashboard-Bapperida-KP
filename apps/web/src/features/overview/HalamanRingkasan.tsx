import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AddKpiTile, KpiActions, KpiTile } from './KpiKustom';
import { KpiDialog } from './DialogKpi';
import { HazardExposure } from './Wawasan';
import { arrange, Board, useLayout, withSpan, type BoardEntry } from './TataLetak';
import { Loading } from '@/components/common/Memuat';
import { retryOf, useStats } from './DataStatistik';
import { useCallback, useMemo, useState } from 'react';
import { ArrowRight, Bulb, ChartLine, Database, Persons, TriangleExclamation } from '@gravity-ui/icons';
import { Button, buttonVariants } from '@heroui/react';
import { Link, useSearchParams } from 'react-router';
import { KecamatanSelect } from '@/components/common/PilihKecamatan';
import { PageHeader } from '@/components/common/KepalaHalaman';
import { Panel } from '@/components/common/Panel';
import { YearNote, YearRange, YearSelect } from '@/components/common/PilihRentangTahun';
import { canEdit, useMe } from '@/hooks/Autentikasi';
import { endpoints } from '@/lib/Api';
import { fmt, fmtCompact, fmtDate, fmtLongDate, greetingKey, pct } from '@/lib/Format';
import { usePrefs } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';
import { DICT, type Key } from '@/lib/Terjemahan';
import { fill, type Slot, type TextSlot } from '@/components/common/GayaKartu';
import { latestVersions, patchParams, useYear, useYearRange, yearGaps } from '@/lib/RentangTahun';
import { classLabel, colorOf } from '@/lib/GayaLayer';
import type { CustomKpi, CustomKpiInput, Layer, LayoutCard, StatRow } from '@/lib/Tipe';
import { FilterChip } from '@/components/common/ChipSaring';
import { Breakdown, LEGEND_BOX, LEGEND_TITLE, MiniDonut, pickChart, haLabel, LAND_TOP, LandCover, HazardCard, incomparableYears, PolaRuang, HeroKpi, Kpi, MiniMap, RankBars, ROAD_PARTS, RoadOverview, Spark, sum, TimeSeries } from './Widget';
import { ArrowRotateLeft, ArrowUturnCcwLeft, ArrowUturnCwRight, Check, Droplet, Pencil, Wrench } from '@gravity-ui/icons';
import { Tip } from '@/components/common/Petunjuk';
import { useUndoKeys } from '@/lib/Riwayat';

/** Komposisi satu keseluruhan (jenis lampu, jenis fasilitas): bentuk grafik dipilih dari data (donut bila kategori sedikit). */
/** Label topik grafik Tren (sama dengan dropdown "Analisis" di kartu). */
const TOPIC_LABEL = { kemiskinan: 'ov.topicPoverty', wilayah: 'ov.topicPovertyArea', jalan: 'ov.topicRoad', pju: 'ov.topicPju',
  pjuTotal: 'ov.topicPjuTotal', pjuWatt: 'ov.topicPjuWatt', layer: 'ov.topicLayer' } as const;

const Composition = (p: Parameters<typeof Breakdown>[0]) =>
  pickChart(p.items.map((i) => i.key)) === 'donut' ? <MiniDonut {...p} /> : <Breakdown {...p} />;

export default function OverviewPage() {
  const { data: me } = useMe();
  const { t, lang } = usePrefs();
  const now = new Date();
  const [params, setParams] = useSearchParams();
  const kec = params.get('kec') ?? undefined;
  // Dua kontrol waktu, scope terpisah: `tahun` (global, URL) untuk KPI, peta, inventaris, komposisi;
  // `range` (lokal) hanya untuk grafik tren. Mengubah salah satu tidak mengubah yang lain.
  const { years, tahun, set: setTahun } = useYear();
  const range = useYearRange();
  const allLayers = useQuery({ queryKey: ['layers'], queryFn: endpoints.layers });
  const all = useMemo(() => allLayers.data ?? [], [allLayers.data]);
  const layers = useMemo(() => latestVersions(all, tahun), [all, tahun]);
  const bySlug = (slug: string) => layers.find((l) => l.slug === slug);
  const on = (slug: string) => !!bySlug(slug);
  const pjuQ = useStats('pju', kec, on('pju'));
  // Kecamatan tanpa titik (mis. data PJU Dishub baru mencakup Wates & Pengasih): "—" diberi keterangan, bukan dibiarkan seperti galat.
  const noneIn = (loading: boolean) => (kec && !loading ? t('ov.noneInKec', { name: kec }) : undefined);
  // Ruas SK per kelas kondisi. Kelas dihitung API dari tabel survei (survei terakhir <= tahun global, ambang 20%, join
  // nama ruas; fungsi SQL ruas_props); SHP hanya geometri + nama. Panjang = atribut resmi panjang_km SK, bukan geometri.
  // Tunggu tahun global (dari daftar tahun berdata): tanpa ini kueri tanpa tahun ikut terkirim lalu dibuang, membebani API.
  const jalanQ = useStats('jalan-kabupaten', kec, on('jalan-kabupaten') && tahun !== undefined, { by: 'kondisi', sum: 'panjang_km', tahun });
  // Kelas kondisi yang dimatikan di kartu Kondisi Jalan: ikut menyaring garis ruas di peta mini.
  const [roadHidden, setRoadHidden] = useState<string[]>([]);
  // Mode "Edit ringkasan" (editor): kelola KPI kustom di tempat. Di luar mode ini Ringkasan hanya tampilan baca.
  const [editing, setEditing] = useState(false);
  // Tata letak kartu (urutan, lebar, tersembunyi) dari DB; resep KPI kustom dari tabel `kpi`.
  const layout = useLayout();
  const kpiQ = useQuery({ queryKey: ['kpi'], queryFn: endpoints.kpis });
  const kpis = kpiQ.data ?? [];
  const boardReady = layout.ready && !kpiQ.isPending;
  // `replaces`: kartu bawaan yang isinya diubah; disimpan sebagai KPI kustom di posisinya, kartu bawaan disembunyikan.
  const [kpiDialog, setKpiDialog] = useState<{ kpi?: CustomKpi; template?: CustomKpiInput; replaces?: string } | null>(null);
  // Ctrl+Z / Ctrl+Y di mode edit = urungkan/ulangi tata letak (builder KPI punya riwayatnya sendiri saat terbuka).
  useUndoKeys(editing && !kpiDialog, layout.undo, layout.redo);
  // Tinggi kartu KPI sebaris (Kondisi jalan; satu baris grid = satu tinggi): jadi tinggi minimum kartu Tutupan lahan
  // yang berada di baris sendiri, agar ukurannya serupa dengan KPI lain di semua lebar layar.
  const [kpiH, setKpiH] = useState(0);
  // React 19: ref callback yang mengembalikan cleanup tidak dipanggil ulang dengan null saat lepas.
  const kpiRow = useCallback((el: HTMLDivElement) => {
    const ro = new ResizeObserver(() => setKpiH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mapHidden = useMemo(() => ({ 'jalan-kabupaten': roadHidden }), [roadHidden]);
  const bahayaQ = useStats('potensi-bencana', kec, on('potensi-bencana'), { by: 'jenis_bahaya', where: 'kelas', eq: 'Tinggi' });
  // Tanggal ambil InaRISK sebenarnya (atribut fitur), bukan `updatedAt` layer yang ikut naik saat gaya/field layer diubah.
  const ambilQ = useStats('potensi-bencana', undefined, on('potensi-bencana'), { by: 'tanggal_ambil' });
  const batasQ = useStats('batas-administrasi', kec, on('batas-administrasi'), { by: 'kecamatan' });
  // Luas rencana pola ruang per kelas (treemap); layer statis, ikut filter kecamatan.
  const polaQ = useStats('penggunaan-lahan', kec, on('penggunaan-lahan'), { by: bySlug('penggunaan-lahan')?.style.classField ?? 'pola_ruang' });
  // Tutupan lahan aktual (RBI, SHP Audit 2024) per kelas: total luas + komposisi; bukan rencana pola ruang.
  const tutupanQ = useStats('tutupan-lahan', kec, on('tutupan-lahan'), { by: bySlug('tutupan-lahan')?.style.classField ?? 'kelas' });
  // Standar Pelayanan Minimal: fasilitas pendidikan + kesehatan dari utilitas umum.
  const utilQ = useStats('utilitas-umum', kec, on('utilitas-umum'), { by: 'jenis' });
  const [pju, jalan] = [pjuQ.data, jalanQ.data];
  // Rincian KPI: kelas terbanyak dulu. Kawasan wisata tanpa nama dilewati (label kosong).
  // Baris statistik hanya ada bila layernya ada (useStats `enabled`), jadi `layer!` aman.
  const top = (rows: StatRow[] | undefined, layer: Layer | undefined, named = false, by: 'count' | 'areaHa' = 'count') =>
    [...(rows ?? [])].filter((r) => !named || r.key).sort((a, b) => b[by] - a[by])
      .map((r) => ({ key: r.key ?? '', label: r.key ? classLabel(layer!.style, r.key) : t('ov.noClass'), value: r[by], color: colorOf(layer!.style, r.key) }));
  // KPI tutupan lahan: total luas semua kelas (kelas kosong ikut total).
  const tutupan = tutupanQ.data;
  const tutupanTotal = sum(tutupan, 'areaHa');
  const tutupanLayer = bySlug('tutupan-lahan');
  const tutupanKelas = (tutupan ?? []).filter((r) => r.key && r.areaHa > 0).length;
  // Pola ruang: kelas terluas = isian bawaan keterangan angka utama (template bisa diedit).
  const polaTop = [...(polaQ.data ?? [])].filter((r) => r.key && r.areaHa > 0).sort((a, b) => b.areaHa - a.areaHa)[0];
  const polaTotal = sum(polaQ.data, 'areaHa');
  const util = utilQ.data;
  // Utilitas umum: semua jenis fasilitas; rincian = 3 jenis terbanyak (urutan & warna dari `top`, sama dengan PJU).
  /** Tautan kartu KPI: Peta dengan layer KPI menyala, tahun global ikut. */
  const peta = (slug: string) => `/peta?layer=${slug}${tahun ? `&tahun=${tahun}` : ''}`;
  const ruas = useQuery({ queryKey: ['ruas-jalan', kec, tahun], queryFn: () => endpoints.ruasJalan(kec, undefined, tahun), placeholderData: keepPreviousData, enabled: tahun !== undefined });
  const series = useQuery({ queryKey: ['timeseries', kec], queryFn: () => endpoints.timeseries(kec), placeholderData: keepPreviousData });

  const points = (series.data ?? []).filter((p) => range.inRange(p.tahun));
  // KPI kemiskinan: data terakhir <= tahun global, dibanding data tahun sebelumnya.
  const poor = (series.data ?? []).filter((p) => p.miskin > 0 && tahun !== undefined && p.tahun <= tahun);
  // Tahun yang menyimpang jauh (kemiskinan 2024: total ±1/7 tahun lain, perlu dicek ke sumber) tetap di sparkline, tapi tidak jadi pembanding delta.
  const poorOdd = incomparableYears(poor.map((p) => ({ tahun: p.tahun, v: p.miskin })));
  const poorCmp = poor.filter((p) => !poorOdd.has(p.tahun));
  const poorLast = poorCmp.at(-1);
  const poorFirst = poorCmp.at(-2);
  const poorDelta = poorLast && poorFirst ? poorLast.miskin - poorFirst.miskin : null;
  // Wilayah dengan penduduk miskin terbanyak di tahun data itu: kecamatan (kabupaten) atau kalurahan (kecamatan terpilih).
  const poorWhere = useStats('penduduk-miskin', kec, on('penduduk-miskin') && !!poorLast,
    { by: kec ? 'kalurahan' : 'kecamatan', sum: 'jumlah', where: 'tahun', eq: String(poorLast?.tahun ?? '') });
  // Merah peringatan (`--danger`, sama dengan angka merah kartu) memudar per peringkat (1 = penuh). 5 wilayah teratas
  // (kecamatan, atau kalurahan bila kecamatan dipilih): satu warna per peringkat.
  const DANGER_STEPS = [100, 80, 60, 45, 30].map((p) => `color-mix(in srgb, var(--danger) ${p}%, transparent)`);
  const poorRank = [...(poorWhere.data ?? [])].filter((r) => r.key && r.value).sort((a, b) => b.value! - a.value!).slice(0, 5)
    .map((r, i) => ({ key: r.key!, label: r.key!, value: r.value!, color: DANGER_STEPS[i]! }));
  // Ringkasan sebaran (basis = jumlah semua wilayah tahun itu, sama dengan porsi tiap baris).
  const whereRows = (poorWhere.data ?? []).filter((r) => r.key && r.value);
  const whereTotal = whereRows.reduce((s, r) => s + r.value!, 0);
  const mapLink = `/peta${tahun ? `?tahun=${tahun}` : ''}`;

  // Baris survei (data terakhir <= tahun global) yang namanya tak cocok dengan ruas SK: hanya jumlahnya di kartu jalan.
  const ruasYear = Math.max(...(ruas.data ?? []).map((r) => r.tahun));

  // KPI jalan: angka utama = km rusak berat, kemantapan (% panjang Baik + Sedang, indikator PUPR) di keterangan; keduanya
  // langsung dari km per kondisi tabel survei (audit D3). Tanpa reklasifikasi ruas berambang 20% (audit D4); ambang itu
  // hanya untuk warna ruas di peta & rincian kelas. Pembanding = km rusak berat survei sebelumnya.
  const prevSurvey = Math.max(...(ruas.data ?? []).map((r) => r.tahun).filter((y) => y < ruasYear));
  const mantapOf = (year: number) => {
    const rows = (ruas.data ?? []).filter((r) => r.tahun === year);
    const km = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
    const total = km((r) => r.baik + r.sedang + r.rusakRingan + r.rusakBerat);
    return total ? { pct: (100 * km((r) => r.baik + r.sedang)) / total, total, rusakBerat: km((r) => r.rusakBerat) } : null;
  };
  const mantap = mantapOf(ruasYear);
  const mantapPrev = mantapOf(prevSurvey);
  const km1 = (n: number) => Math.round(n * 10) / 10;
  const roadDiff = mantap && mantapPrev ? km1(mantap.rusakBerat - mantapPrev.rusakBerat) : null;
  const roadSurveyed = sum(jalan, 'count') - sum(jalan, 'count', 'Belum Disurvei');

  // Pembanding tahunan layer bertahun (mis. PJU 2025 → 2026) dari deret `layers` timeseries; kunci = nama tanpa tahun
  // (sama dengan SQL timeseries). Layer statis: tanpa pembanding, bukan angka karangan.
  const layerDelta = (slug: string) => {
    const l = bySlug(slug);
    if (!l?.year) return undefined;
    const k = l.name.replace(/\s*\d{4}$/, '');
    const pts = (series.data ?? []).filter((p) => p.layers?.[k] && p.tahun <= l.year!);
    const [prev, cur] = [pts.at(-2), pts.at(-1)];
    if (!prev || cur?.tahun !== l.year) return undefined;
    const d = cur.layers![k]! - prev.layers![k]!;
    return d ? { d, tahun: prev.tahun } : undefined;
  };
  const pjuDelta = layerDelta('pju');
  const signedN = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`;

  // Baris angka kartu bisa diedit seperti teks Tableau: template dari tata letak (atau bawaan i18n), `{field}` = angka
  // terkini. Field yang dipakai dicatat per kartu untuk ditawarkan di dialog Tampilan kartu.
  const slots: Record<string, Partial<Record<Slot, TextSlot>>> = {};
  const tx = (card: string, slot: Slot, key: Key, vars: TextSlot['vars'] = {}) => {
    (slots[card] ??= {})[slot] = { def: DICT[lang][key], vars };
    return fill(layout.cards.find((c) => c.key === card)?.[slot] || DICT[lang][key], vars);
  };

  // Keterangan bawah bawaan sebagai teks (bukan JSX): tampil di kartu dan langsung jadi isi kolomnya di dialog edit.
  const roadFoot = t('ov.roadClassNote');
  const hazardLayer = bySlug('potensi-bencana');
  // Tanggal ambil = atribut `tanggal_ambil` terbaru; data unggahan (tanpa atribut itu) memakai tanggal ubah layer.
  const takenOn = ambilQ.data?.map((r) => r.key).filter(Boolean).sort().at(-1) ?? hazardLayer?.updatedAt;
  const hazardFoot = hazardLayer?.sumber
    ? `${t('ov.hazardNote')} ${t('map.source')} ${hazardLayer.sumber}, ${t('ov.takenOn', { date: fmtDate(takenOn!) })}.` : undefined; // layer ada = updatedAt ada
  // Sumber zona & tanggal ambil sama dengan kartu bahaya: angka keterpaparan dihitung dari salinan zona yang sama.
  const exposureFoot = `${t('ins.exposureNote')}${hazardLayer?.sumber ? ` ${t('map.source')} ${hazardLayer.sumber}, ${t('ov.takenOn', { date: fmtDate(takenOn!) })}.` : ''}`;
  // Kartu Ringkasan; juga dipakai builder KPI untuk menyimpan lebar kartu (urutan tata letak lengkap).
  const entries: BoardEntry[] = [
    { key: 'hero', label: t('ov.poor'), span: 12, node: (
      <HeroKpi caption={poorOdd.size ? `${tx('hero', 'caption', 'ov.poorTrend')} (${t('ov.incomparableShort', { tahun: [...poorOdd].join(', ') })})` : tx('hero', 'caption', 'ov.poorTrend')} icon={Persons}
        extra={poorRank.length > 0 && (
          <div className={LEGEND_BOX}>
            <p className={LEGEND_TITLE}>{tx('hero', 'legend', kec ? 'ov.poorTopKal' : 'ov.poorTopKec', { tahun: poorLast!.tahun })}</p>
            {/* Batang relatif wilayah terbanyak; angka = jiwa, porsi dari total muncul saat diarahkan. */}
            <RankBars items={poorRank} format={fmt} highlight={poorRank[0]!.key}
              detail={(i) => t('ov.poorShare', { pct: pct(i.value, whereTotal) })} />
          </div>
        )}
        label={t('ov.poor')} value={poorLast?.miskin ?? null} format={(n) => t('ov.people', { n: fmt(n) })}
        loading={series.isPending} extraLoading={poorWhere.loading}
        delta={poorDelta !== null ? { text: tx('hero', 'delta', 'ov.kpiPoorDelta', { delta: `${poorDelta > 0 ? '+' : ''}${fmt(poorDelta)}`, pct: `${poorDelta > 0 ? '+' : ''}${pct(poorDelta, poorFirst!.miskin)}%`, tahun: poorFirst!.tahun }), up: poorDelta > 0, bad: poorDelta > 0 } : undefined}
        sub={poorDelta === null ? tx('hero', 'sub', 'ov.kpiPoorSub') : undefined} to={peta('penduduk-miskin')}>
        <Spark points={poor.map((p) => ({ label: `${p.tahun}${poorOdd.has(p.tahun) ? '*' : ''}`, value: p.miskin, x: p.tahun }))} className="min-h-28 flex-1" labels={fmtCompact} />
        {poorLast && tahun !== undefined && poorLast.tahun !== tahun && <YearNote tahun={tahun} year={poorLast.tahun} />}
      </HeroKpi>
    ) },
    { key: 'road', label: t('ov.kpiRoad'), span: 4, foot: roadFoot, node: (
      <div ref={kpiRow} className="h-full">
      {/* Nilai dalam per-10 km: AnimatedNumber membulatkan ke bilangan bulat, desimal km dikembalikan di format. */}
      <Kpi tone="bad" icon={TriangleExclamation} label={t('ov.kpiRoad')} value={mantap && Math.round(mantap.rusakBerat * 10)} format={(n) => t('ov.kmBad', { km: fmt(n / 10) })}
          loading={allLayers.isPending || series.isPending || jalanQ.loading || ruas.isLoading} to={peta('jalan-kabupaten')} foot={false}
          sub={mantap && jalan ? tx('road', 'sub', 'ov.kpiRoadSub', { pct: fmt(Math.round(mantap.pct)), surveyKm: fmt(Math.round(mantap.total)), n: fmt(roadSurveyed), total: fmt(sum(jalan, 'count')), tahun: ruasYear }) : undefined}
          delta={roadDiff ? { text: tx('road', 'delta', 'ov.kpiYoY', { delta: `${signedN(roadDiff)} km`, tahun: prevSurvey }), up: roadDiff > 0, bad: roadDiff > 0 } : undefined}>
          {/* Rincian per kelas (termasuk belum disurvei, porsi dari seluruh ruas SK); klik kelas = saring peta mini. */}
          <RoadOverview network={jalan} layer={bySlug('jalan-kabupaten')} foot={roadFoot} hiddenKelas={roadHidden} onHiddenKelas={setRoadHidden} />
        </Kpi>
      </div>
    ) },
    { key: 'pju', label: t('ov.kpiPju'), span: 4, node: (
      <Kpi icon={Bulb} label={t('ov.kpiPju')} value={pju ? sum(pju, 'count') : null} format={(n) => t('ov.points', { n: fmt(n) })}
          loading={allLayers.isPending || pjuQ.loading} to={peta('pju')}
          delta={pjuDelta && { text: tx('pju', 'delta', 'ov.kpiYoY', { delta: signedN(pjuDelta.d), tahun: pjuDelta.tahun }), up: pjuDelta.d > 0, bad: pjuDelta.d < 0 }}
          // Baris keterangan diisi (setara "6 jenis fasilitas" di Utilitas), bukan baris kosong di bawah angka.
          sub={pju ? tx('pju', 'sub', 'ov.kpiPjuSub', { n: fmt(pju.filter((r) => r.key && r.count > 0).length) }) : undefined} empty={noneIn(pjuQ.loading)}>
          <Composition items={top(pju, bySlug('pju'))} total={sum(pju, 'count')} />
        </Kpi>
    ) },
    { key: 'util', label: t('ov.kpiSpm'), span: 4, node: (
      <Kpi icon={Wrench} label={t('ov.kpiSpm')} value={util ? sum(util, 'count') : null}
          format={(n) => t('ov.facilities', { n: fmt(n) })} loading={allLayers.isPending || utilQ.loading} to={peta('utilitas-umum')}
          sub={util ? tx('util', 'sub', 'ov.kpiUtilSub', { n: fmt(util.filter((r) => r.key && r.count > 0).length) }) : undefined} empty={noneIn(utilQ.loading)}>
          <Composition items={top(util, bySlug('utilitas-umum'), true)} total={sum(util, 'count')} />
        </Kpi>
    ) },
    // KPI kustom (resep dari dashboard, tanpa kode).
    ...kpis.map((k): BoardEntry => ({ key: `kpi:${k.id}`, label: k.label, span: 4,
      node: <KpiTile k={k} all={all} layers={layers} kecamatan={kec} tahun={tahun} to={peta} />,
      actions: <KpiActions k={k} />, onRecipe: () => setKpiDialog({ kpi: k }) })),
    { key: 'tutupan', label: t('ov.kpiSawah'), span: 12, node: (
      // `min-height` (bukan `height`): isi yang lebih tinggi (mis. ponsel) tetap memanjangkan kartu.
      <div className="flex h-full flex-col [&>*]:flex-1" style={{ minHeight: kpiH || undefined }}>
      <Kpi wide bare icon={Droplet} label={t('ov.kpiSawah')} value={tutupan ? Math.round(tutupanTotal) : null} format={haLabel}
          loading={allLayers.isPending || tutupanQ.loading} to={peta('tutupan-lahan')}>
          <LandCover parts={top(tutupan, tutupanLayer, false, 'areaHa')} total={tutupanTotal}
            head={tutupanLayer?.fields.find((f) => f.key === tutupanLayer.style.classField)?.label ?? t('ov.kpiSawah')}
            sub={tx('tutupan', 'sub', 'ov.kpiLandSub', { n: fmt(tutupanKelas), top: fmt(Math.min(LAND_TOP, tutupanKelas)), total: haLabel(Math.round(tutupanTotal)) })} />
        </Kpi>
      </div>
    ) },
    // Peta + potensi bencana berdampingan; tombol kelas di KPI Kondisi jalan menyaring peta ini.
    { key: 'minimap', label: t('ov.mapTitle'), span: 7, node: <MiniMap layers={layers} kecamatan={kec} gaps={yearGaps(all, tahun)} tahun={tahun} hidden={mapHidden} /> },
    { key: 'hazard', label: t('ov.hazard'), span: 5, foot: hazardFoot, node: (
      <HazardCard rows={bahayaQ.data ?? []} totalHa={sum(batasQ.data, 'areaHa')}
        loading={allLayers.isPending || bahayaQ.loading} retry={bahayaQ.retry} foot={hazardFoot} />
    ) },
    // Analisis untuk keputusan: fasilitas, jalan, dan permukiman yang terpapar zona bahaya tinggi.
    { key: 'exposure', label: t('ins.exposure'), span: 12, foot: exposureFoot,
      choices: [{ field: 'arrange', label: t('style.arrange'), items: (['auto', 'stack', 'panorama'] as const).map((id) => ({ id, label: t(`ins.arr.${id}`) })) }], node: <HazardExposure kecamatan={kec} legend={tx('exposure', 'legend', 'ins.byHazard')} foot={exposureFoot} /> },
    // Tren selebar penuh (sumbu waktu butuh lebar).
    { key: 'trend', label: t('ov.trend'), span: 12, choices: [
      // Data grafik: topik bawaan (kosong = topik dengan tahun berdata terbanyak); topik tanpa data kembali ke bawaan.
      { field: 'topic', label: t('ov.analysis'), items: [{ id: '', label: t('trend.auto') },
        ...(['kemiskinan', 'wilayah', 'jalan', 'pju', 'pjuTotal', 'pjuWatt', 'layer'] as const).map((id) => ({ id, label: t(TOPIC_LABEL[id]) }))] },
      { field: 'arrange', label: t('style.arrange'), items: (['auto', 'stack', 'panorama'] as const).map((id) => ({ id, label: t(`trend.arr.${id}`) })) },
    ], node: (
      <Panel icon={ChartLine} title={t('ov.trend')} className="h-full"
        action={<YearRange years={range.years} dari={range.dari} sampai={range.sampai} onChange={range.set} onReset={range.reset} isFull={range.isFull} className="w-full sm:w-auto" />}>
        <TimeSeries points={points} loading={series.isPending} retry={retryOf(series)}
          onTopic={editing ? (topic) => layout.save(arrange(layout.cards, entries).map((c) => (c.key === 'trend' ? { ...c, topic } : c))) : undefined} />
      </Panel>
    ) },
    // Pola ruang selebar penuh (treemap butuh lebar).
    { key: 'pola', label: t('ov.pola'), span: 12, node: <PolaRuang parts={top(polaQ.data, bySlug('penggunaan-lahan'), false, 'areaHa')} loading={allLayers.isPending || polaQ.loading} retry={polaQ.retry}
      sub={tx('pola', 'sub', 'ov.polaKpiSub', { kelas: polaTop?.key ? classLabel(bySlug('penggunaan-lahan')!.style, polaTop.key) : '…', pct: polaTop ? pct(polaTop.areaHa, polaTotal) : '…', total: haLabel(Math.round(polaTotal)) })} /> },
  ];

  // Kartu bawaan yang setara satu resep KPI (jumlah/luas per kelas): pensil membuka builder dengan resep itu.
  const recipe = (slug: string, label: string, p: Partial<CustomKpiInput>): CustomKpiInput => ({
    label, layerSlug: slug, measure: 'count', sumField: null, byField: bySlug(slug)?.style.classField ?? null, by2Field: null, chart2: 'line', whereField: null, whereEq: null,
    unit: null, warn: false, chart: 'auto', sort: 'desc', topN: null, ...p,
  });
  const templates: Record<string, CustomKpiInput> = {
    pju: recipe('pju', t('ov.kpiPju'), { unit: t('ov.points', { n: '' }).trim() }),
    util: recipe('utilitas-umum', t('ov.kpiSpm'), { byField: 'jenis', unit: t('ov.facilities', { n: '' }).trim() }),
    // Tabel kelas terluas (5 teratas + Lainnya + Total), sama dengan kartu bawaannya.
    tutupan: recipe('tutupan-lahan', t('ov.kpiSawah'), { measure: 'area_ha', chart: 'table', topN: LAND_TOP }),
    // Kartu berperhitungan khusus: resep terdekat dari atribut layer (angkanya bisa berbeda, lihat catatan di builder).
    // Format dua grafik seperti kartu aslinya: wilayah terbanyak di tahun global (batang) + deret per tahun (garis).
    hero: recipe('penduduk-miskin', t('ov.poor'), { measure: 'sum', sumField: 'jumlah', byField: kec ? 'kalurahan' : 'kecamatan', chart: 'bar', topN: 5, by2Field: 'tahun', chart2: 'line', unit: t('ov.people', { n: '' }).trim(), warn: true }),
    road: recipe('jalan-kabupaten', t('ov.kpiRoad'), { measure: 'sum', sumField: 'panjang_km', byField: 'kondisi', unit: 'km', warn: true }),
    hazard: recipe('potensi-bencana', t('ov.hazard'), { measure: 'area_ha', byField: 'jenis_bahaya', whereField: 'kelas', whereEq: 'Tinggi', chart: 'bar', warn: true }),
    // Treemap seperti kartu Pola Ruang bawaannya.
    pola: recipe('penggunaan-lahan', t('ov.pola'), { measure: 'area_ha', chart: 'treemap', topN: LAND_TOP }),
  };
  // Judul legenda KPI kustom bisa diganti dari Tampilan kartu; field `{by}` = nama rincian.
  for (const k of kpis) if (k.byField) {
    slots[`kpi:${k.id}`] = { legend: {
      def: DICT[lang][k.sort === 'asc' ? 'kpi.bottom' : k.sort === 'label' ? 'kpi.per' : 'kpi.top'],
      vars: { by: all.find((l) => l.slug === k.layerSlug)?.fields.find((f) => f.key === k.byField)?.label ?? k.byField } } };
    // Templat Donut + Tabel / Grafik Penuh: keterangan sama dengan kartu bawaannya, bisa diedit. Nilai field dihitung
    // di kartu; di dialog cukup nama field-nya.
    const arr = layout.cards.find((c) => c.key === `kpi:${k.id}`)?.arrange;
    if (arr === 'donut' || arr === 'panorama') slots[`kpi:${k.id}`]!.sub = {
      def: DICT[lang][arr === 'donut' ? 'ov.kpiLandSub' : 'ov.polaKpiSub'],
      vars: { n: t('kpi.var.n'), top: k.topN ?? LAND_TOP, total: t('kpi.var.total'), kelas: t('kpi.var.kelas'), pct: t('kpi.var.pct') } };
  }
  // Kartu bahaya menghitung barisnya sendiri (jenis terpilih); field contoh = jenis dengan luas terbesar.
  const topHazard = [...(bahayaQ.data ?? [])].sort((a, b) => b.areaHa - a.areaHa)[0];
  slots.hazard = { sub: { def: DICT[lang]['ov.hazardKpiSub'], vars: {
    jenis: topHazard?.key ? classLabel(bySlug('potensi-bencana')!.style, topHazard.key) : '…',
    pct: topHazard ? `${pct(topHazard.areaHa, sum(batasQ.data, 'areaHa'))}%` : '…' } } };
  const cardsNow = arrange(layout.cards, entries);
  for (const e of entries) {
    e.texts = slots[e.key];
    const tpl = templates[e.key];
    // Kartu bawaan yang sudah diganti KPI kustom (tersembunyi) tidak ditawarkan lagi, agar tak terbentuk salinan kedua.
    if (tpl && on(tpl.layerSlug) && !cardsNow.find((c) => c.key === e.key)?.hidden) e.onRecipe = () => setKpiDialog({ template: tpl, replaces: e.key });
  }
  const dialogKey = kpiDialog?.kpi ? `kpi:${kpiDialog.kpi.id}` : kpiDialog?.replaces;
  const dialogSpan = cardsNow.find((c) => c.key === dialogKey)?.span ?? 4;
  /** Lebar dari builder = lebar kartu di grid. Pengganti kartu bawaan menempati posisinya; KPI baru lainnya setelah KPI kustom terakhir. */
  const dialogCard = cardsNow.find((c) => c.key === dialogKey);
  // Template kartu bawaan dibuka dengan tata letak yang meniru kartu aslinya (bila belum diatur sendiri).
  const TPL_ARRANGE: Record<string, NonNullable<LayoutCard['arrange']>> = { hero: 'hero', tutupan: 'donut', pola: 'panorama' };
  const dialogArrange = dialogCard?.arrange ?? (kpiDialog?.replaces ? TPL_ARRANGE[kpiDialog.replaces] : undefined);
  /** Ukuran & penempatan dari builder = tata letak kartu. Pengganti kartu bawaan menempati posisinya. */
  const saveKpiCard = (id: number, span: BoardEntry['span'], arrange: NonNullable<LayoutCard['arrange']>) => {
    const key = `kpi:${id}`;
    // KPI baru disisipkan setelah kartu KPI terakhir, jauh dari tombol Tambah KPI di bawah: gulir ke kartunya.
    if (!kpiDialog?.kpi) requestAnimationFrame(() => setTimeout(() => document.getElementById(`card-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100));
    const a = arrange === 'auto' ? undefined : arrange;
    const at = cardsNow.findIndex((c) => c.key === kpiDialog?.replaces);
    // Gaya kartu bawaan (judul, ikon, warna, catatan, keterangan) ikut pindah ke KPI penggantinya.
    if (at >= 0) return layout.save(cardsNow.toSpliced(at, 1, { ...cardsNow[at]!, key, span, hidden: false, arrange: a }, { ...cardsNow[at]!, hidden: true }));
    if (span === dialogSpan && a === dialogArrange) return;
    layout.save(withSpan(cardsNow, key, span).map((c) => (c.key === key ? { ...c, arrange: a } : c)));
  };

  return (
    <>
      <PageHeader
        title={<>{t(greetingKey(now))}, {me?.name.split(' ')[0]}</>}
        subtitle={<time dateTime={now.toISOString().slice(0, 10)}>{fmtLongDate(now)}</time>}
        action={
          // Urutan: filter | aksi sekunder | aksi primer di ujung kanan.
          <div className="flex flex-wrap items-center gap-2">
            <KecamatanSelect value={kec} onChange={(k) => setParams((p) => patchParams(p, { kec: k }), { replace: true })} className="w-full sm:w-56" />
            <YearSelect years={years} value={tahun} onChange={setTahun} />
            <span aria-hidden className="mx-1 hidden h-6 w-px bg-separator sm:block" />
            {canEdit(me) && (
              <Button variant={editing ? 'primary' : 'secondary'} aria-pressed={editing} onPress={() => setEditing((e) => !e)} className="max-sm:flex-1">
                {editing ? <Check className="size-4" /> : <Pencil className="size-4" />} {t(editing ? 'ov.editDone' : 'ov.edit')}
              </Button>
            )}
            {canEdit(me) && (
              <Link to="/data" className={cn(buttonVariants({ variant: 'secondary' }), 'max-sm:flex-1')}>
                <Database className="size-4" /> {t('ov.manageData')}
              </Link>
            )}
            <Link to={mapLink} className={cn(buttonVariants(), 'group max-sm:flex-1')}>
              {t('ov.openMap')} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        }
      />
      {/* Filter silang yang disetel di dalam kartu (kelas jalan) diangkat ke sini: peta mini di atas kartu ikut tersaring. */}
      {roadHidden.length > 0 && (
        <div role="group" aria-label={t('ov.activeFilters')} className="-mt-4 mb-6 flex flex-wrap items-center gap-2">
          {ROAD_PARTS.filter((p) => roadHidden.includes(p.kelas)).map((p) => (
            <FilterChip key={p.kelas} label={t('ov.chipRoadHidden', { kelas: t(`road.${p.key}`) })}
              onRemove={() => setRoadHidden((h) => h.filter((k) => k !== p.kelas))} />
          ))}
          <button type="button" onClick={() => setRoadHidden([])} className="text-xs text-accent hover:underline">{t('common.clearFilters')}</button>
        </div>
      )}

      {/*
        Bento 12 kolom (tata letak acuan "fitness bento"): hero lebar dengan grafik tertanam, lalu jajaran empat KPI, lalu
        peta + kondisi jalan, tren, lalu pola ruang + bahaya. Pola kartu sama: judul, satu angka utama, satu
        baris pembanding, rincian. Merah = arah buruk (miskin naik, jalan rusak, bahaya tinggi); selain itu warna netral.
        KPI mengikuti filter kecamatan + tahun global; `null` = belum ada data, bukan 0.
      */}
      {/*
        Kartu Ringkasan (pola sama: judul, satu angka utama, satu baris pembanding, rincian). Merah = arah buruk (miskin naik,
        jalan rusak, bahaya tinggi). KPI mengikuti filter kecamatan + tahun global; `null` = belum ada data, bukan 0.
        Urutan bawaan: hero, tiga KPI, KPI kustom, tutupan lahan, peta + bahaya, tren, pola ruang. Editor bisa menyusun
        ulang, mengubah lebar, dan menyembunyikan kartu ("Edit ringkasan"); tata letaknya tersimpan di DB (ringkasan_layout).
      */}
      {editing && (
        <div className="-mt-2 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-accent/40 px-6 py-3 text-sm">
          <p className="min-w-0 flex-1 basis-64 text-muted">{t('lay.hint')}</p>
          <div className="flex items-center gap-1">
            <Tip label={t('lay.undo')}>
              <Button isIconOnly size="sm" variant="ghost" aria-label={t('lay.undo')} isDisabled={!layout.canUndo} onPress={layout.undo}><ArrowUturnCcwLeft className="size-4" /></Button>
            </Tip>
            <Tip label={t('lay.redo')}>
              <Button isIconOnly size="sm" variant="ghost" aria-label={t('lay.redo')} isDisabled={!layout.canRedo} onPress={layout.redo}><ArrowUturnCwRight className="size-4" /></Button>
            </Tip>
            <Button size="sm" variant="tertiary" isDisabled={!layout.cards.length} onPress={() => layout.save([])}>
              <ArrowRotateLeft className="size-4" /> {t('lay.reset')}
            </Button>

          </div>
        </div>
      )}
      {/* Kerangka hanya sampai tata letak & resep KPI tiba (tanpa ini kartu bawaan tampil dulu lalu melompat/diganti KPI
          kustom); data tiap kartu tampil begitu tiba, tidak menunggu kartu lain. */}
      {!boardReady ? <Loading /> : <Board editing={editing} cards={layout.cards} onChange={layout.save} tail={<AddKpiTile onPress={() => setKpiDialog({})} />} entries={entries} />}
      {kpiDialog && <KpiDialog kpi={kpiDialog.kpi} template={kpiDialog.template} note={kpiDialog.replaces ? t('kpi.templateNote') : undefined} all={all} layers={layers} kecamatan={kec} tahun={tahun} onClose={() => setKpiDialog(null)}
        span={dialogSpan} arrange={dialogArrange} look={dialogCard} onSaved={saveKpiCard} />}
    </>
  );
}
