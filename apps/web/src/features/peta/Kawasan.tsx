import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/lib/Api';
import { fmt } from '@/lib/Format';
import { useT } from '@/lib/Preferensi';
import type { KawasanKab, KawasanProps } from '@/lib/Tipe';

/** Layer kawasan strategis yang dianalisis overlay; popup fitur layer ini memuat temuan kawasan. */
export const GRUP: readonly string[] = ['kawasan-strategis', 'aerotropolis', 'geopark'] satisfies KawasanProps['grup'][];
export const PERMUKIMAN = 'Permukiman dan Tempat Kegiatan';
/** Indeks gabungan InaRISK; dipakai sebagai satu angka ringkas bahaya di tabel pembanding. */
export const MULTI = 'Multi-Bahaya';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
/** Bagi aman: penyebut 0 (kawasan di luar batas kabupaten, layer kosong) = 0. */
const per = (v: number, ha: number) => (ha ? v / ha : 0);

/** Angka pembanding kabupaten dengan definisi yang sama dengan profil kawasan. */
export const kabRingkas = (kab: KawasanKab) => ({
  permukiman: per(kab.tutupan[PERMUKIMAN] ?? 0, sum(kab.tutupan)) * 100,
  multi: per(kab.tinggi[MULTI] ?? 0, kab.luasHa) * 100,
  kerapatan: per(sum(kab.jalan), kab.luasHa / 100),
});

/**
 * Profil terukur satu kawasan dibanding kabupaten. Semua persentase dibagi luas kawasan yang berada di dalam kabupaten
 * (jumlah irisan kalurahan), bukan luas poligon: zona radius 15 km Aerotropolis sebagian berada di luar batas dan di laut.
 * - Tutupan lahan: pangsa luas per kelas dan location quotient LQ = (pangsa kelas di kawasan) / (pangsa kelas di kabupaten);
 *   LQ > 1 berarti kelas itu lebih terkonsentrasi di kawasan daripada rata-rata kabupaten.
 * - Bahaya: % luas berkelas Tinggi per jenis (InaRISK), pembanding % kabupaten.
 * - Fasilitas: jumlah titik dan kerapatan per 1.000 ha; jalan: panjang dan kerapatan km/km².
 */
export function profil(k: KawasanProps, kab: KawasanKab) {
  const inHa = k.kalurahan.reduce((s, x) => s + x.ha, 0);
  const tot = sum(k.tutupan);
  const kabTot = sum(kab.tutupan);
  const tutupan = Object.entries(k.tutupan)
    .map(([kelas, ha]) => {
      const kabShare = per(kab.tutupan[kelas] ?? 0, kabTot);
      return { kelas, ha, pct: per(ha, tot) * 100, lq: kabShare ? per(ha, tot) / kabShare : null };
    })
    .sort((a, b) => b.ha - a.ha);
  const bahaya = Object.entries(k.tinggi)
    .map(([jenis, ha]) => ({ jenis, ha, pct: per(ha, inHa) * 100, kabPct: per(kab.tinggi[jenis] ?? 0, kab.luasHa) * 100 }))
    .sort((a, b) => b.pct - a.pct);
  const fasilitas = Object.entries(kab.fasilitas)
    .sort((a, b) => b[1] - a[1])
    .map(([jenis, kabN]) => ({ jenis, n: k.fasilitas[jenis] ?? 0, per1000: per(k.fasilitas[jenis] ?? 0, inHa) * 1000, kab: per(kabN, kab.luasHa) * 1000 }));
  const jalanKm = sum(k.jalan);
  return {
    inHa, tutupan, bahaya, fasilitas, jalanKm,
    permukiman: tutupan.find((t) => t.kelas === PERMUKIMAN)?.pct ?? 0,
    multi: bahaya.find((b) => b.jenis === MULTI)?.pct ?? 0,
    kerapatan: per(jalanKm, inHa / 100),
    kabKerapatan: kabRingkas(kab).kerapatan,
  };
}
export type Profil = ReturnType<typeof profil>;

/** Kelas tutupan paling terkonsentrasi (LQ tertinggi di antara kelas yang menutup >= 5% kawasan), null bila tidak ada LQ >= 1,2. */
export const konsentrasi = (p: Profil) =>
  p.tutupan.filter((x) => x.pct >= 5 && (x.lq ?? 0) >= 1.2).sort((a, b) => b.lq! - a.lq!)[0] ?? null;

/** Jenis bahaya tinggi terluas selain indeks gabungan. */
export const bahayaUtama = (p: Profil) => p.bahaya.find((b) => b.jenis !== MULTI && b.pct > 0) ?? null;

const r1 = (v: number) => fmt(Math.round(v * 10) / 10);
const r2 = (v: number) => fmt(Math.round(v * 100) / 100);

/**
 * Temuan overlay satu kawasan strategis di popup peta (pengganti halaman Kawasan Strategis): kesesuaian pola ruang, tutupan
 * paling terkonsentrasi (LQ), dan bahaya tinggi terluas, masing-masing dibanding kabupaten. Angka dari /stats/kawasan,
 * diminta saat popup kawasan pertama kali dibuka; hasilnya di-cache per versi data di server.
 */
export function KawasanInfo({ id }: { id: string | number }) {
  const t = useT();
  const q = useQuery({ queryKey: ['kawasan'], queryFn: endpoints.kawasan, staleTime: 3600_000 });
  const f = q.data?.kawasan.features.find((x) => String(x.properties.id) === String(id));
  if (q.isError || (q.data && !f)) return null;
  let items: string[] = [];
  if (f) {
    const k = f.properties, kab = q.data!.kabupaten, p = profil(k, kab), kon = konsentrasi(p), bu = bahayaUtama(p);
    items = [
      k.tidakSesuai === null ? t('kw.f.ruangNa') : t('kw.f.ruang', { pct: r1(k.tidakSesuai), kab: kab.tidakSesuai === null ? t('kw.na') : `${r1(kab.tidakSesuai)}%` }),
      kon ? t('kw.f.lq', { kelas: kon.kelas, pct: r1(kon.pct), lq: r2(kon.lq!) }) : t('kw.f.lqNone'),
      bu ? t('kw.f.bahaya', { jenis: bu.jenis, pct: r1(bu.pct), kab: r1(bu.kabPct) }) : t('kw.f.bahayaNone'),
      ...(k.grup === 'geopark' ? [t('kw.note.geositeOne')] : []),
    ];
  }
  return (
    <section aria-label={t('kw.findings')} className="flex flex-col gap-1.5 border-t border-separator px-3.5 py-2 text-xs leading-snug text-heading">
      <h3 className="font-medium">{t('kw.findings')}</h3>
      {f ? (
        <ul className="flex list-disc flex-col gap-1 pl-4">{items.map((s) => <li key={s}>{s}</li>)}</ul>
      ) : <p className="text-muted">{t('common.loading')}</p>}
    </section>
  );
}
