import { ArrowDown, ArrowUp, ArrowUpRight } from '@gravity-ui/icons';
import { Card } from '@heroui/react';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { Link } from 'react-router';
import { CardFoot, CardNote, IconChip, useCardStyle } from '@/components/common/GayaKartu';
import { AnimatedNumber } from '@/components/common/Animasi';
import { usePrefs } from '@/lib/Preferensi';
import { cn } from '@/lib/Utilitas';

/** Kartu KPI Ringkasan, dipakai juga halaman lain (Pengembangan Wilayah) agar kartunya sama persis. Tanpa grafik/peta, jadi ringan diimpor. */
export type KpiProps = {
  icon: ComponentType<SVGProps<SVGSVGElement>>; label: string;
  /** `null` = tidak ada data (bukan nol): tampil "—" dan teks "belum ada data". */
  value: number | null; format: (n: number) => string; sub?: string; empty?: string; loading?: boolean;
  /** Angka utama berarti peringatan (mis. ruas rusak berat): merah, sama dengan Headline tone="bad". */
  tone?: 'bad';
  /** Perubahan dibanding periode sebelumnya; `bad` = naik itu buruk (merah). */
  delta?: { text: string; up: boolean; bad: boolean }; children?: ReactNode;
  /** Seluruh kartu jadi tautan (mis. ke Peta dengan layer KPI menyala), tanpa tombol di dalam kartu. */
  to?: string;
  /** Kartu selebar baris: rincian (`children`) selalu di bawah angka utama, memakai seluruh lebar kartu. */
  wide?: boolean;
  /** Tanpa angka utama di kartu: grafik di `children` sudah memuatnya (mis. total di tengah donut). */
  bare?: boolean;
  /** Keterangan bawah bawaan; `false` = isi kartu sudah memasang `CardFoot` sendiri (mis. Kondisi jalan). */
  foot?: ReactNode | false;
};

/**
 * Angka utama KPI + baris pembanding/keterangan. Kartu biasa 34px tanpa margin atas (jarak dari header diatur `gap`
 * kartu); `big` = ukuran kartu hero (penduduk miskin), dengan margin atas sendiri.
 */
export function KpiFigure({ value, format, sub, empty, delta, loading, tone, big }: Omit<KpiProps, 'icon' | 'label' | 'children' | 'to' | 'wide' | 'bare' | 'foot'> & { big?: boolean }) {
  const { t } = usePrefs();
  const Arrow = delta?.up ? ArrowUp : ArrowDown;
  const SIZE = big ? 'mt-2 text-[44px] sm:text-[56px]' : 'text-[34px]';
  return (
    <>
      {loading ? (
        // Skeleton setinggi angka asli (44/56px hero) + baris pembanding kosong: data tiba tanpa menggeser isi kartu.
        <>
          <span aria-busy className={cn('skeleton block w-32 rounded-lg', big ? 'mt-2 h-11 sm:h-14' : 'h-9')} />
          <div aria-hidden className="mt-3 min-h-[1lh] text-xs" />
        </>
      ) : value === null ? (
        <p className={cn('font-heading leading-none font-medium text-subtle', SIZE)}>—</p>
      ) : (
        <AnimatedNumber value={value} format={format} className={cn('font-heading block leading-none font-medium tracking-[-0.03em] tabular-nums', SIZE, tone === 'bad' && value > 0 ? 'text-danger' : 'text-heading')} />
      )}
      {!loading && (value === null ? <p className="mt-2 text-xs text-muted">{empty ?? t('ov.noData')}</p> : (
        // Baris pembanding selalu setinggi satu baris (kosong pun), agar legenda di bawahnya sejajar antar kartu sebaris.
        <div className="mt-3 flex min-h-[1lh] flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          {delta && (
            // Pembanding tanpa latar (gaya kartu analitik): panah + teks berwarna arah baik/buruk.
            <span className={cn('inline-flex items-center gap-1 font-medium', delta.bad ? 'text-danger' : 'text-success')}>
              <Arrow className="size-3" aria-hidden />{delta.text}
            </span>
          )}
          {sub && <span className="text-muted">{sub}</span>}
        </div>
      ))}
    </>
  );
}

