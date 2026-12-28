import { CircleExclamation, LayoutCellsLarge, MapPin } from '@gravity-ui/icons';
import { Button, Table } from '@heroui/react';
import { useMemo, useState } from 'react';
import { Tip } from '@/components/common/Petunjuk';
import { fmt } from '@/lib/Format';
import { Panel } from '@/components/common/Panel';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';
import { cutOf, LISA_COLOR, MASALAH, valueOf, type Ind, type Lisa, type Masalah as M, type Prio } from './Perhitungan';
import { col, dec, FilterBar, indHead, Na, numInd, linkBtn, lisaName, masalahLabel, modeKec, noCell, round1, showInd, noCol, PrioTable, selRow, sortBy, sortCol, TableFooter, Tag, usePaged, useSort } from './KomponenBersama';

/**
 * Permasalahan dan arahan: tabel dimensi (berapa kalurahan di atas rata-rata + 1 SD, tiga yang terberat beserta nilainya,
 * arahan), lalu matriks kalurahan × dimensi: masalah yang menumpuk di satu kalurahan = kandidat penanganan terpadu.
 */
/** Nilai satu dimensi untuk diurutkan & ditampilkan; kumuh = luas delineasi (ha). */
const dimVal = (r: Prio, m: M) => (m === 'kumuh' ? r.kumuhHa : valueOf(r, m));
type MKey = 'n' | 'skor' | 'kalurahan' | 'kecamatan' | 'potensi' | 'klaster' | M;
const dimShow = (m: M, v: number) => (m === 'kumuh' ? `${round1(v)} ha` : showInd(m, v));

