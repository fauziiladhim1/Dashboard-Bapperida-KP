import { ListOl } from '@gravity-ui/icons';
import { SearchField } from '@heroui/react';
import { useMemo, useState } from 'react';
import { Panel } from '@/components/common/Panel';
import { KecamatanSelect } from '@/components/common/PilihKecamatan';
import { useT } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';
import { classOf, type Masalah, type Prio } from './Perhitungan';

/**
 * Daftar peringkat di samping peta: satu sumber data dengan peta (urutan skor yang sama), jadi kursor di baris menyorot
 * poligonnya di peta dan kursor di poligon menyorot barisnya. Klik baris = pilih kalurahan (profil di bawah ikut berganti).
 * Cari nama dan saring kecamatan (?kec=, sama dengan saringan peta).
 */
export default function DaftarPeringkat({ rows, mas, sel, hover, onHover, onPick, kec, onKec, className }: {
  rows: Prio[]; mas: globalThis.Map<string, Masalah[]>; sel: string; hover?: string; onHover: (k?: string) => void;
  onPick: (k: string) => void; kec?: string; onKec: (k?: string) => void; className?: string;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (!kec || r.kecamatan === kec) && (!needle || r.kalurahan.toLowerCase().includes(needle)));
  }, [rows, kec, q]);

  return (
    <Panel lead icon={ListOl} title={t('prio.rankTitle')} subtitle={t('prio.rankSub', { n: list.length, total: rows.length })} className={cn('min-h-0', className)}>
      <div className="flex flex-col gap-2">
        <SearchField aria-label={t('prio.search')} value={q} onChange={setQ}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t('prio.search')} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <KecamatanSelect value={kec} onChange={onKec} className="w-full" />
      </div>
      {/* Daftar bergulir: di lg tingginya mengikuti peta (kartu `h-full`), di layar sempit dibatasi agar halaman tidak memanjang. */}
      <ol aria-label={t('prio.rankTitle')} onMouseLeave={() => onHover(undefined)}
        className="-mx-2 flex max-h-[420px] min-h-0 flex-1 flex-col overflow-y-auto lg:max-h-none">
        {list.map((r) => {
          const n = mas.get(r.kalurahan)!.length;
          const on = r.kalurahan === sel;
          return (
            <li key={r.kalurahan}>
              <button type="button" aria-pressed={on} onClick={() => onPick(r.kalurahan)}
                onMouseEnter={() => onHover(r.kalurahan)} onFocus={() => onHover(r.kalurahan)} onBlur={() => onHover(undefined)}
                className={cn('grid w-full cursor-pointer grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-none px-3 py-2.5 text-left transition-shadow focus-visible:outline-2 focus-visible:outline-focus',
                  on ? 'shadow-[inset_3px_0_0_var(--accent)]' : r.kalurahan === hover ? 'shadow-[inset_3px_0_0_var(--border)]' : 'hover:shadow-[inset_3px_0_0_var(--border)]')}>
                <span className="row-span-2 text-xs font-medium text-muted tabular-nums">{r.rank}</span>
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate text-sm font-medium text-heading">{r.kalurahan}</span>
                  <span className="truncate text-xs text-muted">{r.kecamatan}</span>
                </span>
                <span className="text-sm font-medium text-heading tabular-nums">{Math.round(r.skor)}</span>
                <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-default">
                  <span className="block h-full rounded-full" style={{ width: `${Math.max(3, r.skor)}%`, background: classOf(r.skor) }} />
                </span>
                {/* Jumlah dimensi bermasalah: 3+ merah (kandidat penanganan terpadu), sama dengan lencana di matriks permasalahan. */}
                <span title={t('ms.count')} className={cn('justify-self-end text-xs tabular-nums',
                  n >= 3 ? 'font-medium text-danger' : n ? 'text-heading' : 'text-subtle')}>
                  <span className="sr-only">{t('ms.count')}: </span>{n}
                </span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="py-10 text-center text-sm text-muted">{t('prio.noMatch')}</li>}
      </ol>
    </Panel>
  );
}
