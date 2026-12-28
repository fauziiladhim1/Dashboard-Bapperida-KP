import { MapPin, Person } from '@gravity-ui/icons';
import { buttonVariants } from '@heroui/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AnimatedNumber } from '@/components/common/Animasi';
import { Panel } from '@/components/common/Panel';
import { fmt } from '@/lib/Format';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import { classOf, COLOR, KEYS, LABEL, type Lisa, type Masalah, type Prio } from './Perhitungan';
import { dec, FASILITAS, klassenName, lisaName, masalahLabel, pct, round1, showInd, sum } from './KomponenBersama';

// Sel fakta: label, nilai, lalu artinya dalam tinta penuh 500 (bukan abu tipis). Tanpa latar abu: kolom dipisah jarak saja.
const Fact = ({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-2">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="text-lg leading-6 font-medium text-heading">{value}</dd>
    {children && <dd className="text-sm leading-6 font-medium text-heading">{children}</dd>}
  </div>
);

/**
 * Profil satu kalurahan: empat fakta sama tinggi (skor, permasalahan, tipologi, klaster), lalu sumbangan tiap indikator
 * ke skor di samping data layanan dan ruang. Tautan ke Peta dan Ringkasan di kepala kartu.
 */
export default function Profil({ row, rows, n, span, tahun, q, kab, lisa: l, ms, className }: {
  row: Prio; rows: Prio[]; n: number; span: number[]; tahun?: number; q?: number; kab: number; lisa: { c: Lisa; p: number };
  ms: Masalah[]; className?: string;
}) {
  const t = useT();
  const [lo, hi] = [Math.min(...span), Math.max(...span)];
  const qs = `kec=${encodeURIComponent(row.kecamatan)}${tahun ? `&tahun=${tahun}` : ''}`;
  const noData = t('prio.noData');
  return (
    // Kartu standar (Panel): nama kalurahan = judul, peringkat dan kepekaannya = subjudul, tautan di slot aksi kanan.
    <Panel lead icon={Person} title={row.kalurahan} className={className}
      subtitle={<><span>{t('prio.rankOf', { kec: row.kecamatan, rank: row.rank, n })}</span>. <span>{lo === hi ? t('prio.stable', { rank: lo }) : t(hi - lo > 10 ? 'prio.rangeWide' : 'prio.range', { lo, hi })}</span></>}
      action={
        <div className="flex gap-2">
          <Link to={`/peta?${qs}`} className={buttonVariants({ variant: 'secondary', className: 'max-md:flex-1' })}><MapPin className="size-4" />{t('prio.openMap')}</Link>
          <Link to={`/?${qs}`} aria-label={t('prio.open', { name: row.kecamatan })} className={buttonVariants({ variant: 'secondary', className: 'max-md:flex-1' })}>{t('prio.openShort')}</Link>
        </div>
      }>
      {/* Baris 1: empat fakta yang paling bisa ditindaklanjuti, sama tinggi. */}
      <dl className="grid gap-x-8 gap-y-6 border-b border-border pb-6 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex min-w-0 flex-col gap-2">
          <dt className="text-sm text-muted">{t('prio.score')}</dt>
          <dd className="flex items-baseline gap-2">
            <AnimatedNumber value={Math.round(row.skor)} format={String} className="font-heading text-[40px] leading-none font-medium tracking-[-0.03em] text-heading tabular-nums" />
            <span className="text-sm text-muted">/ 100</span>
            <span className="ml-auto text-sm font-medium text-heading tabular-nums">#{row.rank}<span className="font-normal text-muted"> / {n}</span></span>
          </dd>
          <dd aria-hidden className="h-2 overflow-hidden rounded-full bg-default">
            <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(4, row.skor)}%`, background: classOf(row.skor) }} />
          </dd>
        </div>
        <Fact label={t('ms.detail')} value={<span className={ms.length >= 3 ? 'text-danger' : undefined}>{ms.length ? t('ms.nProblems', { n: ms.length }) : t('ms.none')}</span>}>
          {ms.length > 0 && `${ms.map((m) => t(masalahLabel(m))).join(', ')}.`}
        </Fact>
        <Fact label={t('prio.typology')} value={q ? klassenName(t, q) : noData}>
          {q && <>{t(`prio.ka${q}` as TKey)} </>}
          <span className="font-normal">{row.tren ? t('prio.trend', { a: fmt(row.tren.a), dari: row.tren.dari, b: fmt(row.tren.b), ke: row.tren.ke, pct: pct(row.tren.pct), kab: pct(kab) }) : t('prio.noTrend')}</span>
        </Fact>
        {/* p semu untuk analis lewat tooltip; teks utama = arti dan tindak lanjut. */}
        <Fact label={t('prio.cluster')} value={<span title={`p = ${dec(l.p, 3)}`}>{lisaName(t, l.c)}</span>}>{t(`ms.sp.${l.c}` as TKey)}</Fact>
      </dl>

      {/* Baris 2: sumbangan indikator ke skor | data layanan dan ruang (tidak ikut skor). */}
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 [&>*]:min-w-0">
      <section className="flex flex-col gap-4 lg:col-span-7">
        <h3 className="section-title">{t('prio.indSkor')}</h3>
        <dl className="flex flex-col gap-4">
          {KEYS.map((k) => {
            const vs = rows.flatMap((r) => (r[k] ? [r[k].v] : []));
            const ns = rows.flatMap((r) => (r[k] ? [r[k].n] : []));
            const avgN = ns.length ? sum(ns) / ns.length : 0;
            const v = row[k];
            return (
              // Satu indikator = 3 baris rapat: nama + nilai, batang posisi, rata-rata + poin skor.
              <div key={k} className="flex flex-col gap-1.5">
                <dt className="flex items-baseline justify-between gap-3 text-sm text-heading">
                  <span>{t(LABEL[k])}</span>
                  <span className="font-medium tabular-nums">
                    {v ? showInd(k, v.v) : <span className="font-normal text-muted">{noData}</span>}
                    {k === 'bahaya' && v && <span className="ml-1 font-normal text-muted">{t('prio.hazardUnit')}</span>}
                    {v?.tahun !== undefined && <span className="ml-1 font-normal text-muted">({v.tahun})</span>}
                  </span>
                </dt>
                {/* Batang = posisi kalurahan di antara nilai terendah–tertinggi (0–1); garis tegak = rata-rata kalurahan. */}
                <dd aria-hidden className="relative h-2 rounded-full bg-default">
                  <span className="block h-full rounded-full" style={{ width: `${(v?.n ?? 0) * 100}%`, background: COLOR[k] }} />
                  <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-heading/70" style={{ left: `calc(${avgN * 100}% - 1px)` }} />
                </dd>
                <dd className="flex justify-between gap-3 text-sm text-muted tabular-nums">
                  <span>{vs.length > 0 ? t('prio.avg', { avg: showInd(k, sum(vs) / vs.length) }) : ''}</span>
                  <span className="font-medium text-heading">{t('prio.pts', { pts: round1(row.pts[k]) })}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="flex flex-col gap-3 lg:col-span-5">
        <h3 className="section-title">{t('prio.profile')}</h3>
        {/* Daftar label–nilai satu kolom, setinggi kolom indikator di sebelahnya; nol diredupkan agar yang berisi menonjol. */}
        <dl className="flex flex-col text-sm [&>div:not(:last-child)]:border-b [&>div]:border-border">
          {([
            ['prio.ruang', row.ruang === null ? noData : `${round1(row.ruang)}%`],
            ['prio.school', row.sekolah === null ? noData : `${round1(row.sekolah)} km`],
            ['prio.settle', `${round1(row.permukimanHa)} ha`],
            ['prio.slum', row.kumuhHa > 0 ? `${round1(row.kumuhHa)} ha` : '0'],
            ...FASILITAS.map((k) => [`prio.f.${k}`, fmt(row.fasilitas[k] ?? 0)] as const),
          ] as const).map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-heading">{t(k as TKey)}</dt>
              <dd className={`font-medium tabular-nums ${v === '0' ? 'text-subtle' : 'text-heading'}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      </div>
    </Panel>
  );
}
