import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Kapital hanya huruf pertama ("Tata Ruang" -> "Tata ruang"); singkatan semua-kapital (SRS, PJU) dibiarkan. */
export const sentenceCase = (s: string) =>
  s.split(' ').map((w, i) => (i === 0 ? w[0]!.toUpperCase() + w.slice(1) : /^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ');

/** Sel CSV; teks berawalan = + - @ tab/CR diberi ' agar tidak dijalankan sebagai rumus di Excel (sama dengan csvCell API). */
export const csvCell = (v: unknown) => {
  const s = v == null ? '' : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Unduh baris (baris pertama = kepala kolom) sebagai berkas CSV. */
export const downloadCsv = (filename: string, rows: unknown[][]) => {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' })),
    download: filename.toLowerCase().replace(/\s+/g, '-'),
  });
  a.click();
  URL.revokeObjectURL(a.href);
};
