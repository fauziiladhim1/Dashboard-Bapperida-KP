import { Table } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Panel } from '@/components/common/Panel';
import { YearSelect } from '@/components/common/YearRange';
import { endpoints } from '@/lib/api';
import { fmt } from '@/lib/format';
import { useT } from '@/lib/prefs';
import { useSettings } from '@/lib/settings';
import type { KecPoint, StatRow } from '@/lib/types';
import { useYear } from '@/lib/year-range';

type KecRow = StatRow & { kecamatan: string };
type Val = { v: number; tahun?: number; n: number } | null;
export type Prio = { kecamatan: string; miskin: Val; jalan: Val; bahaya: Val; skor: number };

/**
 * Peringkat kecamatan: tiap indikator dinormalisasi min–max (0–1) antarkecamatan, skor = rata-rata indikator yang
 * tersedia × 100 (bobot sama). Kemiskinan & jalan = tahun berdata terakhir <= `tahun` per kecamatan.
 * ponytail: bobot sama & jiwa miskin absolut; ganti ke % penduduk miskin / bobot AHP bila data dan keputusan Bapperida ada.
 */
export function prioritas(ts: KecPoint[], tinggi: KecRow[], kalurahan: KecRow[], tahun: number | undefined, gabungan: string): Prio[] {
  const kecs = [...new Set(kalurahan.map((r) => r.kecamatan))];
  const last = (k: string, ok: (p: KecPoint) => boolean) =>
    ts.filter((p) => p.kecamatan === k && (tahun === undefined || p.tahun <= tahun) && ok(p)).sort((a, b) => b.tahun - a.tahun)[0];
  const rows = kecs.map((k) => {
    const m = last(k, (p) => p.miskin > 0);
    const j = last(k, (p) => p.jalanKm > 0);
    const nKal = kalurahan.filter((r) => r.kecamatan === k).reduce((s, r) => s + r.count, 0);
    const nTinggi = tinggi.filter((r) => r.kecamatan === k && r.key !== gabungan).reduce((s, r) => s + r.count, 0);
    return {
      kecamatan: k,
      miskin: m ? { v: m.miskin, tahun: m.tahun, n: 0 } : null,
      jalan: j ? { v: (j.jalanRusakKm / j.jalanKm) * 100, tahun: j.tahun, n: 0 } : null,
      bahaya: nKal ? { v: nTinggi / nKal, n: 0 } : null,
      skor: 0,
    };
  });
  const keys = ['miskin', 'jalan', 'bahaya'] as const;
  for (const key of keys) {
    const vs = rows.flatMap((r) => (r[key] ? [r[key].v] : []));
    const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
    for (const r of rows) if (r[key]) r[key].n = hi > lo ? (r[key].v - lo) / (hi - lo) : 0;
  }
  for (const r of rows) {
    const ns = keys.flatMap((k) => (r[k] ? [r[k].n] : []));
    r.skor = ns.length ? (ns.reduce((a, b) => a + b, 0) / ns.length) * 100 : 0;
  }
  return rows.sort((a, b) => b.skor - a.skor || a.kecamatan.localeCompare(b.kecamatan));
}

/** Nilai + batang tipis (posisi relatif antarkecamatan), agar kolom bisa dipindai tanpa membaca angka. */
function Cell({ val, text }: { val: Val; text: (v: number) => string }) {
  if (!val) return <span className="text-muted">—</span>;
  return (
    <div className="min-w-28">
      <span className="tabular-nums">{text(val.v)}</span>
      {val.tahun !== undefined && <span className="ml-1 text-xs text-muted">({val.tahun})</span>}
      <div aria-hidden className="mt-1 h-1 rounded-full bg-default"><div className="h-1 rounded-full bg-accent/60" style={{ width: `${val.n * 100}%` }} /></div>
    </div>
  );
}

export default function PrioritasPage() {
  const t = useT();
  const { years, tahun, set } = useYear();
  const gabungan = useSettings().data?.keterpaparan.zona.gabungan ?? '';
  const ts = useQuery({ queryKey: ['timeseries-kec'], queryFn: endpoints.timeseriesKec });
  const tinggi = useQuery({ queryKey: ['stats-kec', 'potensi-bencana', 'tinggi'], queryFn: () => endpoints.statsKec('potensi-bencana', { by: 'jenis_bahaya', where: 'kelas', eq: 'Tinggi' }) });
  const kal = useQuery({ queryKey: ['stats-kec', 'batas-administrasi'], queryFn: () => endpoints.statsKec('batas-administrasi') });
  const rows = ts.data && tinggi.data && kal.data ? prioritas(ts.data, tinggi.data, kal.data, tahun, gabungan) : [];
  const pending = ts.isPending || tinggi.isPending || kal.isPending;

  return (
    <Panel title={t('prio.title')} subtitle={t('prio.sub')} action={<YearSelect years={years} value={tahun} onChange={set} />}
      foot={t('prio.method', { gabungan })}>
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label={t('prio.title')} className="min-w-[720px]">
            <Table.Header>
              <Table.Column className="w-12">#</Table.Column>
              <Table.Column isRowHeader>{t('prio.kec')}</Table.Column>
              <Table.Column>{t('prio.poor')}</Table.Column>
              <Table.Column>{t('prio.road')}</Table.Column>
              <Table.Column>{t('prio.hazard')}</Table.Column>
              <Table.Column>{t('prio.score')}</Table.Column>
            </Table.Header>
            <Table.Body renderEmptyState={() => <p className="py-12 text-center text-sm text-muted">{pending ? t('common.loading') : t('prio.none')}</p>}>
              {rows.map((r, i) => (
                <Table.Row key={r.kecamatan} id={r.kecamatan}>
                  <Table.Cell><span className={i < 3 ? 'font-medium text-accent-text' : 'text-muted'}>{i + 1}</span></Table.Cell>
                  <Table.Cell>
                    <Link to={`/?kec=${encodeURIComponent(r.kecamatan)}${tahun ? `&tahun=${tahun}` : ''}`} aria-label={t('prio.open', { name: r.kecamatan })}
                      className="font-medium text-heading hover:text-accent-text hover:underline">{r.kecamatan}</Link>
                  </Table.Cell>
                  <Table.Cell><Cell val={r.miskin} text={(v) => fmt(v)} /></Table.Cell>
                  <Table.Cell><Cell val={r.jalan} text={(v) => `${fmt(Math.round(v * 10) / 10)}%`} /></Table.Cell>
                  <Table.Cell><Cell val={r.bahaya} text={(v) => fmt(Math.round(v * 10) / 10)} /></Table.Cell>
                  <Table.Cell><span className="text-base font-medium tabular-nums text-heading">{Math.round(r.skor)}</span></Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
    </Panel>
  );
}
