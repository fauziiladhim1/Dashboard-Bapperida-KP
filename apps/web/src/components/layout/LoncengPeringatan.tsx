import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, ChevronRight } from '@gravity-ui/icons';
import { Button, Dropdown, Label } from '@heroui/react';
import { m } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { UrgencyBadge } from '@/components/common/LencanaUrgensi';
import { canEdit, useMe } from '@/hooks/Autentikasi';
import { endpoints } from '@/lib/Api';
import { fmt } from '@/lib/Format';
import { Tip } from '@/components/common/Petunjuk';
import { useT } from '@/lib/Preferensi';
import { URGENCIES, type Urgency } from '@/lib/Urgensi';

/**
 * Lonceng peringatan di header: jumlah fitur yang perlu tindak lanjut (urgensi tinggi, atau keputusan/notulensi yang
 * belum diproses). Bukan status baca: angka turun hanya bila fitur diputuskan "Diproses".
 * Pilih item = buka notulensi & keputusan fitur itu di menu Data (viewer: detail fitur, hanya baca).
 */
const MORE = '__more';

export function AlertBell() {
  const t = useT();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [isOpen, setOpen] = useState(false);
  // ponytail: polling 60 dtk; ganti ke SSE/websocket bila peringatan harus muncul seketika.
  const { data } = useQuery({ queryKey: ['alerts'], queryFn: endpoints.alerts, refetchInterval: 60_000 });
  const count = data?.count ?? 0;
  const items = data?.items ?? [];
  const label = t('alert.open', { n: count });
  const open = (key: string) => {
    if (key === MORE) return navigate(`/data/${items[0]!.slug}`);
    // Kunci selalu dari item menu yang sedang tampil.
    const a = items.find((i) => i.id === key)!;
    navigate(`/data/${a.slug}?${canEdit(me) ? 'keputusan' : 'edit'}=${a.id}`);
  };
  // Atribut yang sama di semua item (mis. semua ruas, Rusak Berat, Tinggi) ditulis sekali di kepala, bukan diulang tiap baris.
  const same = (f: (a: (typeof items)[number]) => unknown) => items.length > 1 && items.every((a) => f(a) === f(items[0]!));
  const sameLayer = same((a) => a.layer);
  const sameKondisi = same((a) => a.kondisi);
  const sameKep = same((a) => a.keputusan ?? null);
  const sameUrg = same((a) => a.urgensi) && URGENCIES.includes(items[0]?.urgensi as Urgency);
  const common = [sameLayer && items[0]!.layer, sameKondisi && items[0]!.kondisi, sameUrg && `${t('urg.label')} ${t(`urg.${items[0]!.urgensi}` as Parameters<typeof t>[0])}`, sameKep && (items[0]!.keputusan ?? t('alert.undecided'))].filter(Boolean).join(', ');

  return (
    <Dropdown isOpen={isOpen} onOpenChange={setOpen}>
      <Tip label={label}>
        <Button isIconOnly variant="ghost" aria-label={label} className="relative ml-auto shrink-0">
          {/* Lonceng bergoyang sekali & angka muncul pelan tiap jumlah peringatan berubah (key = count). */}
          <m.span key={count} className="grid" initial={{ rotate: 0 }} animate={count > 0 ? { rotate: [0, 14, -10, 6, 0] } : undefined}
            transition={{ duration: 0.6, ease: 'easeInOut' }} style={{ transformOrigin: '50% 10%' }}>
            <Bell className="size-5" />
          </m.span>
          {count > 0 && (
            <m.span key={`n${count}`} aria-hidden initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="absolute -top-0.5 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-none font-medium text-white tabular-nums ring-2 ring-background dark:text-[#2a0710]">
              {count > 99 ? '99+' : count}
            </m.span>
          )}
        </Button>
      </Tip>
      {/* Kolom: kepala & aksi bawah tetap, hanya daftar yang digulir (bukan popover + daftar = dua scroll). */}
      <Dropdown.Popover placement="bottom end" className="alert-popover flex w-[24rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0">
        <div className="flex shrink-0 flex-col gap-1 border-b border-separator px-4 pt-4 pb-3">
          <p className="flex items-center justify-between gap-3">
            <span className="text-base font-medium text-heading">{t('alert.title')}</span>
            {count > 0 && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-xs font-medium text-danger tabular-nums">{t('alert.count', { n: fmt(count) })}</span>}
          </p>
          {common && <p className="text-sm leading-5 text-muted">{t('alert.common', { v: common })}</p>}
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">{t('alert.empty')}</p>
        ) : (
          <Dropdown.Menu aria-label={t('alert.title')} onAction={(k) => open(String(k))}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]">
            {items.map((a, i) => (
              <Dropdown.Item key={a.id} id={a.id} textValue={a.label} className="shrink-0 items-start gap-3 rounded-lg px-2.5 py-2.5">
                {/* Nomor urut = urutan daftar (terbaru/terpenting dulu), sejajar baris pertama. */}
                <span aria-hidden className="w-5 shrink-0 pt-px text-right text-xs font-medium text-muted tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-start gap-2">
                    <Label className="line-clamp-2 min-w-0 flex-1 text-sm leading-5 font-medium text-heading">{a.label}</Label>
                    {!sameUrg && URGENCIES.includes(a.urgensi as Urgency) && <UrgencyBadge short value={a.urgensi as Urgency} />}
                  </span>
                  {!(sameLayer && sameKondisi && sameKep) && (
                    <span className="truncate text-xs text-muted">
                      {[!sameLayer && a.layer, !sameKondisi && a.kondisi, !sameKep && (a.keputusan ?? t('alert.undecided'))].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {a.catatan && <span className="line-clamp-2 text-xs leading-5 text-muted">{a.catatan}</span>}
                </span>
                <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        )}
        {/* Sisa peringatan: satu aksi ke menu Data, di luar daftar agar selalu terlihat. */}
        {count > items.length && (
          <button type="button" onClick={() => { setOpen(false); open(MORE); }}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border-t border-separator px-4 py-3 text-sm font-medium text-accent-text transition-colors hover:bg-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
            {t('alert.more', { n: fmt(count - items.length) })}<ArrowRight aria-hidden className="size-4" />
          </button>
        )}
      </Dropdown.Popover>
    </Dropdown>
  );
}
