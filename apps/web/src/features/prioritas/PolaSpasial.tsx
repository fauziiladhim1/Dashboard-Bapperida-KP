import { ChartLine, CirclesConcentric } from '@gravity-ui/icons';
import { Table } from '@heroui/react';
import { Panel } from '@/components/common/Panel';
import { fmt } from '@/lib/Format';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import type { ReactNode } from 'react';
import { KLASSEN_COLOR, LISA_COLOR, LISAS, type klassen, type Lisa, type Moran, type Prio } from './Perhitungan';
import { col, dec, klassenName, linkBtn, lisaName, modeKec, noCell, noCol, pct, PrioTable, Tag } from './KomponenBersama';

/**
 * Pola spasial: tipologi Klassen kemiskinan (tingkat × laju) dan klaster LISA skor, ditambah apakah jiwa miskin mengelompok
 * (Moran's I global, dihitung di Web Worker bersama LISA). Semua dihitung dari data saat ini.
 */
export default function PolaSpasial({ rows, kl, li, mo, sel, onPick, onShow }: {
  rows: Prio[]; kl: ReturnType<typeof klassen>; li: globalThis.Map<string, { c: Lisa }>; mo: Moran; sel: string; onPick: (k: string) => void;
  onShow: (v: 'klassen' | 'lisa') => void;
}) {
  const t = useT();
  const hh = rows.filter((r) => li.get(r.kalurahan)!.c === 'HH');
  const clustered = !!mo && mo.p <= 0.05 && mo.I > mo.e;
  return (
    <>
      <KlassenChart kl={kl} rows={rows} sel={sel} onPick={onPick} onShow={() => onShow('klassen')} />
      <Groups title={t('prio.cluster')} onPick={onPick}
        sub={<><span>{hh.length ? t('prio.clusterSub', { n: hh.length, kec: modeKec(hh) }) : t('prio.clusterNone')}</span>{' '}
          <span title={mo ? `Moran's I = ${dec(mo.I)}, p = ${dec(mo.p, 3)}` : undefined}>{t(clustered ? 'prio.fm' : 'prio.fmNone')}</span></>}
        groups={LISAS.filter((c) => c !== 'ns').map((c) => ({ key: c, label: lisaName(t, c), color: LISA_COLOR[c], rows: rows.filter((r) => li.get(r.kalurahan)!.c === c) }))} />
    </>
  );
}

