import { Card, Tabs } from '@heroui/react';
import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/KepalaHalaman';
import { Loading } from '@/components/common/Memuat';
import { useT } from '@/lib/Preferensi';
import { downloadCsv } from '@/lib/Utilitas';
import { KEYS, LABEL, PRESETS, SCENARIOS, skor } from './Perhitungan';
import { modeKec, ROMAN } from './KomponenBersama';
import PolaSpasial from './PolaSpasial';
import Permasalahan from './PermasalahanWilayah';
import DaftarPeringkat from './DaftarPeringkat';
import Peta, { type View } from './PetaPrioritasWilayah';
import ProfilKalurahan from './ProfilKalurahan';
import KontrolHalaman from './KontrolHalaman';
import { usePrioritas } from './DataPrioritas';

/**
 * Pengembangan Wilayah dalam tiga tab (gaya Tabs menu Pengguna): Peta (peta + daftar peringkat, profil kalurahan di bawahnya), Permasalahan, Pola spasial. Label tab pendek agar ketiganya muat di layar 390px.
 * Tab aktif ada di URL (?tab=), jadi tampilan bisa ditautkan. Memilih kalurahan dari tab mana pun membuka tab peta agar
 * profilnya langsung terlihat. Tabel rinci dan metodologi ada di /prioritas/metode. Semua angka dihitung dari
 * /stats/prioritas dan pengaturan `prioritas` di DB (lihat usePrioritas), jadi hasil analisis mengikuti data terbaru.
 * Bobot selalu setara (baku OECD & JRC, 2008); skenario 40/20 hanya dipakai untuk rentang peringkat (uji kepekaan) di profil.
 */
const TABS = ['peta', 'masalah', 'pola'] as const;
type Tab = (typeof TABS)[number];

