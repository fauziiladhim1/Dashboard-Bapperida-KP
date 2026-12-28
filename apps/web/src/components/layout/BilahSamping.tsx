import { ArrowRightFromSquare, BarsDescendingAlignLeft, Database, FileText, Gear, LayoutCellsLarge, MapPin, Persons } from '@gravity-ui/icons';
import { ScrollShadow } from '@heroui/react';
import type { ReactElement } from 'react';
import { Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { NavLink, useLocation } from 'react-router';
import { Tip } from '@/components/common/Petunjuk';
import { Logo } from '@/components/layout/Logo';
import { can } from '@/hooks/Autentikasi';
import type { Key } from '@/lib/Terjemahan';
import { usePrefs } from '@/lib/Preferensi';
import type { Role, User } from '@/lib/Tipe';
import { cn } from '@/lib/Utilitas';

/** `head`: judul halaman (lebih deskriptif dari label menu, yang tetap dipakai di breadcrumb). */
type NavItem = { to: string; label: Key; head: Key; icon: typeof MapPin; roles?: Role[] };

/** Menu utama dikelompokkan menurut fungsi: ikhtisar, analisis wilayah, pengelolaan data. */
const GROUPS: { label: Key; items: NavItem[] }[] = [
  { label: 'nav.sectionOverview', items: [{ to: '/', label: 'nav.overview', head: 'nav.overview', icon: LayoutCellsLarge }] },
  { label: 'nav.sectionAnalysis', items: [
    { to: '/peta', label: 'nav.map', head: 'head.map', icon: MapPin },
    { to: '/prioritas', label: 'nav.priority', head: 'head.priority', icon: BarsDescendingAlignLeft },
  ] },
  { label: 'nav.sectionData', items: [{ to: '/data', label: 'nav.data', head: 'head.data', icon: Database }] },
];
const MAIN = GROUPS.flatMap((g) => g.items);
const ADMIN: NavItem[] = [
  { to: '/pengguna', label: 'nav.users', head: 'head.users', icon: Persons, roles: ['superadmin'] },
  { to: '/log', label: 'nav.log', head: 'head.log', icon: FileText, roles: ['superadmin', 'editor'] },
];
const ACCOUNT: NavItem = { to: '/akun', label: 'nav.account', head: 'head.account', icon: Gear };
export const NAV = [...MAIN, ...ADMIN, ACCOUNT];

export const isActive = (to: string, path: string) => (to === '/' ? path === '/' : path.startsWith(to));

/**
 * Tautan menu: blok 40px (sama dengan tinggi tombol aplikasi), teks 14px, ikon 20px; aktif = blok gradien bersudut 10px.
 * Tata letak sama di kedua mode, jadi ikon tidak berpindah saat menu diperkecil/diperbesar: blok selalu mulai 20px dari
 * tepi panel dengan ikon 10px di dalamnya (pusat ikon 40px = tengah rel ringkas 80px). Mode ringkas hanya menyempitkan
 * blok jadi 40px; label tetap ada dan tertutup tepi blok yang bergerak, ditambah pudar agar sisa hurufnya tidak terlihat.
 * Ritme kisi 4px: item 40 + jarak 4, judul kelompok 28 + 12 di atasnya; seluruh menu ±620px, muat di layar laptop 768px.
 */
const linkClass = (active: boolean, collapsed?: boolean) =>
  // Ikon sedikit membesar saat diarahkan (transform saja, durasi pendek).
  cn('mx-5 flex h-10 items-center gap-3 overflow-hidden rounded-control px-2.5 text-sm whitespace-nowrap',
    'transition-[width,color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:scale-110',
    collapsed ? 'w-10' : 'w-[calc(100%-2.5rem)]',
    active ? 'nav-active font-medium' : 'text-nav-link hover:bg-default hover:text-heading');

/** Label menu: pudar bersamaan dengan tepi blok yang menutupnya (opacity saja). */
const labelClass = (collapsed?: boolean) =>
  // Tanpa elipsis: blok tautan (overflow-hidden) yang memotong, jadi selama animasi huruf tersingkap tanpa "…" yang ikut bergeser.
  cn('transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', collapsed && 'opacity-0');

/**
 * Judul kelompok, rata kiri dengan tepi ikon (30px); mode ringkas = garis pemisah setinggi judul, jadi menu di bawahnya
 * tidak bergeser naik-turun. Garis 40px berpusat di rel ringkas 80px.
 */
const Section = ({ label, collapsed }: { label: string; collapsed?: boolean }) => (
  // Judul kelompok: 12px sentence case warna redam, jarak 12px dari kelompok sebelumnya (hierarki: kelompok > item).
  <li className="relative mt-3 h-7 px-7.5 text-xs leading-7 font-medium whitespace-nowrap text-nav-section first:mt-0">
    <span aria-hidden={collapsed} className={labelClass(collapsed)}>{label}</span>
    {/* Garis berganti dengan judul secara berurutan (hilang cepat saat diperbesar, muncul setelah judul pudar saat
        diperkecil) agar tidak sesaat tampak mencoret judul. */}
    <span aria-hidden className={cn('absolute left-5 top-1/2 h-px w-10 bg-separator transition-opacity duration-150', collapsed ? 'delay-150' : 'opacity-0')} />
  </li>
);

type Props = { user: User; onLogout: () => void; onNavigate?: () => void; showBrand?: boolean; collapsed?: boolean };

/** Sidebar kiri FreeDash: section, menu, pengaturan akun & keluar; `collapsed` = hanya ikon (80px). */
export function Sidebar({ user, onLogout, onNavigate, showBrand, collapsed }: Props) {
  const { t } = usePrefs();
  const { pathname } = useLocation();
  const admin = ADMIN.filter((n) => !n.roles || can(user, ...n.roles));

  // Mode ringkas (hanya ikon): nama menu lewat tooltip di kanan, gaya sama dengan tooltip mode gelap/terang di header.
  // Pembungkus Tip selalu ada (dimatikan saat lebar) agar tautan tidak dipasang ulang dan transisi lebarnya jalan.
  const tip = (label: string, el: ReactElement) => <Tip label={label} side="right" disabled={!collapsed}>{el}</Tip>;
  const item = ({ to, label, icon: Icon }: NavItem) => {
    const active = isActive(to, pathname);
    return (
      <li key={to}>
        {/* Link react-aria (bukan NavLink): Tooltip HeroUI butuh anak pressable; navigasi lewat RouterProvider di AppShell. */}
        {tip(t(label), (
          <AriaLink href={to} onPress={onNavigate} aria-label={t(label)} aria-current={active ? 'page' : undefined} className={linkClass(active, collapsed)}>
            <Icon className="size-5 shrink-0" aria-hidden />
            <span aria-hidden className={labelClass(collapsed)}>{t(label)}</span>
          </AriaLink>
        ))}
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      {showBrand && (
        <NavLink to="/" onClick={onNavigate} className="flex h-20 shrink-0 items-center gap-3 border-b border-border px-7.5">
          <Logo size={36} />
          <span className="min-w-0 leading-tight">
            <span className="block break-words text-sm font-medium text-heading">{t('app.name')}</span>
            <span className="block break-words text-xs text-muted">{t('app.region')}</span>
          </span>
        </NavLink>
      )}
      <ScrollShadow hideScrollBar className="min-h-0 flex-1 pt-3 pb-4">
        <nav aria-label={t('nav.main')}>
          <ul className="flex flex-col gap-1">
            {GROUPS.map((g) => [<Section key={g.label} label={t(g.label)} collapsed={collapsed} />, ...g.items.map(item)])}
            {admin.length > 0 && <Section label={t('nav.sectionAdmin')} collapsed={collapsed} />}
            {admin.map(item)}
            <Section label={t('nav.sectionAccount')} collapsed={collapsed} />
            {item(ACCOUNT)}
            <li>
              {tip(t('common.logout'), (
                <AriaButton onPress={onLogout} aria-label={t('common.logout')}
                  className={cn(linkClass(false, collapsed), 'cursor-pointer hover:text-danger')}>
                  <ArrowRightFromSquare className="size-5 shrink-0" aria-hidden />
                  <span aria-hidden className={labelClass(collapsed)}>{t('common.logout')}</span>
                </AriaButton>
              ))}
            </li>
          </ul>
        </nav>
      </ScrollShadow>
    </div>
  );
}
