import { useContext, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Xmark } from '@gravity-ui/icons';
import { CalendarStateContext, RangeCalendarStateContext } from 'react-aria-components';
import { usePrefs } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';

/** Tombol petak: ukuran & sorot sama dengan sel tanggal kalender. */
const CELL = (on: boolean) => cn('h-11 rounded-xl text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-focus',
  on ? 'bg-accent font-medium text-accent-foreground' : 'text-heading hover:bg-default');
const HEAD = 'inline-flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-medium text-heading hover:bg-default focus-visible:outline-2 focus-visible:outline-focus';

/**
 * Header kalender (tanggal tunggal maupun rentang): klik nama bulan = petak 12 bulan, klik tahun = petak 12 tahun
 * (‹ › pindah 12 tahun), sama seperti memilih tanggal. Memilih hanya memindah bulan yang ditampilkan; tanggal tetap
 * dipilih di petak kalender. Panel menutupi seluruh kalender (header sendiri, tanpa menebak tinggi header bawaan);
 * induk kalender perlu `relative`.
 */
export function CalendarNav() {
  const { lang, t } = usePrefs();
  // Kedua context selalu dibaca (aturan hook); yang terisi = jenis kalender induknya.
  const single = useContext(CalendarStateContext);
  const range = useContext(RangeCalendarStateContext);
  const state = single ?? range;
  const [view, setView] = useState<'month' | 'year' | null>(null);
  const [page, setPage] = useState(0);
  if (!state) return null;
  const d = state.focusedDate;
  const name = (m: number) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', { month: 'long' }).format(new Date(2000, m - 1, 1));
  const start = Math.floor(d.year / 12) * 12 + page * 12;
  const pick = (p: { month?: number; year?: number }) => { state.setFocusedDate(d.set(p)); setView(p.year ? 'month' : null); setPage(0); };
  const toggle = (v: 'month' | 'year') => { setView((x) => (x === v ? null : v)); setPage(0); };
  return (
    <>
      <span className="flex flex-1 items-center gap-0.5">
        <button type="button" className={HEAD} aria-expanded={view === 'month'} aria-label={t('cal.month')} onClick={() => toggle('month')}>
          {name(d.month)}<ChevronDown className="size-3.5 text-muted" aria-hidden />
        </button>
        <button type="button" className={HEAD} aria-expanded={view === 'year'} aria-label={t('cal.year')} onClick={() => toggle('year')}>
          {d.year}<ChevronDown className="size-3.5 text-muted" aria-hidden />
        </button>
      </span>
      {view && (
        <div role="dialog" aria-label={t(view === 'month' ? 'cal.month' : 'cal.year')} className="absolute inset-0 z-20 flex flex-col gap-3 rounded-[inherit] bg-overlay p-3">
          <div className="flex h-8 items-center justify-between gap-1">
            {view === 'year' ? (
              <>
                <button type="button" className={HEAD} aria-label="‹" onClick={() => setPage((p) => p - 1)}><ChevronLeft className="size-4" /></button>
                <span className="text-sm font-medium text-heading tabular-nums">{start}–{start + 11}</span>
                <button type="button" className={HEAD} aria-label="›" onClick={() => setPage((p) => p + 1)}><ChevronRight className="size-4" /></button>
              </>
            ) : (
              <button type="button" className={HEAD} onClick={() => toggle('year')}>{d.year}<ChevronDown className="size-3.5 text-muted" aria-hidden /></button>
            )}
            <button type="button" className={HEAD} aria-label={t('common.close')} onClick={() => setView(null)}><Xmark className="size-4" /></button>
          </div>
          <div className="grid flex-1 grid-cols-3 content-center gap-1.5">
            {view === 'month'
              ? Array.from({ length: 12 }, (_, i) => (
                <button key={i} type="button" className={CELL(d.month === i + 1)} aria-pressed={d.month === i + 1} onClick={() => pick({ month: i + 1 })}>
                  {name(i + 1).slice(0, 3)}
                </button>
              ))
              : Array.from({ length: 12 }, (_, i) => start + i).map((y) => (
                <button key={y} type="button" className={CELL(d.year === y)} aria-pressed={d.year === y} onClick={() => pick({ year: y })}>{y}</button>
              ))}
          </div>
        </div>
      )}
    </>
  );
}
