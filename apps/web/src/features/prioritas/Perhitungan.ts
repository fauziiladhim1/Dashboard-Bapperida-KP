/**
 * Metode Analisis Prioritas: indikator per kalurahan, indeks komposit (OECD & JRC, 2008), tipologi Klassen,
 * Moran's I global dan LISA (Anselin, 1995), serta kelas kuantil. Murni perhitungan, tanpa React.
 * Aturan yang bergantung pada data (tahun sebanding, ruas minimum) datang dari pengaturan `prioritas` di DB, bukan konstanta.
 */
import type { Key as TKey } from '@/lib/Terjemahan';
import type { PrioritySettings } from '@/lib/Pengaturan';
import type { KalProps } from '@/lib/Tipe';

export type Val = { v: number; tahun?: number; n: number } | null;
export const KEYS = ['miskin', 'jalan', 'bahaya', 'akses'] as const;
export type Key = (typeof KEYS)[number];
export type Weights = Record<Key, number>;
/** Perubahan jiwa miskin dua tahun berturut yang sebanding: a = tahun `dari`, b = tahun `ke`. */
export type Tren = { dari: number; ke: number; a: number; b: number; pct: number };
export type Base = {
  kalurahan: string; kecamatan: string; luasHa: number; kumuhHa: number; tetangga: string[]; tren: Tren | null;
  ruang: number | null; sekolah: number | null; permukimanHa: number; fasilitas: Record<string, number>;
  /** Panjang ruas kabupaten tersurvei dan yang rusak (km): untuk persen jalan tidak mantap yang dibobot panjang di tingkat kecamatan/kabupaten. */
  jalanKm: number; rusakKm: number;
} & Record<Key, Val>;
export type Prio = Base & { skor: number; pts: Record<Key, number>; rank: number };

/**
 * Bobot mengikuti OECD & JRC (2008) dan Greco dkk. (2019): tanpa dasar empiris/kesepakatan pemangku kepentingan untuk
 * membedakan indikator, bobot setara (25%) adalah baku: keempat dimensi dianggap sama penting. Skenario lain bukan
 * pilihan kebijakan, melainkan uji sensitivitas: satu indikator 40%, sisanya 20%, untuk melihat seberapa stabil
 * peringkat. Bobot bebas (slider) sengaja tidak disediakan: bobot tanpa dasar tidak dianjurkan kedua rujukan.
 */
export const PRESETS = {
  seimbang: { miskin: 25, jalan: 25, bahaya: 25, akses: 25 },
  kemiskinan: { miskin: 40, jalan: 20, bahaya: 20, akses: 20 },
  infrastruktur: { miskin: 20, jalan: 40, bahaya: 20, akses: 20 },
  bencana: { miskin: 20, jalan: 20, bahaya: 40, akses: 20 },
  akses: { miskin: 20, jalan: 20, bahaya: 20, akses: 40 },
} satisfies Record<string, Weights>;
export type Preset = keyof typeof PRESETS;
export const SCENARIOS = Object.keys(PRESETS) as Preset[];

export const LABEL: Record<Key, TKey> = { miskin: 'prio.poor', jalan: 'prio.road', bahaya: 'prio.hazard', akses: 'prio.access' };
/** Warna indikator di batang sumbangan: empat rona berbeda yang tetap terbaca di tema terang dan gelap. */
export const COLOR: Record<Key, string> = { miskin: '#d9774f', jalan: '#5b8fc7', bahaya: '#c79a2a', akses: '#4f9a7c' };
/** Kelas skor (interval 20) dengan palet sekuensial yang sama dengan choropleth kemiskinan di Peta. */
export const CLASSES = ['#fef0d9', '#fdcc8a', '#fc8d59', '#e34a33', '#b30000'];
export const classOf = (skor: number) => CLASSES[Math.min(4, Math.floor(skor / 20))]!;
export const NODATA = '#d4d4d4';

/** Kuadran Klassen: 1 tinggi & di atas laju kabupaten, 2 rendah & di atas laju, 3 rendah & di bawah laju, 4 tinggi & di bawah laju. */
export const quadrant = (x: number, y: number, mx: number, my: number) => (x >= mx ? (y >= my ? 1 : 4) : y >= my ? 2 : 3);
export const KLASSEN_COLOR = ['#b30000', '#f28e2b', '#7fb2d5', '#f2d27a'];

