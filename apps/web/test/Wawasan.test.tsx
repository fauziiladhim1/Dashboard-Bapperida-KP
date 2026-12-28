import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '@/app/Aplikasi';
import { HazardExposure } from '@/features/overview/Wawasan';
import { CardStyleProvider } from '@/components/common/GayaKartu';
import { PrefsProvider } from '@/lib/Preferensi';
import { mockApi } from './Bantuan';

const wrap = (ui: ReactNode) =>
  render(<QueryClientProvider client={createQueryClient()}><PrefsProvider><MemoryRouter>{ui}</MemoryRouter></PrefsProvider></QueryClientProvider>);

describe('kartu keterpaparan bahaya', () => {
  it('keterpaparan: multi-bahaya jadi ringkasan, jenis lain jadi baris tabel', async () => {
    mockApi({ 'GET /stats/exposure': [
      { jenis: 'Multi-Bahaya', sekolah: 233, faskes: 35, wisata: 102, jalanKm: 555.6, permukimanHa: 7923.5 },
      { jenis: 'Banjir', sekolah: 53, faskes: 10, wisata: 16, jalanKm: 95.5, permukimanHa: 931.3 },
    ] });
    wrap(<HazardExposure />);
    // Angka ringkasan = AnimatedNumber (di jsdom tetap 0); ringkasan ada = 5 ukuran termasuk Wisata.
    expect(await screen.findByRole('rowheader', { name: 'Banjir' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Total di dalam zona multi-bahaya/ })).toBeInTheDocument();
    // Tabel (lebar) dan daftar (sempit) sama-sama dirender, CSS container query memilih salah satu.
    // Jenis bahaya -> peta dengan raster jenis itu menyala.
    for (const a of screen.getAllByRole('link', { name: 'Banjir' })) expect(a).toHaveAttribute('href', '/peta?layer=potensi-bencana&bahaya=Banjir');
    expect(screen.queryByRole('rowheader', { name: 'Multi-Bahaya' })).not.toBeInTheDocument();
  });

  it('transparansi: angka terpapar disertai "dari N (p%)" dari total objek sejenis di wilayah', async () => {
    const total = { sekolah: 400, faskes: 50, wisata: 0, jalanKm: 1000, permukimanHa: 20000 };
    mockApi({ 'GET /stats/exposure': [
      { jenis: 'Multi-Bahaya', sekolah: 100, faskes: 1, wisata: 0, jalanKm: 250, permukimanHa: 1000, total },
      { jenis: 'Banjir', sekolah: 40, faskes: 0, wisata: 0, jalanKm: 0, permukimanHa: 0, total },
    ] });
    wrap(<HazardExposure />);
    expect(await screen.findByText('dari 400 (25%)')).toBeInTheDocument();
    expect(screen.getByText('dari 1.000 km (25%)')).toBeInTheDocument();
    expect(screen.getByText('dari 50 (2%)')).toBeInTheDocument();
    // Penyebut 0 (tak ada objek wisata di wilayah): tanpa keterangan, bukan "dari 0".
    expect(screen.queryByText(/^dari 0/)).toBeNull();
    // Sel tabel: keterangan yang sama sebagai tooltip.
    expect(document.querySelector('[title="dari 400 (10%)"]')).not.toBeNull();
  });

  it('penempatan dari Edit ringkasan: panorama = tanpa ringkasan; stack = daftar selalu tampil', async () => {
    mockApi({ 'GET /stats/exposure': [
      { jenis: 'Multi-Bahaya', sekolah: 1, faskes: 1, wisata: 1, jalanKm: 1, permukimanHa: 1 },
      { jenis: 'Banjir', sekolah: 2, faskes: 1, wisata: 1, jalanKm: 1, permukimanHa: 1 },
    ] });
    const r = wrap(<CardStyleProvider value={{ arrange: 'panorama' }}><HazardExposure legend="Per jenis" /></CardStyleProvider>);
    expect(await screen.findByRole('rowheader', { name: 'Banjir' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Total di dalam zona multi-bahaya/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Per jenis' })).toBeInTheDocument();
    r.unmount();
    const { container } = wrap(<CardStyleProvider value={{ arrange: 'stack' }}><HazardExposure /></CardStyleProvider>);
    await screen.findAllByRole('link', { name: 'Banjir' });
    expect(container.querySelector('table')).not.toHaveClass('@xl:table');
    expect(container.querySelector('ul')!.parentElement).not.toHaveClass('@xl:hidden');
  });
});