/** Klaster LISA sebagai tabel seperti menu Data: jumlah, nama kalurahannya (klik = profil), dan tindak lanjutnya. */
function Groups({ title, sub, groups, onPick }: {
  title: string; sub: ReactNode; groups: { key: Lisa; label: string; color: string; rows: Prio[] }[]; onPick: (k: string) => void;
}) {
  const t = useT();
  return (
    <Panel lead icon={CirclesConcentric} title={title} subtitle={sub}>
      <PrioTable aria-label={title} className="min-w-[880px]">
        <Table.Header>
          {noCol(t)}
          {col('klaster', t('prio.cluster'))}
          {col('n', t('prio.count'))}
          {col('kal', t('prio.kal'))}
          {col('arahan', t('ms.direction'))}
        </Table.Header>
        <Table.Body>
          {groups.map((g, i) => (
            <Table.Row key={g.key} id={g.key}>
              {noCell(i + 1)}
              <Table.Cell className="whitespace-nowrap"><Tag color={g.color}>{g.label}</Tag></Table.Cell>
              <Table.Cell className="tabular-nums">{g.rows.length}</Table.Cell>
              <Table.Cell className="max-w-96 whitespace-normal leading-6">
                {g.rows.length ? g.rows.map((r, j) => (
                  <span key={r.kalurahan}>{j > 0 && ', '}<button type="button" onClick={() => onPick(r.kalurahan)} className={linkBtn}>{r.kalurahan}</button></span>
                )) : <span className="text-muted">–</span>}
              </Table.Cell>
              <Table.Cell className="min-w-72 whitespace-normal leading-5 text-heading">{t(`ms.sp.${g.key}` as TKey)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </PrioTable>
    </Panel>
  );
}

const W = 520, H = 320, PAD = { l: 52, r: 16, t: 32, b: 40 };

/** Sebar tipologi Klassen: jiwa miskin (x) × perubahan % (y, skala log), garis = rata-rata kalurahan & laju kabupaten. */
function KlassenChart({ kl, rows, sel, onPick, onShow, className }: { kl: ReturnType<typeof klassen>; rows: Prio[]; sel: string; onPick: (k: string) => void; onShow: () => void; className?: string }) {
  const t = useT();
  if (kl.pts.length < 2) return null;
  const tr = kl.tren!;
  const xs = kl.pts.map((r) => r.tren!.b);
  // Sumbu tegak = log rasio tahun ke/dari: naik 249% dan turun 52% tidak menekan sebagian besar titik ke satu garis.
  const lg = (p: number) => Math.log(1 + p / 100);
  const unlg = (v: number) => (Math.exp(v) - 1) * 100;
  const ys = kl.pts.map((r) => lg(r.tren!.pct));
  const lin = (v: number, lo: number, hi: number, a: number, b: number) => (hi > lo ? a + ((v - lo) / (hi - lo)) * (b - a) : (a + b) / 2);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys, lg(kl.kab)), Math.max(...ys, lg(kl.kab))];
  const X = (v: number) => lin(v, x0, x1, PAD.l + 12, W - PAD.r - 12);
  const Y = (v: number) => lin(v, y0, y1, H - PAD.b - 28, PAD.t + 20);
  const skorOf = new globalThis.Map(rows.map((r) => [r.kalurahan, r.skor]));
  const corner = [
    { q: 2, x: PAD.l, y: PAD.t - 12, a: 'start' }, { q: 1, x: W - PAD.r, y: PAD.t - 12, a: 'end' },
    { q: 3, x: PAD.l + 8, y: H - PAD.b - 8, a: 'start' }, { q: 4, x: W - PAD.r - 8, y: H - PAD.b - 8, a: 'end' },
  ] as const;
  // Titik terpilih digambar terakhir agar tidak tertutup titik lain.
  const k1 = rows.filter((r) => kl.q.get(r.kalurahan) === 1);
  const order = [...kl.pts].sort((a, b) => Number(a.kalurahan === sel) - Number(b.kalurahan === sel));
  return (
    <Panel lead icon={ChartLine} className={className} title={t('prio.quadTitle')} subtitle={k1.length ? t('prio.quadLead', { n: k1.length, ke: tr.ke, kab: pct(kl.kab), kec: modeKec(k1) }) : undefined}>
      {/* Grafik dibatasi ±46rem: viewBox ikut diskalakan, jadi lebih lebar = teks sumbu ikut membesar. Legenda di sampingnya (lg+). */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[46rem] text-muted" role="group" aria-label={t('prio.quadTitle')}>
        <rect x={X(kl.avg)} y={PAD.t} width={W - PAD.r - X(kl.avg)} height={Y(lg(kl.kab)) - PAD.t} className="fill-danger/5" />
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="currentColor" strokeOpacity={0.4} />
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" strokeOpacity={0.4} />
        <line x1={X(kl.avg)} x2={X(kl.avg)} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" strokeDasharray="4 4" strokeOpacity={0.6} />
        <line x1={PAD.l} x2={W - PAD.r} y1={Y(lg(kl.kab))} y2={Y(lg(kl.kab))} stroke="currentColor" strokeDasharray="4 4" strokeOpacity={0.6} />
        {/* Ukuran teks SVG dalam satuan viewBox yang ikut diskalakan (±1,3x di layar), jadi 10 tampil ±13px. */}
        {corner.map((c) => <text key={c.q} x={c.x} y={c.y} textAnchor={c.a} className="fill-current text-[10px] font-medium">{klassenName(t, c.q)}</text>)}
        <g className="fill-current text-[10px] tabular-nums">
          <text x={X(x0)} y={H - PAD.b + 14} textAnchor="middle">{fmt(x0)}</text>
          <text x={X(x1)} y={H - PAD.b + 14} textAnchor="middle">{fmt(x1)}</text>
          <text x={PAD.l - 6} y={Y(y0) + 3} textAnchor="end">{pct(unlg(y0))}</text>
          <text x={PAD.l - 6} y={Y(y1) + 3} textAnchor="end">{pct(unlg(y1))}</text>
          <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="font-medium">{t('prio.quadX', { ke: tr.ke })}</text>
          <text transform={`translate(12 ${(PAD.t + H - PAD.b) / 2}) rotate(-90)`} textAnchor="middle" className="font-medium">{t('prio.quadY')}</text>
        </g>
        {order.map((r) => {
          const q = kl.q.get(r.kalurahan)!;
          const on = r.kalurahan === sel;
          const [cx, cy] = [X(r.tren!.b), Y(lg(r.tren!.pct))];
          return (
            <g key={r.kalurahan} role="button" tabIndex={0} aria-pressed={on} aria-label={t('prio.dot', { name: r.kalurahan, q: klassenName(t, q) })}
              onClick={() => onPick(r.kalurahan)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r.kalurahan); } }}
              className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-focus">
              <title>{`${r.kalurahan}: ${fmt(r.tren!.b)}, ${pct(r.tren!.pct)}`}</title>
              <circle cx={cx} cy={cy} r={on ? 7 : 3.5 + (skorOf.get(r.kalurahan)! / 100) * 3} fill={KLASSEN_COLOR[q - 1]}
                fillOpacity={on ? 1 : 0.85} stroke={on ? 'var(--heading)' : '#ffffff'} strokeWidth={on ? 2.5 : 0.75} />
              {on && <text x={cx} y={cy - 12} textAnchor="middle" className="fill-heading text-[11px] font-medium">{r.kalurahan}</text>}
            </g>
          );
        })}
      </svg>
      {/* Legenda kuadran = arti tiap kuadran (urutan I–IV) + jumlah kalurahannya. Klik = peta tipologi Klassen. */}
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col divide-y divide-border">
          {[1, 2, 3, 4].map((q) => (
            <li key={q}>
              <button type="button" onClick={onShow} aria-label={`${klassenName(t, q)}: ${t('kt.show')}`}
                className="flex w-full cursor-pointer flex-col gap-1 rounded-lg px-2 py-3 text-left transition-colors hover:bg-accent/5 focus-visible:outline-2 focus-visible:outline-focus">
                <span className="flex items-baseline justify-between gap-3">
                  <Tag color={KLASSEN_COLOR[q - 1]!} className="section-title">{klassenName(t, q)}</Tag>
                  <span className="text-sm font-medium text-heading tabular-nums">{t('prio.nKal', { n: rows.filter((r) => kl.q.get(r.kalurahan) === q).length })}</span>
                </span>
                <span className="text-sm leading-6 font-medium text-heading">{t(`prio.ka${q}` as TKey)}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-sm leading-6 text-heading">{t('prio.quadSub', { dari: tr.dari, ke: tr.ke, kab: pct(kl.kab) })} {t('prio.quadLog')}</p>
      </div>
      </div>
    </Panel>
  );
}