export default function Masalah({ rows, mas, li, kec, onKec, sel, onPick, onShow }: {
  rows: Prio[]; mas: globalThis.Map<string, M[]>; li: globalThis.Map<string, { c: Lisa }>;
  kec?: string; onKec: (k?: string) => void; sel: string; onPick: (k: string) => void; onShow: (m: Ind) => void;
}) {
  const t = useT();
  const nOf = (r: Prio) => mas.get(r.kalurahan)!.length;
  const dims = MASALAH.map((m) => {
    const hit = rows.filter((r) => mas.get(r.kalurahan)!.includes(m));
    // Ambang = rata-rata + 1 SD, sama dengan masalah() di Perhitungan.
    const vs = m === 'kumuh' ? [] : rows.flatMap((r) => { const v = valueOf(r, m); return v === null ? [] : [v]; });
    return { m, n: hit.length, cut: m === 'kumuh' ? undefined : cutOf(vs), top: sortBy(hit, (r) => dimVal(r, m), true).slice(0, 3) };
  });
  // Semua kolom bisa diurutkan naik/turun. Ambang beda satuan antardimensi, jadi diurutkan menurut jumlah kalurahan terdampak.
  const dSort = useSort<'dim' | 'cut' | 'top' | 'arahan'>('cut', ['dim', 'top', 'arahan']);
  const dimRows = sortBy(dims, (d) => (dSort.by === 'dim' ? t(masalahLabel(d.m)) : dSort.by === 'cut' ? d.n : dSort.by === 'top' ? d.top[0]?.kalurahan ?? null : t(`ms.ar.${d.m}` as TKey)), dSort.desc);
  const multiRows = rows.filter((r) => nOf(r) >= 3);
  const [q, setQ] = useState('');
  const sort = useSort<MKey>('n', ['kalurahan', 'kecamatan', 'klaster']);
  const keyOf = (r: Prio): number | string | null => {
    const k = sort.by;
    if (k === 'n') return nOf(r);
    if (k === 'skor') return r.skor;
    if (k === 'kalurahan' || k === 'kecamatan') return r[k];
    if (k === 'potensi') return r.fasilitas.Wisata ?? 0;
    if (k === 'klaster') return lisaName(t, li.get(r.kalurahan)!.c);
    return dimVal(r, k);
  };
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter((r) => (!kec || r.kecamatan === kec) && nOf(r) > 0 && (!needle || r.kalurahan.toLowerCase().includes(needle)));
    // Seri jumlah masalah diurutkan skor: yang lebih mendesak di atas.
    return sortBy(sortBy(out, (r) => r.skor, true), keyOf, sort.desc);
  }, [rows, kec, q, sort.by, sort.desc, mas, li, t]); // eslint-disable-line react-hooks/exhaustive-deps -- keyOf hanya membaca sort, mas, li, t
  const maxN = Math.max(0, ...shown.map(nOf));
  const most = shown.filter((r) => nOf(r) === maxN).map((r) => r.kalurahan);
  const paged = usePaged(shown);

  return (
    <>
      <Panel lead icon={CircleExclamation} title={t('ms.title')} subtitle={multiRows.length ? t('ms.sub', { multi: multiRows.length, kec: modeKec(multiRows) }) : t('ms.subNone')}>
        <PrioTable aria-label={t('ms.dimTitle')} className="min-w-[880px]" sortDescriptor={dSort.sortDescriptor} onSortChange={dSort.onSortChange}>
          <Table.Header>
            {noCol(t)}
            {sortCol('dim', t('ms.dim'))}
            {sortCol('cut', t('ms.cut'))}
            {sortCol('top', t('ms.worst'))}
            {sortCol('arahan', t('ms.direction'))}
            {col('peta', t('data.actions'), 'w-16')}
          </Table.Header>
          <Table.Body>
            {dimRows.map(({ m, n, cut, top }, i) => (
              <Table.Row key={m} id={m}>
                {noCell(i + 1)}
                <Table.Cell className="whitespace-nowrap text-heading">{t(masalahLabel(m))}</Table.Cell>
                <Table.Cell className="whitespace-nowrap tabular-nums">
                  {m === 'kumuh' ? t('ms.cutKumuh', { n }) : cut === undefined ? '–' : t('ms.cutVal', { v: showInd(m, cut), n })}
                </Table.Cell>
                <Table.Cell className="min-w-64 whitespace-normal leading-5">
                  {top.length ? top.map((r, j) => (
                    <span key={r.kalurahan}>{j > 0 && ', '}
                      <button type="button" onClick={() => onPick(r.kalurahan)} className={linkBtn}>{r.kalurahan}</button>
                      <span className="text-muted tabular-nums"> {dimShow(m, dimVal(r, m)!)}</span>
                    </span>
                  )) : <span className="text-muted">–</span>}
                </Table.Cell>
                <Table.Cell className="min-w-72 whitespace-normal leading-5 text-heading">{t(`ms.ar.${m}` as TKey)}</Table.Cell>
                <Table.Cell>
                  {m !== 'kumuh' && (
                    <Tip label={t('kt.show')}>
                      <Button isIconOnly size="sm" variant="ghost" aria-label={`${t('kt.show')}: ${t(masalahLabel(m))}`} onPress={() => onShow(m)}><MapPin className="size-4" /></Button>
                    </Tip>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </PrioTable>
      </Panel>

      <Panel lead icon={LayoutCellsLarge} title={t('ms.matrix')} subtitle={shown.length ? t('ms.matrixSub', { n: shown.length, names: most.join(', '), k: maxN }) : undefined}>
        <FilterBar q={q} onQ={setQ} kec={kec} onKec={onKec} placeholder={t('prio.search')} />
        <PrioTable aria-label={t('ms.matrix')} className="min-w-[900px]" sortDescriptor={sort.sortDescriptor} onSortChange={sort.onSortChange}>
          <Table.Header>
            {noCol(t)}
            {sortCol('kalurahan', t('prio.kal'))}
            {sortCol('kecamatan', t('prio.kec'))}
            {sortCol('skor', t('prio.score'))}
            {sortCol('n', t('ms.count'))}
            {MASALAH.map((m) => sortCol(m, m === 'kumuh' ? `${t('prio.slum')} (ha)` : indHead(t, m)))}
            {sortCol('potensi', t('ms.potensi'))}
            {sortCol('klaster', t('prio.cluster'))}
          </Table.Header>
          <Table.Body renderEmptyState={() => <p className="py-10 text-center text-sm text-muted">{t('prio.noMatch')}</p>}>
            {paged.rows.map((r, i) => {
              const ms = mas.get(r.kalurahan)!;
              const c = li.get(r.kalurahan)!.c;
              return (
                <Table.Row key={r.kalurahan} id={r.kalurahan} className={selRow(r.kalurahan === sel)}>
                  {noCell(paged.offset + i + 1)}
                  <Table.Cell>
                    <button type="button" aria-pressed={r.kalurahan === sel} onClick={() => onPick(r.kalurahan)} className={linkBtn}>{r.kalurahan}</button>
                  </Table.Cell>
                  <Table.Cell className="whitespace-nowrap">{r.kecamatan}</Table.Cell>
                  <Table.Cell className="tabular-nums">{Math.round(r.skor)}</Table.Cell>
                  <Table.Cell className={cn('tabular-nums', ms.length >= 3 ? 'font-medium text-danger' : 'text-heading')}>{ms.length}</Table.Cell>
                  {/* Nilai sebenarnya di tiap dimensi; yang melewati ambang (di atas rata-rata + 1 SD / ada kumuh) merah tebal, sisanya redup. */}
                  {MASALAH.map((m) => {
                    const v = dimVal(r, m);
                    const hit = ms.includes(m);
                    return (
                      <Table.Cell key={m} className={cn('tabular-nums', hit ? 'font-medium text-danger' : 'text-subtle')}>
                        {v === null ? <Na /> : m === 'kumuh' ? (v > 0 ? dec(v, 1) : '–') : numInd(m, v)}
                        {hit && <span className="sr-only"> ({t('ms.yes')})</span>}
                      </Table.Cell>
                    );
                  })}
                  <Table.Cell className={cn('tabular-nums', !r.fasilitas.Wisata && 'text-subtle')}>{fmt(r.fasilitas.Wisata ?? 0)}</Table.Cell>
                  <Table.Cell className={cn('whitespace-nowrap', c === 'ns' && 'text-subtle')}>
                    {c === 'ns' ? <><span aria-hidden>–</span><span className="sr-only">{lisaName(t, c)}</span></> : <Tag color={LISA_COLOR[c]} className="justify-center">{lisaName(t, c)}</Tag>}
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </PrioTable>
        <TableFooter count={t('prio.rows', { n: shown.length })} paged={paged} />
      </Panel>
    </>
  );
}
