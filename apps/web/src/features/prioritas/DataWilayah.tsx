import { ChartColumn, LayoutCells, ListUl, Xmark } from '@gravity-ui/icons';
import { Checkbox, Table, type Selection } from '@heroui/react';
import { useMemo, useState } from 'react';
import { Panel } from '@/components/common/Panel';
import { fmt } from '@/lib/Format';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';
import { IND_LABEL, INDS, KEYS, KLASSEN_COLOR, LISA_COLOR, valueOf, type Ind, type Lisa, type Masalah, type Prio } from './Perhitungan';
import {
  col, FASILITAS, FilterBar, indHead, klassenName, linkBtn, lisaName, MAX_CMP, Na, noCell, numInd, noCol, PrioTable, ROMAN, round1, selRow, showInd, sortBy,
  sortCol, sum, TableFooter, Tag, usePaged, useSort, type KecRow,
} from './KomponenBersama';

/** Judul kolom angka boleh dua baris: tabel 13 kolom muat tanpa menggulir ke samping di layar 1280px+. */
type Sort = 'skor' | 'kalurahan' | 'masalah' | Ind;
const box = <Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control></Checkbox.Content>;

/** Data rinci: banding kalurahan tercentang, tabel kalurahan (cari, saring, urutkan, centang untuk banding), rekap kecamatan. */
export default function DataWilayah({ rows, kecs, kl, li, mas, kec, onKec, onPick, cmp, onCmp }: {
  rows: Prio[]; kecs: KecRow[]; kl: globalThis.Map<string, number>; li: globalThis.Map<string, { c: Lisa; p: number }>; mas: globalThis.Map<string, Masalah[]>;
  kec?: string; onKec: (k?: string) => void; onPick: (k: string) => void; cmp: string[]; onCmp: (ks: string[]) => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const sort = useSort<Sort>('skor', ['kalurahan']);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter((r) => (!kec || r.kecamatan === kec) && (!needle || r.kalurahan.toLowerCase().includes(needle)));
    return sortBy(out, (r) => (sort.by === 'skor' ? r.skor : sort.by === 'kalurahan' ? r.kalurahan : sort.by === 'masalah' ? mas.get(r.kalurahan)!.length : valueOf(r, sort.by)), sort.desc);
  }, [rows, kec, q, sort.by, sort.desc, mas]);
  const paged = usePaged(list);
  // Centang = banding, paling banyak MAX_CMP: centang ke-5 menggeser yang paling lama keluar.
  const onSelect = (keys: Selection) => {
    if (keys === 'all') return;
    const next = [...keys].map(String);
    onCmp([...cmp.filter((k) => next.includes(k)), ...next.filter((k) => !cmp.includes(k))].slice(-MAX_CMP));
  };

  return (
    <>
      {cmp.length > 0 && <Compare rows={cmp.map((k) => rows.find((r) => r.kalurahan === k)!)} all={rows} q={kl} li={li} onRemove={(k) => onCmp(cmp.filter((x) => x !== k))} onPick={onPick} />}

      <Panel lead icon={ListUl} title={t('prio.listTitle')} subtitle={t('prio.listSub', { n: MAX_CMP })}>
        <FilterBar q={q} onQ={setQ} kec={kec} onKec={onKec} placeholder={t('prio.search')} />
        <PrioTable aria-label={t('prio.listTitle')} className="min-w-[960px]" selectionMode="multiple" selectedKeys={new Set(cmp)} onSelectionChange={onSelect}
          sortDescriptor={sort.sortDescriptor} onSortChange={sort.onSortChange}>
          <Table.Header>
            <Table.Column key="sel" id="sel" className="w-14"><span className="sr-only">{t('prio.cmpOn')}</span></Table.Column>
            {noCol(t)}
            {sortCol('kalurahan', t('prio.kal'))}
            {col('kecamatan', t('prio.kec'))}
            {sortCol('skor', t('prio.score'))}
            {INDS.map((k) => sortCol(k, indHead(t, k)))}
            {sortCol('masalah', t('ms.count'))}
            {col('tipologi', t('prio.typology'))}
            {col('klaster', t('prio.cluster'))}
          </Table.Header>
          <Table.Body renderEmptyState={() => <p className="py-10 text-center text-sm text-muted">{t('prio.noMatch')}</p>}>
            {paged.rows.map((r, i) => {
              const k = kl.get(r.kalurahan);
              const c = li.get(r.kalurahan)!.c;
              const nm = mas.get(r.kalurahan)!.length;
              return (
                <Table.Row key={r.kalurahan} id={r.kalurahan}>
                  <Table.Cell><Checkbox slot="selection" aria-label={t('prio.cmpPick', { name: r.kalurahan })}>{box}</Checkbox></Table.Cell>
                  {noCell(paged.offset + i + 1)}
                  <Table.Cell>
                    <button type="button" onClick={() => onPick(r.kalurahan)} aria-label={t('prio.select', { name: r.kalurahan, skor: Math.round(r.skor) })} className={linkBtn}>{r.kalurahan}</button>
                  </Table.Cell>
                  <Table.Cell className="whitespace-nowrap">{r.kecamatan}</Table.Cell>
                  <Table.Cell className="font-medium text-heading tabular-nums">{Math.round(r.skor)}</Table.Cell>
                  {INDS.map((x) => {
                    const v = valueOf(r, x);
                    return <Table.Cell key={x} className="whitespace-nowrap tabular-nums">{v === null ? <Na /> : numInd(x, v)}</Table.Cell>;
                  })}
                  <Table.Cell className={cn('tabular-nums', nm >= 3 && 'font-medium text-danger')}>{nm}</Table.Cell>
                  <Table.Cell className="whitespace-nowrap">{k ? <Tag color={KLASSEN_COLOR[k - 1]!}>{klassenName(t, k)}</Tag> : <Na />}</Table.Cell>
                  <Table.Cell className="whitespace-nowrap">{c !== 'ns' ? <Tag color={LISA_COLOR[c]}>{lisaName(t, c)}</Tag> : <><span aria-hidden className="text-subtle">–</span><span className="sr-only">{lisaName(t, c)}</span></>}</Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </PrioTable>
        <TableFooter count={t('prio.shown', { n: list.length, total: rows.length })} paged={paged} />
      </Panel>

      <KecTable kecs={kecs} value={kec} onPick={(k) => onKec(kec === k ? undefined : k)} />
    </>
  );
}

/** Rekap kecamatan: rata-rata skor, kalurahan skor 60+, kantong kemiskinan, klaster tinggi. Klik nama = saring tabel kalurahan. */
function KecTable({ kecs, value, onPick }: { kecs: KecRow[]; value?: string; onPick: (k: string) => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const shown = kecs.filter((k) => k.name.toLowerCase().includes(q.trim().toLowerCase()));
  const paged = usePaged(shown);
  return (
    <Panel lead icon={LayoutCells} title={t('prio.kecTitle')} subtitle={kecs[0] && t('prio.kecSub', { kec: kecs[0].name, avg: Math.round(kecs[0].avg), hi: kecs[0].hi, n: kecs[0].rows.length })}>
      <FilterBar q={q} onQ={setQ} placeholder={t('prio.searchKec')} />
      <PrioTable aria-label={t('prio.kecTitle')} className="min-w-[960px]">
        <Table.Header>
          {noCol(t)}
          {col('kec', t('prio.kec'))}
          {col('avg', t('prio.kecAvg'))}
          {(['prio.kecN', 'prio.kecHiCol', 'prio.k1', 'prio.l.HH'] as const).map((k) => col(k, t(k)))}
          {KEYS.map((k) => col(k, indHead(t, k)))}
        </Table.Header>
        <Table.Body renderEmptyState={() => <p className="py-10 text-center text-sm text-muted">{t('prio.noMatch')}</p>}>
          {paged.rows.map((k, i) => (
            <Table.Row key={k.name} id={k.name} className={selRow(value === k.name)}>
              {noCell(paged.offset + i + 1)}
              <Table.Cell>
                <button type="button" aria-pressed={value === k.name} onClick={() => onPick(k.name)} className={linkBtn}
                  aria-label={t('prio.kecRow', { kec: k.name, avg: Math.round(k.avg), n: k.hi, total: k.rows.length })}>{k.name}</button>
              </Table.Cell>
              <Table.Cell className="font-medium text-heading tabular-nums">{Math.round(k.avg)}</Table.Cell>
              {[k.rows.length, k.hi, k.k1, k.hh].map((n, j) => <Table.Cell key={j} className="tabular-nums">{n}</Table.Cell>)}
              {KEYS.map((x) => <Table.Cell key={x} className="whitespace-nowrap tabular-nums">{k.ind[x] === null ? <Na /> : numInd(x, k.ind[x])}</Table.Cell>)}
            </Table.Row>
          ))}
        </Table.Body>
      </PrioTable>
      <TableFooter count={t('prio.kecShown', { n: shown.length })} paged={paged} />
    </Panel>
  );
}

/** Banding 1–4 kalurahan berdampingan, dengan rata-rata semua kalurahan sebagai kolom acuan. */
function Compare({ rows, all, q, li, onRemove, onPick }: { rows: Prio[]; all: Prio[]; q: globalThis.Map<string, number>; li: globalThis.Map<string, { c: Lisa }>; onRemove: (k: string) => void; onPick: (k: string) => void }) {
  const t = useT();
  type Line = [string, (r: Prio) => number | string | null | undefined, ((v: number) => string)?];
  const mean = (f: Line[1]) => {
    const vs = all.flatMap((r) => { const v = f(r); return typeof v === 'number' ? [v] : []; });
    return vs.length ? sum(vs) / vs.length : null;
  };
  const lines: Line[] = [
    [t('prio.score'), (r) => r.skor, (v) => fmt(Math.round(v))],
    ...INDS.map((k): Line => [t(IND_LABEL[k]), (r) => valueOf(r, k), (v) => showInd(k, v)]),
    [t('prio.slum'), (r) => r.kumuhHa, (v) => `${round1(v)} ha`],
    ...FASILITAS.map((k): Line => [t(`prio.f.${k}` as TKey), (r) => r.fasilitas[k] ?? 0, (v) => fmt(Math.round(v))]),
    [t('prio.typology'), (r) => { const k = q.get(r.kalurahan); return k ? ROMAN[k - 1]! : null; }],
    [t('prio.cluster'), (r) => lisaName(t, li.get(r.kalurahan)!.c)],
  ];
  const cell = (v: number | string | null | undefined, f?: Line[2]) => (v === null || v === undefined ? t('prio.noData') : typeof v === 'string' || !f ? String(v) : f(v));
  return (
    <Panel lead icon={ChartColumn} title={t('prio.cmpTitle')} subtitle={t('prio.cmpSub', { n: MAX_CMP })}>
      <PrioTable aria-label={t('prio.cmpTitle')} className="min-w-[600px]">
        <Table.Header>
          {noCol(t)}
          {col('ind', t('prio.indicator'))}
          {rows.map((r) => (
            <Table.Column key={r.kalurahan} id={r.kalurahan} className="whitespace-nowrap text-heading">
              <span className="inline-flex items-center gap-1">
                <button type="button" className={linkBtn} onClick={() => onPick(r.kalurahan)}>{r.kalurahan}</button>
                <button type="button" aria-label={t('prio.cmpRemove', { name: r.kalurahan })} onClick={() => onRemove(r.kalurahan)}
                  className="cursor-pointer rounded p-0.5 text-muted hover:text-heading focus-visible:outline-2 focus-visible:outline-focus"><Xmark className="size-3.5" /></button>
              </span>
            </Table.Column>
          ))}
          {col('avg', t('prio.cmpAvg'))}
        </Table.Header>
        <Table.Body>
          {lines.map(([label, get, f], i) => {
            const avg = f ? mean(get) : null;
            return (
              <Table.Row key={label} id={label}>
                {noCell(i + 1)}
                <Table.Cell className="text-heading">{label}</Table.Cell>
                {rows.map((r) => <Table.Cell key={r.kalurahan} className="text-heading tabular-nums">{cell(get(r), f)}</Table.Cell>)}
                <Table.Cell className="text-muted tabular-nums">{f ? cell(avg, f) : '–'}</Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </PrioTable>
    </Panel>
  );
}