export type Lisa = 'HH' | 'HL' | 'LH' | 'LL' | 'ns';
export const LISAS: Lisa[] = ['HH', 'HL', 'LH', 'LL', 'ns'];
/** Warna klaster mengikuti konvensi peta LISA GeoDa. */
export const LISA_COLOR: Record<Lisa, string> = { HH: '#d7191c', HL: '#fdae61', LH: '#abd9e9', LL: '#2c7bb6', ns: '#ececec' };

/**
 * Indikator mentah per kalurahan + normalisasi min–max (0–1). Kemiskinan = jiwa miskin tahun berdata terakhir <= `tahun`.
 * Jalan = % panjang ruas kabupaten tersurvei yang rusak ringan/berat di kalurahan. Bahaya = Σ luas kelas Tinggi semua
 * jenis (tanpa `gabungan`) ÷ luas kalurahan, yaitu rata-rata banyaknya jenis bahaya tinggi yang menumpuk di satu lokasi.
 * Akses = jarak rata-rata permukiman ke fasilitas kesehatan terdekat (km, dibobot luas permukiman), dimensi pelayanan dasar
 * Indeks Pembangunan Desa; makin jauh makin prioritas. Perubahan jiwa miskin hanya dihitung mulai `miskinSebanding`
 * (definisi data sebelumnya berbeda); jalan kalurahan dengan ruas tersurvei < `minJalanKm` dianggap tanpa data.
 * ponytail: jiwa miskin absolut; ganti ke % penduduk miskin bila data penduduk per kalurahan masuk.
 */
export function indikator(kal: KalProps[], tahun: number | undefined, gabungan: string, { miskinSebanding, minJalanKm }: PrioritySettings): Base[] {
  const rows: Base[] = kal.map((k) => {
    const y = Object.keys(k.miskin).map(Number).filter((th) => tahun === undefined || th <= tahun).sort((a, b) => b - a)[0];
    const b = y === undefined ? undefined : k.miskin[y]!;
    const a = y !== undefined && y - 1 >= miskinSebanding ? k.miskin[y - 1] : undefined;
    const tinggi = Object.entries(k.tinggi).reduce((s, [jenis, ha]) => (jenis === gabungan ? s : s + ha), 0);
    return {
      kalurahan: k.kalurahan, kecamatan: k.kecamatan, luasHa: k.luasHa, kumuhHa: k.kumuhHa, tetangga: k.tetangga,
      miskin: b === undefined ? null : { v: b, tahun: y, n: 0 },
      tren: a ? { dari: y! - 1, ke: y!, a, b: b!, pct: ((b! - a) / a) * 100 } : null,
      jalan: k.jalanKm >= minJalanKm ? { v: (k.rusakKm / k.jalanKm) * 100, n: 0 } : null,
      bahaya: k.luasHa > 0 ? { v: tinggi / k.luasHa, n: 0 } : null,
      akses: k.faskesKm === null ? null : { v: k.faskesKm, n: 0 },
      ruang: k.tidakSesuai, sekolah: k.sekolahKm, permukimanHa: k.permukimanHa, fasilitas: k.fasilitas,
      jalanKm: k.jalanKm, rusakKm: k.rusakKm,
    };
  });
  for (const key of KEYS) {
    const vs = rows.flatMap((r) => (r[key] ? [r[key].v] : []));
    const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
    for (const r of rows) if (r[key]) r[key].n = hi > lo ? (r[key].v - lo) / (hi - lo) : 0;
  }
  return rows;
}

/** Skor = rata-rata tertimbang indikator yang tersedia × 100; `pts` = sumbangan tiap indikator (jumlahnya = skor). */
export function skor(rows: Base[], w: Weights): Prio[] {
  const out = rows.map((r) => {
    const total = KEYS.reduce((s, k) => s + (r[k] ? w[k] : 0), 0);
    const pts = Object.fromEntries(KEYS.map((k) => [k, total ? ((r[k]?.n ?? 0) * w[k] * 100) / total : 0])) as Record<Key, number>;
    return { ...r, pts, skor: KEYS.reduce((s, k) => s + pts[k], 0), rank: 0 };
  });
  out.sort((a, b) => b.skor - a.skor || a.kalurahan.localeCompare(b.kalurahan));
  out.forEach((r, i) => { r.rank = i + 1; });
  return out;
}

