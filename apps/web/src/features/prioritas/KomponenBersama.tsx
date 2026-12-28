/** Potongan bersama halaman Pengembangan Wilayah: format angka, konstanta tampilan, dan elemen kecil yang dipakai ulang. */
import { SearchField, Table, type SortDescriptor } from '@heroui/react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pagination } from '@/components/common/Paginasi';
import { KecamatanSelect } from '@/components/common/PilihKecamatan';
import { fmt, getLocale } from '@/lib/Format';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';
import { IND_LABEL, type Ind, type Key, type Lisa, type Masalah, type Prio } from './Perhitungan';

export const round1 = (v: number) => fmt(Math.round(v * 10) / 10);
export const pct = (v: number) => `${v > 0 ? '+' : ''}${round1(v)}%`;
export const dec = (v: number, d = 2) => v.toLocaleString(getLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });
export const sum = (vs: number[]) => vs.reduce((a, b) => a + b, 0);
const show: Record<Key, (v: number) => string> = { miskin: (v) => fmt(Math.round(v)), jalan: (v) => `${round1(v)}%`, bahaya: (v) => dec(v), akses: (v) => `${round1(v)} km` };
/** Nilai indikator dengan satuannya. */
export const showInd = (m: Ind, v: number) => (m === 'ruang' ? `${round1(v)}%` : m === 'sekolah' ? `${round1(v)} km` : show[m](v));

/** Satuan di judul kolom tabel, seperti "Panjang (km)" di menu Data: sel tabel cukup berisi angka. Jiwa miskin tanpa satuan (namanya sudah satuan). */
const UNIT: Partial<Record<Ind, TKey | string>> = { jalan: '%', bahaya: 'prio.hazardUnit', akses: 'km', sekolah: 'km', ruang: '%' };
export const indHead = (t: ReturnType<typeof useT>, m: Ind) => {
  const u = UNIT[m];
  return u ? `${t(IND_LABEL[m])} (${u.startsWith('prio.') ? t(u as TKey) : u})` : t(IND_LABEL[m]);
};
/** Angka indikator tanpa satuan, desimal tetap agar angka satu kolom sejajar (sel tabel di bawah `indHead`). */
export const numInd = (m: Ind, v: number) => (m === 'miskin' ? fmt(Math.round(v)) : dec(v, m === 'bahaya' ? 2 : 1));

/** Kecamatan yang paling sering muncul di `rs` (untuk kalimat "terbanyak di Kecamatan …"); seri = urutan pertama muncul. */
export function modeKec(rs: Pick<Prio, 'kecamatan'>[]) {
  const n = new globalThis.Map<string, number>();
  for (const r of rs) n.set(r.kecamatan, (n.get(r.kecamatan) ?? 0) + 1);
  return [...n].reduce<[string, number]>((a, b) => (b[1] > a[1] ? b : a), ['', 0])[0];
}

export const ROMAN = ['I', 'II', 'III', 'IV'];
/** Jenis fasilitas di profil (kunci = `jenis` utilitas umum, PJU dan Wisata dari layer masing-masing). */
export const FASILITAS = ['Kesehatan', 'Pendidikan', 'Peribadatan', 'PJU', 'Wisata'] as const;
export const MAX_CMP = 4;

type T = ReturnType<typeof useT>;
export const klassenName = (t: T, q: number) => `${ROMAN[q - 1]} ${t(`prio.k${q}` as TKey)}`;
export const lisaName = (t: T, c: Lisa) => t(`prio.l.${c}` as TKey);
export const masalahLabel = (m: Masalah): TKey => (m === 'kumuh' ? 'prio.slum' : IND_LABEL[m]);

/** % jalan tidak mantap dibobot panjang ruas (Σ rusak ÷ Σ tersurvei), hanya kalurahan yang lolos batas ruas minimum. */
export const jalanPct = (rs: Pick<Prio, 'jalan' | 'jalanKm' | 'rusakKm'>[]) => {
  const ok = rs.filter((r) => r.jalan);
  const km = sum(ok.map((r) => r.jalanKm));
  return km ? { pct: (sum(ok.map((r) => r.rusakKm)) / km) * 100, km, n: ok.length } : null;
};

export type KecRow = { name: string; rows: Prio[]; avg: number; hi: number; k1: number; hh: number; ind: Record<Key, number | null> };
/**
 * Rekap per kecamatan, urut rata-rata skor tertinggi. Jiwa miskin dijumlahkan (rata-rata jiwa per kalurahan tidak bermakna),
 * jalan dibobot panjang ruas, indikator lain rata-rata kalurahan berdata.
 */
export function rekapKec(rows: Prio[], q: globalThis.Map<string, number>, li: globalThis.Map<string, { c: Lisa }>): KecRow[] {
  const by = new globalThis.Map<string, Prio[]>();
  for (const r of rows) by.set(r.kecamatan, [...(by.get(r.kecamatan) ?? []), r]);
  const mean = (rs: Prio[], k: Key) => {
    const vs = rs.flatMap((r) => (r[k] ? [r[k].v] : []));
    return vs.length ? sum(vs) / vs.length : null;
  };
  return [...by].map(([name, rs]) => ({
    name, rows: rs, avg: sum(rs.map((r) => r.skor)) / rs.length, hi: rs.filter((r) => r.skor >= 60).length,
    k1: rs.filter((r) => q.get(r.kalurahan) === 1).length, hh: rs.filter((r) => li.get(r.kalurahan)!.c === 'HH').length,
    ind: { miskin: rs.some((r) => r.miskin) ? sum(rs.flatMap((r) => (r.miskin ? [r.miskin.v] : []))) : null,
      jalan: jalanPct(rs)?.pct ?? null, bahaya: mean(rs, 'bahaya'), akses: mean(rs, 'akses') },
  })).sort((a, b) => b.avg - a.avg);
}

