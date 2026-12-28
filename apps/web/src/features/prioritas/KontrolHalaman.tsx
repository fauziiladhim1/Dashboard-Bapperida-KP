import { ArrowDownToLine, ArrowRight, FileText } from '@gravity-ui/icons';
import { Button, buttonVariants } from '@heroui/react';
import { cn } from '@/lib/Utilitas';
import { Link, useLocation } from 'react-router';
import { YearSelect } from '@/components/common/PilihRentangTahun';
import { useT } from '@/lib/Preferensi';

/**
 * Aksi di kepala halaman (slot kanan `PageHeader`, sama dengan Ringkasan): tahun, unduh CSV, dan tautan ke Data dan metode.
 * Urutan seperti halaman lain: filter | aksi sekunder | aksi primer di ujung kanan.
 */
export default function KontrolHalaman({ years, tahun, onYear, onCsv }: {
  years: number[]; tahun?: number; onYear: (y: number) => void; onCsv: () => void;
}) {
  const t = useT();
  const { search } = useLocation();
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <YearSelect years={years} value={tahun} onChange={onYear} className="flex-1 sm:flex-none" />
      <span aria-hidden className="mx-1 hidden h-6 w-px bg-separator sm:block" />
      <Button variant="secondary" onPress={onCsv} className="max-sm:flex-1"><ArrowDownToLine className="size-4" />{t('prio.csv')}</Button>
      <Link to={{ pathname: '/prioritas/metode', search }} className={cn(buttonVariants(), 'group max-sm:flex-1')}>
        <FileText className="size-4" />{t('nav.metode')}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