/**
 * Tipologi Klassen kemiskinan (Prawoto & Basuki untuk kantong kemiskinan Kulon Progo): tingkat = jiwa miskin terhadap
 * rata-rata kalurahan, laju = perubahan % terhadap laju kabupaten (Σ tahun `ke` ÷ Σ tahun `dari` − 1).
 */
export function klassen(rows: Base[]) {
  const pts = rows.filter((r) => r.tren);
  const sum = (f: (tr: Tren) => number) => pts.reduce((s, r) => s + f(r.tren!), 0);
  const avg = sum((tr) => tr.b) / pts.length;
  const kab = (sum((tr) => tr.b) / sum((tr) => tr.a) - 1) * 100;
  const q = new globalThis.Map(pts.map((r) => [r.kalurahan, quadrant(r.tren!.b, r.tren!.pct, avg, kab)]));
  return { pts, avg, kab, q, tren: pts[0]?.tren };
}

/**
 * Local Moran's I (Anselin, 1995) pada skor prioritas: bobot queen (batas bersinggungan) dibakukan per baris, uji
 * permutasi bersyarat 999 kali dengan benih tetap agar hasil sama tiap dibuka; p semu dua sisi <= `alpha` = klaster.
 */
export function lisa(rows: Prio[], alpha = 0.05, perms = 999) {
  const at = new globalThis.Map(rows.map((r, i) => [r.kalurahan, i]));
  const mean = rows.reduce((s, r) => s + r.skor, 0) / rows.length;
  const sd = Math.sqrt(rows.reduce((s, r) => s + (r.skor - mean) ** 2, 0) / rows.length);
  const z = rows.map((r) => (sd ? (r.skor - mean) / sd : 0));
  let seed = 20261207;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  return new globalThis.Map(rows.map((r, i): [string, { c: Lisa; p: number }] => {
    const nb = r.tetangga.map((k) => at.get(k)).filter((j) => j !== undefined);
    const lag = nb.reduce((s, j) => s + z[j]!, 0) / (nb.length || 1);
    const I = Math.abs(z[i]! * lag);
    const pool = z.filter((_, j) => j !== i);
    let hit = 0;
    for (let k = 0; k < perms && I; k++) {
      let s = 0;
      for (let m = 0; m < nb.length; m++) {
        const j = m + Math.floor(rnd() * (pool.length - m));
        [pool[m], pool[j]] = [pool[j]!, pool[m]!];
        s += pool[m]!;
      }
      if (Math.abs((z[i]! * s) / nb.length) >= I) hit++;
    }
    const p = I ? (hit + 1) / (perms + 1) : 1;
    const c = p > alpha ? 'ns' : (`${z[i]! > 0 ? 'H' : 'L'}${lag > 0 ? 'H' : 'L'}` as Lisa);
    return [r.kalurahan, { c, p }];
  }));
}


/** Indikator tunggal yang bisa dipetakan dan diurutkan: empat indikator skor + jarak ke sekolah & ketidaksesuaian pola ruang (profil, tidak ikut skor). */
export const INDS = [...KEYS, 'sekolah', 'ruang'] as const;
export type Ind = (typeof INDS)[number];
export const IND_LABEL: Record<Ind, TKey> = { ...LABEL, sekolah: 'prio.school', ruang: 'prio.ruang' };
export const valueOf = (r: Base, m: Ind) => (m === 'ruang' || m === 'sekolah' ? r[m] : (r[m]?.v ?? null));

/** Batas kelas kuantil (5 kelas, masing-masing ±1/5 kalurahan): sebaran indikator berbeda-beda, interval tetap akan memampatkan warna. */
export const quantiles = (vs: number[]) => {
  const a = [...vs].sort((x, y) => x - y);
  return [0.2, 0.4, 0.6, 0.8].map((p) => a[Math.floor(p * (a.length - 1))]!);
};
export const classIdx = (v: number, br: number[]) => br.filter((b) => v > b).length;

