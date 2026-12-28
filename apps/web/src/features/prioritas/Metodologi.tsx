import { Book, FileText } from '@gravity-ui/icons';
import { Panel } from '@/components/common/Panel';
import type { Key as TKey } from '@/lib/Terjemahan';
import { useT } from '@/lib/Preferensi';
import type { PrioritySettings } from '@/lib/Pengaturan';

/** Dua metode utama + rujukan jurnal utamanya (kuartil SJR: Social Indicators Research Q1, Geographical Analysis Q1). */
const MAIN = [
  ['skor', 'Greco dkk. (2019), Social Indicators Research', '10.1007/s11205-017-1832-9'],
  ['lisa', 'Anselin (1995), Geographical Analysis', '10.1111/j.1538-4632.1995.tb00338.x'],
] as const;
const LIMITS = [1, 2, 3, 4, 5, 6, 7] as const;
const METHOD = ['unit', 'masalah', 'skor', 'miskin', 'jalan', 'bahaya', 'akses', 'sekolah', 'ruang', 'peta', 'klassen', 'lisa'] as const;
/** Rujukan jurnal (Q1–Q2), ditampilkan apa adanya (tidak diterjemahkan); DOI ditautkan. */
const REFS: [string, string?][] = [
  ['Greco, S., Ishizaka, A., Tasiou, M., & Torrisi, G. (2019). On the Methodological Framework of Composite Indices: A Review of the Issues of Weighting, Aggregation, and Robustness. Social Indicators Research, 141(1), 61–94.', '10.1007/s11205-017-1832-9'],
  ['Anselin, L. (1995). Local Indicators of Spatial Association: LISA. Geographical Analysis, 27(2), 93–115.', '10.1111/j.1538-4632.1995.tb00338.x'],
  ['Moran, P. A. P. (1950). Notes on Continuous Stochastic Phenomena. Biometrika, 37(1/2), 17–23.', '10.2307/2332142'],
];
/** Buku dan pedoman pendukung (bukan jurnal). */
const BOOKS: [string, string?][] = [
  ['OECD & JRC. (2008). Handbook on Constructing Composite Indicators: Methodology and User Guide. Paris: OECD Publishing.', '10.1787/9789264043466-en'],
  ['Klaassen, L. H. (1965). Area Economic and Social Redevelopment: Guidelines for Programmes. Paris: OECD.'],
  ['Rondinelli, D. A. (1985). Applied Methods of Regional Analysis: The Spatial Dimensions of Development Policy. Boulder: Westview Press.'],
  ['Bappenas & BPS. (2015). Indeks Pembangunan Desa 2014: Tingkat Perkembangan Desa di Indonesia. Jakarta: Bappenas.'],
];

/** Metode utama (kartu), rincian teknis (lipat), batasan, lalu rujukan sebagai teks di samping: hanya satu kartu. */
export default function Metodologi({ gabungan, aturan }: { gabungan: string; aturan: PrioritySettings }) {
  const t = useT();
  const doiLink = (doi: string) => <a href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">doi.org/{doi}</a>;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <Panel lead icon={FileText} title={t('prio.mainTitle')} subtitle={t('prio.mainSub')} className="lg:col-span-8">
        <ol className="flex flex-col divide-y divide-border">
          {MAIN.map(([k, cite, doi], i) => (
            <li key={k} className="flex gap-3 py-4 first:pt-0">
              <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-heading tabular-nums">{i + 1}</span>
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="section-title">{t(`prio.main.${k}` as TKey)}</h3>
                <p className="text-sm leading-6 text-heading">{t(`prio.main.${k}.d` as TKey)}</p>
                <p className="text-xs leading-5 text-muted">{cite} {doiLink(doi)}</p>
              </div>
            </li>
          ))}
        </ol>
        {/* Metode pendukung: <details> bawaan, tertutup agar kartu tidak padat. */}
        <details className="border-t border-border pt-4">
          <summary className="cursor-pointer rounded text-sm font-medium text-heading focus-visible:outline-2 focus-visible:outline-focus">{t('prio.techDetail')}</summary>
          <dl className="mt-4 flex flex-col divide-y divide-border">
            {METHOD.map((k) => (
              <div key={k} className="grid gap-1 py-3 first:pt-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <dt className="text-sm font-medium text-heading">{t(`prio.md.${k}` as TKey)}</dt>
                <dd className="text-sm leading-6 text-heading">{t(`prio.md.${k}.d` as TKey, { gabungan, min: aturan.minJalanKm, tahun: aturan.miskinSebanding })}</dd>
              </div>
            ))}
          </dl>
        </details>
        {/* Batasan sebagai butir terpisah: tiap butir satu kelemahan yang memengaruhi cara membaca hasil. */}
        <section className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="section-title">{t('prio.limTitle')}</h3>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-6 text-heading marker:text-muted">
            {LIMITS.map((k) => <li key={k}>{t(`prio.lim.${k}` as TKey)}</li>)}
          </ul>
        </section>
      </Panel>
      {/* Rujukan dalam kartu, sejajar kartu metode: semua isi halaman memakai bingkai kartu yang sama. */}
      <Panel icon={Book} title={t('prio.refs')} className="lg:col-span-4">
        {([['prio.refsJournal', REFS], ['prio.refsBook', BOOKS]] as const).map(([label, list]) => (
          <section key={label} className="flex flex-col gap-2">
            <h3 className="section-title">{t(label)}</h3>
            <ol className="flex list-decimal flex-col gap-2 pl-4 text-xs leading-5 text-muted marker:text-muted">
              {list.map(([ref, doi]) => <li key={ref}>{ref}{doi && <> {doiLink(doi)}</>}</li>)}
            </ol>
          </section>
        ))}
      </Panel>
    </div>
  );
}