/** Label KPI: tautan ke Peta bila `to` diisi (panah muncul saat diarahkan). */
function KpiLabel({ label, to, className }: { label: string; to?: string; className?: string }) {
  const arrow = <ArrowUpRight aria-hidden className="size-4 shrink-0 text-accent opacity-40 transition group-hover/title:translate-x-0.5 group-hover/title:-translate-y-0.5 group-hover/title:opacity-100 group-focus-visible/title:opacity-100" />;
  return (
    // Judul KPI = judul kartu lain (`card__title`): ukuran & tebal sama di seluruh Ringkasan.
    <p className={cn('card__title text-balance', className)}>
      {to ? (
        <Link to={to} className="group/title inline-flex items-center gap-1.5 rounded-sm transition-colors hover:text-accent-text">
          {label}{arrow}
        </Link>
      ) : label}
    </p>
  );
}

/**
 * Header kartu Ringkasan: chip ikon + judul, setinggi chip (36px). Sama dengan header `Panel`. Judul, ikon, dan catatan
 * pengganti dari "Edit ringkasan" (CardStyle) menimpa bawaan.
 */
export function KpiHead({ icon, label, to }: Pick<KpiProps, 'icon' | 'label' | 'to'>) {
  const { title } = useCardStyle();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-9 items-center gap-3"><IconChip icon={icon} /><KpiLabel label={title || label} to={to} /></div>
      <CardNote />
    </div>
  );
}

/**
 * Kartu KPI bento. Pola semua kartu Ringkasan: padding `.card-pad` (20px ponsel, 24px ≥640px; juga `Panel`, hero & tile KPI baru), jarak antarblok 16px; header (chip + judul), angka utama,
 * baris keterangan, lalu rincian. Tata letak isi mengikuti lebar KARTU (container query), bukan layar: kartu ⅓/½
 * bertumpuk, kartu ⅔/penuh = angka di kolom kiri, rincian memakai sisa lebar. Jadi isi tetap pas saat lebar kartu
 * diubah di "Edit ringkasan".
 */
export function Kpi({ icon, label, children, to, wide, bare, foot, ...figure }: KpiProps) {
  const showChildren = !figure.loading && figure.value !== null && children;
  // Penempatan isi dari "Edit ringkasan": berdampingan (mulai kartu ±448px), bertumpuk, atau grafik di atas angka.
  const { arrange = 'auto' } = useCardStyle();
  const body = {
    auto: cn('flex-col', !wide && '@2xl:flex-row @2xl:items-start @2xl:gap-8'),
    side: '@md:flex-row @md:items-start @md:gap-8 flex-col',
    stack: 'flex-col',
    chartFirst: 'flex-col-reverse',
    // Template khusus KPI kustom; di kartu Kpi biasa = bertumpuk (rincian selebar kartu).
    hero: 'flex-col', donut: 'flex-col', panorama: 'flex-col',
  }[arrange];
  const fig = { auto: '@2xl:w-56 @2xl:shrink-0', side: '@md:w-56 @md:shrink-0', stack: '', chartFirst: '', hero: '', donut: '', panorama: '' }[arrange];
  return (
    <Card className="card-pad @container h-full gap-4">
      <KpiHead icon={icon} label={label} to={to} />
      <div className={cn('flex flex-1 gap-4', body)}>
        {bare && figure.loading ? <span aria-busy className="skeleton block h-56 w-full rounded-xl" />
          // `bare`: angka utama hanya bila tidak ada data, agar keterangan "belum ada data" tetap tampil.
          : (!bare || figure.value === null) && <div className={fig}><KpiFigure {...figure} /></div>}
        {showChildren && <div className="flex min-w-0 flex-1 flex-col">{children}</div>}
      </div>
      {foot !== false && <CardFoot className="mt-auto">{foot}</CardFoot>}
    </Card>
  );
}