/**
 * Moran's I global (Moran, 1950) satu indikator: bobot queen dibakukan per baris, hanya kalurahan berdata yang ikut.
 * I > E[I] = −1/(n−1) = nilai serupa bertetangga (mengelompok), I < E[I] = berselang-seling. p semu dua sisi dari 999
 * permutasi acak nilai antarkalurahan, benih tetap agar hasil sama tiap dibuka. Null bila data < 3 atau tanpa variasi.
 */
export function moran(rows: { kalurahan: string; tetangga: string[]; v: number | null }[], perms = 999) {
  const ok = rows.filter((r) => r.v !== null);
  const n = ok.length;
  const at = new globalThis.Map(ok.map((r, i) => [r.kalurahan, i]));
  const nb = ok.map((r) => r.tetangga.map((k) => at.get(k)).filter((j) => j !== undefined));
  const mean = ok.reduce((s, r) => s + r.v!, 0) / (n || 1);
  const z0 = ok.map((r) => r.v! - mean);
  const ss = z0.reduce((s, x) => s + x * x, 0);
  const s0 = nb.filter((j) => j.length).length;
  if (n < 3 || !ss || !s0) return null;
  const stat = (z: number[]) => (n / s0) * z.reduce((s, zi, i) => s + (nb[i]!.length ? (zi * nb[i]!.reduce((a, j) => a + z[j]!, 0)) / nb[i]!.length : 0), 0) / ss;
  const I = stat(z0);
  const e = -1 / (n - 1);
  let seed = 20261213;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const z = [...z0];
  let hit = 0;
  for (let k = 0; k < perms; k++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [z[i], z[j]] = [z[j]!, z[i]!];
    }
    if (Math.abs(stat(z) - e) >= Math.abs(I - e)) hit++;
  }
  return { I, e, p: (hit + 1) / (perms + 1), n };
}
export type Moran = ReturnType<typeof moran>;

/** Semua statistik permutasi (berat) sekaligus: dipanggil di Web Worker (PekerjaLisa.ts), atau langsung bila Worker tidak ada. */
export const spasial = (rows: Prio[]) => ({
  li: lisa(rows),
  mo: moran(rows.map((r) => ({ kalurahan: r.kalurahan, tetangga: r.tetangga, v: r.miskin?.v ?? null }))),
});

/** Dimensi permasalahan: enam indikator yang bisa dipetakan + kawasan kumuh (ada/tidak delineasi kumuh). */
export const MASALAH = [...INDS, 'kumuh'] as const;
export type Masalah = (typeof MASALAH)[number];

/**
 * Ambang masalah satu indikator: rata-rata + 1 simpangan baku (populasi) kalurahan berdata. Berbeda dengan kuantil,
 * jumlah yang ditandai tidak dipatok: sebaran rata → sedikit/tak ada, ada pencilan → hanya pencilannya.
 * ponytail: ambang statistik relatif; ganti per indikator dengan target RPJMD/SPM bila angka resminya tersedia.
 */
export const cutOf = (vs: number[]) => {
  if (!vs.length) return undefined;
  const mean = vs.reduce((a, b) => a + b, 0) / vs.length;
  return mean + Math.sqrt(vs.reduce((a, b) => a + (b - mean) ** 2, 0) / vs.length);
};

/**
 * Matriks permasalahan per kalurahan. Indikator dianggap masalah bila nilainya di atas cutOf() (semua indikator bermakna
 * "makin besar makin buruk"); kumuh = ada delineasi kawasan kumuh.
 */
export function masalah(rows: Base[]) {
  const cut = Object.fromEntries(INDS.map((m) => [m, cutOf(rows.flatMap((r) => { const v = valueOf(r, m); return v === null ? [] : [v]; }))])) as Record<Ind, number | undefined>;
  const has = (r: Base, m: Masalah) => {
    if (m === 'kumuh') return r.kumuhHa > 0;
    const v = valueOf(r, m);
    return v !== null && cut[m] !== undefined && v > cut[m];
  };
  return new globalThis.Map(rows.map((r) => [r.kalurahan, MASALAH.filter((m) => has(r, m))]));
}