export default function HalamanPrioritas() {
  const t = useT();
  const [view, setView] = useState<View>('skor');
  // Kalurahan di bawah kursor, dibagi peta dan Daftar peringkat: sorot di satu tempat terlihat di tempat lain.
  const [hover, setHover] = useState<string>();
  const { geo, base, w, rows, kl, li, mo, mas, years, tahun, set, pending } = usePrioritas('seimbang');
  // Kalurahan dan kecamatan di URL (?kal=, ?kec=): tampilan bisa ditautkan dan dibagikan.
  const [params, setParams] = useSearchParams();
  const picked = params.get('kal') ?? undefined;
  const kec = params.get('kec') ?? undefined;
  const setParam = (k: string, v?: string) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (v) n.set(k, v); else n.delete(k);
    return n;
  }, { replace: true });
  const tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab') as Tab : 'peta';
  const setTab = (k: Tab) => setParam('tab', k === 'peta' ? undefined : k);
  // Pilih kalurahan = buka tab peta (tab bawaan, tanpa ?tab=) sekaligus, agar profilnya terlihat.
  const pick = (v: string) => setParams((p) => {
    const n = new URLSearchParams(p);
    n.set('kal', v);
    n.delete('tab');
    return n;
  }, { replace: true });
  const showOnMap = (m: View) => { setView(m); setTab('peta'); };

  // Peringkat tiap kalurahan pada kelima skenario: rentang lo–hi = kepekaan peringkat terhadap pilihan bobot.
  const ranks = useMemo(() => {
    const per = SCENARIOS.map((p) => new globalThis.Map(skor(base, PRESETS[p]).map((r) => [r.kalurahan, r.rank])));
    return (k: string) => per.map((m) => m.get(k)!);
  }, [base]);

  // Judul halaman dirender di sini (bukan di AppShell), seperti Ringkasan: kontrol tahun/CSV/metode di slot kanannya.
  const header = (action?: ReactNode) => <PageHeader title={t('head.priority')} crumb={t('nav.priority')} action={action} />;
  if (pending) return <>{header()}<Loading /></>;
  const hi60 = rows.filter((r) => r.skor >= 60);
  if (!rows.length) return <>{header()}<Card className="card-pad"><p className="py-12 text-center text-sm text-muted">{t('prio.none')}</p></Card></>;
  const sel = rows.find((r) => r.kalurahan === picked) ?? rows[0]!;

  const csv = () => downloadCsv(`prioritas-kalurahan${tahun ? `-${tahun}` : ''}.csv`, [
    [t('common.no'), t('prio.kal'), t('prio.kec'), t('prio.poor'), t('prio.change'), t('prio.road'), `${t('prio.hazard')} (${t('prio.hazardUnit')})`, t('prio.access'), t('prio.school'), t('prio.ruang'),
      t('prio.slum'), t('prio.score'), t('prio.typology'), t('prio.cluster'), t('ms.count'), ...KEYS.map((k) => t('prio.weightFor', { name: t(LABEL[k]) }))],
    ...rows.map((r) => {
      const k = kl.q.get(r.kalurahan);
      return [r.rank, r.kalurahan, r.kecamatan, r.miskin?.v, r.tren && Math.round(r.tren.pct * 10) / 10, r.jalan && Math.round(r.jalan.v * 10) / 10,
        r.bahaya && Math.round(r.bahaya.v * 100) / 100, r.akses?.v, r.sekolah, r.ruang, r.kumuhHa, Math.round(r.skor), k && ROMAN[k - 1], li.get(r.kalurahan)!.c,
        mas.get(r.kalurahan)!.length, ...KEYS.map((x) => w[x])];
    }),
  ]);

  return (
    <>
    {header(<KontrolHalaman years={years} tahun={tahun} onYear={set} onCsv={csv} />)}
    {/* Tab seperti menu Pengguna: daftar tab di atas, satu panel berisi kartu-kartu berjarak 16px (gap-4). */}
    <Tabs aria-label={t('nav.priority')} selectedKey={tab} onSelectionChange={(k) => setTab(k as Tab)} className="lazy-in flex flex-col gap-4">
      <Tabs.ListContainer className="w-full sm:w-fit">
        <Tabs.List>
          {TABS.map((k) => <Tabs.Tab key={k} id={k}>{t(`prio.tab.${k}`)}<Tabs.Indicator /></Tabs.Tab>)}
        </Tabs.List>
      </Tabs.ListContainer>
      <Tabs.Panel id={tab} className="flex flex-col gap-4 p-0">

      {/* Ruang kerja GIS: peta (8/12) + Daftar peringkat (4/12) setinggi peta, lalu profil kalurahan terpilih selebar penuh. */}
      {tab === 'peta' && <>
        <div className="grid items-stretch gap-4 lg:grid-cols-12">
          <Peta className="lg:col-span-8" geo={geo.data!} rows={rows} sel={sel.kalurahan} hover={hover} onHover={setHover} kec={kec} view={view} onView={setView}
            note={<>
              {/* Temuan: kalurahan paling mendesak dan sebaran skor 60+. Sumber/tanggal data tidak ditulis di menu ini. */}
              <span>{t('prio.mapLead', { name: rows[0]!.kalurahan, kec: rows[0]!.kecamatan, skor: Math.round(rows[0]!.skor) })}</span>{' '}
              <span>{hi60.length ? t('prio.mapHi', { n: hi60.length, kec: modeKec(hi60) }) : t('prio.mapHiNone')}</span>
            </>}
            w={w} kl={kl} li={li} onPick={pick} onClearKec={() => setParam('kec', undefined)} />
          <DaftarPeringkat className="lg:col-span-4 lg:h-0 lg:min-h-full lg:overflow-hidden" rows={rows} mas={mas} sel={sel.kalurahan} hover={hover} onHover={setHover}
            onPick={(k) => setParam('kal', k)} kec={kec} onKec={(k) => setParam('kec', k)} />
        </div>
        <ProfilKalurahan row={sel} rows={rows} n={rows.length} span={ranks(sel.kalurahan)} tahun={tahun} q={kl.q.get(sel.kalurahan)} kab={kl.kab}
          lisa={li.get(sel.kalurahan)!} ms={mas.get(sel.kalurahan)!} />
      </>}

      {tab === 'masalah' && <section id="prio-masalah" aria-label={t('ms.title')} className="flex flex-col gap-4">
        <Permasalahan rows={rows} mas={mas} li={li} kec={kec} onKec={(k) => setParam('kec', k)} sel={sel.kalurahan} onPick={pick} onShow={showOnMap} />
      </section>}

      {tab === 'pola' && <section id="prio-pola" aria-label={t('prio.tab.pola')} className="flex flex-col gap-4">
        <PolaSpasial rows={rows} kl={kl} li={li} mo={mo} sel={sel.kalurahan} onPick={pick} onShow={showOnMap} />
      </section>}
      </Tabs.Panel>
    </Tabs>
    </>
  );
}