/** Penanda warna kategori di tabel dan legenda: titik bulat, sama dengan titik grafik sebar dan peta. */
export function Tag({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-heading', className)}>
      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />{children}
    </span>
  );
}

/** Nilai kosong: "t.a." yang diredam, bukan 0 yang terbaca seperti nilai sungguhan. */
export function Na() {
  const t = useT();
  return <span className="text-muted">{t('prio.na')}</span>;
}

/**
 * Tabel = komponen `Table` HeroUI dengan kelas `data-table`, persis menu Data (rata tengah, baris padat, judul kolom
 * menempel). Props lain diteruskan ke `Table.Content` (aria-label, sortDescriptor, selectionMode, ...).
 */
export function PrioTable({ className, children, ...p }: ComponentProps<typeof Table.Content>) {
  return (
    <Table className="data-table">
      <Table.ScrollContainer>
        <Table.Content className={cn('min-w-[640px]', className as string)} {...p}>{children}</Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
/** Kolom yang bisa diurutkan dari judulnya (sama dengan `sortable` menu Data). */
export const sortCol = (id: string, label: ReactNode, className?: string) => (
  <Table.Column key={id} id={id} allowsSorting className={cn('whitespace-nowrap', className)}>
    {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>{label}</Table.SortableColumnHeader>}
  </Table.Column>
);
/** Kolom biasa (tidak diurutkan). */
export const col = (id: string, label: ReactNode, className?: string) => <Table.Column key={id} id={id} className={cn('whitespace-nowrap', className)}>{label}</Table.Column>;
/** Kolom No (nomor urut baris, bukan peringkat): kolom pertama semua tabel, seperti menu Data. */
export const noCol = (t: T) => <Table.Column key="no" id="no" isRowHeader className="w-14 whitespace-nowrap">{t('common.no')}</Table.Column>;
export const noCell = (n: number) => <Table.Cell key="no" className="text-muted tabular-nums">{n}</Table.Cell>;
/** Baris terpilih (kalurahan di profil, kecamatan tersaring) disorot seperti baris hover. */
export const selRow = (on: boolean) => (on ? '[&>*]:bg-(--row-hover)!' : undefined);

/** Urutan kolom di sisi klien: klik kolom sama = balik arah; kolom angka mulai terbesar, kolom di `asc` dari awal. */
export function useSort<K extends string>(first: K, asc: readonly K[] = []) {
  const [d, setD] = useState<SortDescriptor>({ column: first, direction: 'descending' }); // ponytail: kolom awal selalu angka (turun)
  const onSortChange = (n: SortDescriptor) =>
    setD(n.column === d.column ? n : { column: n.column, direction: asc.includes(n.column as K) ? 'ascending' : 'descending' });
  return { sortDescriptor: d, onSortChange, by: d.column as K, desc: d.direction === 'descending' };
}
/** Urutkan salinan `list` menurut `key`; nilai kosong selalu di bawah. */
export function sortBy<R>(list: R[], key: (r: R) => number | string | null, desc: boolean) {
  return [...list].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
    return desc ? -c : c;
  });
}

/** Baris saring seperti menu Data: cari melebar di kiri, kecamatan di kanannya. */
export function FilterBar({ q, onQ, kec, onKec, placeholder }: { q: string; onQ: (v: string) => void; kec?: string; onKec?: (k?: string) => void; placeholder: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <SearchField aria-label={placeholder} value={q} onChange={onQ} className="w-full sm:w-80">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={placeholder} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      {onKec && <KecamatanSelect value={kec} onChange={onKec} className="w-full sm:w-60" />}
    </div>
  );
}

/**
 * Paginasi di sisi klien, perilakunya sama dengan tabel menu Data: 20 baris bawaan, pilihan 10/20/50. Halaman dijepit ke
 * jumlah halaman yang ada, jadi menyaring daftar tidak meninggalkan halaman kosong.
 */
export function usePaged<T>(list: T[]) {
  const [size, setSize] = useState(20);
  const [want, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(want, pages);
  const offset = (page - 1) * size;
  return { page, pages, size, offset, rows: list.slice(offset, offset + size), setPage, setSize: (n: number) => { setSize(n); setPage(1); } };
}

/** Kaki tabel seperti menu Data: jumlah baris di kiri, navigasi halaman + baris per halaman di kanan. */
export function TableFooter({ count, paged }: { count: string; paged: ReturnType<typeof usePaged> }) {
  return (
    <div className="flex flex-col items-center justify-between gap-3 text-sm text-muted md:flex-row">
      <span className="shrink-0 whitespace-nowrap tabular-nums" aria-live="polite">{count}</span>
      <Pagination page={paged.page} pages={paged.pages} onChange={paged.setPage} size={paged.size} onSize={paged.setSize} />
    </div>
  );
}

export const linkBtn = 'cursor-pointer rounded text-heading underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';
