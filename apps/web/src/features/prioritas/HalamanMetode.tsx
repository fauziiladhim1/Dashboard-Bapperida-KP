import { ArrowLeft } from '@gravity-ui/icons';
import { buttonVariants, Card } from '@heroui/react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/KepalaHalaman';
import { Loading } from '@/components/common/Memuat';
import { useT } from '@/lib/Preferensi';
import DataWilayah from './DataWilayah';
import Metodologi from './Metodologi';
import { usePrioritas } from './DataPrioritas';

/**
 * Data dan metode Pengembangan Wilayah: tabel rinci per kecamatan dan kalurahan (dengan banding), lalu metodologi dan sumber.
 * Memakai bobot baku (setara); skenario sensitivitas hanya di peta halaman utama.
 */
export default function HalamanMetode() {
  const t = useT();
  const { rows, kl, li, mas, kecs, st, gabungan, pending } = usePrioritas('seimbang');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [cmp, setCmp] = useState<string[]>([]);
  const kec = params.get('kec') ?? undefined;
  const setKec = (v?: string) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (v) n.set('kec', v); else n.delete('kec');
    return n;
  }, { replace: true });
  // Memilih kalurahan membuka profilnya di halaman utama, tahun ikut terbawa.
  const pick = (k: string) => {
    const n = new URLSearchParams(params);
    n.delete('kec');
    n.set('kal', k);
    navigate(`/prioritas?${n}`);
  };

  // Kembali ke halaman utama dengan tahun yang sama; saringan kecamatan halaman ini tidak dibawa.
  const back = new URLSearchParams(params);
  back.delete('kec');

  // Judul + tombol kembali di kepala halaman (slot aksi `PageHeader`), seperti halaman lain.
  const header = (
    <PageHeader title={t('head.metode')} crumb={t('nav.metode')} parent={{ label: t('nav.priority'), href: '/prioritas' }} action={
      <Link to={{ pathname: '/prioritas', search: back.size ? `?${back}` : '' }} className={buttonVariants({ variant: 'secondary' })}>
        <ArrowLeft className="size-4" />{t('prio.back')}
      </Link>
    } />
  );
  if (pending) return <>{header}<Loading /></>;
  if (!rows.length) return <>{header}<Card className="card-pad"><p className="py-12 text-center text-sm text-muted">{t('prio.none')}</p></Card></>;

  return (
    <>
      {header}
      <div className="lazy-in flex flex-col gap-4">
        <DataWilayah rows={rows} kecs={kecs} kl={kl.q} li={li} mas={mas} kec={kec} onKec={setKec} onPick={pick} cmp={cmp} onCmp={setCmp} />
        <Metodologi gabungan={gabungan} aturan={st!.prioritas} />
      </div>
    </>
  );
}
