import { useQueryClient } from '@tanstack/react-query';
import { ArrowRightFromSquare, Bars, ChevronDown, ChevronLeft, ChevronRight, Gear } from '@gravity-ui/icons';
import { Avatar, Button, Drawer, Dropdown, Label } from '@heroui/react';
import { RouterProvider } from 'react-aria-components';
import { AnimatePresence, m } from 'motion/react';
import { Suspense, useState } from 'react';
import { NavLink, useHref, useLocation, useNavigate, useOutlet } from 'react-router';
import { ErrorBoundary } from '@/app/BatasGalat';
import { Loading } from '@/components/common/Memuat';
import { PageHeader } from '@/components/common/KepalaHalaman';
import { Logo } from '@/components/layout/Logo';
import { EASE } from '@/components/common/Animasi';
import { AlertBell } from '@/components/layout/LoncengPeringatan';
import { Tip } from '@/components/common/Petunjuk';
import { GlobalSearch } from '@/components/layout/PencarianGlobal';
import { PrefControls } from '@/components/layout/KontrolPreferensi';
import { isActive, NAV, Sidebar } from '@/components/layout/BilahSamping';
import { endpoints } from '@/lib/Api';
import { usePrefs } from '@/lib/Preferensi';
import type { User } from '@/lib/Tipe';
import { cn } from '@/lib/Utilitas';

export function AppShell({ user }: { user: User }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const { t } = usePrefs();
  const [menuOpen, setMenuOpen] = useState(false);
  // Sidebar desktop bisa diperkecil jadi ikon saja; pilihan diingat per peramban.
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('sidebar') === 'collapsed'; } catch { return false; } });
  const toggleSidebar = () => setCollapsed((c) => {
    try { localStorage.setItem('sidebar', c ? 'expanded' : 'collapsed'); } catch { /* penyimpanan diblokir: tetap jalan tanpa ingatan */ }
    return !c;
  });

  // Halaman peta memakai seluruh lebar & tinggi layar di bawah header.
  const fullBleed = pathname.startsWith('/peta');
  // Ringkasan dan Pengembangan Wilayah merender PageHeader sendiri (dengan aksi di kanan); halaman lain memakai judul dari menu.
  const page = pathname === '/' || pathname.startsWith('/prioritas') ? undefined : NAV.find((n) => isActive(n.to, pathname));
  const initials =user.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  const logout = async () => {
    // Jaringan putus saat keluar: tetap bersihkan sesi lokal; cookie habis sendiri (8 jam) atau ditimpa login berikutnya.
    await endpoints.logout().catch(() => undefined);
    qc.clear();
    qc.setQueryData(['me'], null);
    navigate('/login');
  };

  return (
    <RouterProvider navigate={(to) => navigate(to)} useHref={useHref}>
    <div className="min-h-dvh bg-background">
      {/* Topbar FreeDash: 80px, latar solid (95% membuat isi yang digulir tembus), garis bawah tipis; area brand selebar sidebar. */}
      <header className="app-header sticky top-0 z-30 flex h-20 items-center border-b border-border bg-background">
        {/* Brand selebar sidebar + jarak 12px; tanpa latar agar tak menempel pada panel sidebar yang melayang. */}
        {/* Judul selalu dirender selebar tetap (192px) di dalam area ber-overflow-hidden: saat menu diperbesar, tepi kanan
            yang bergerak menyingkapnya seperti tirai, saat diperkecil menutupnya. Teks tidak pernah membungkus ulang atau
            muncul mendadak; 12px awalnya masih di dalam area ringkas (92px), jadi ikut memudar seperti label menu. pl-9 tetap: pusat logo 52px = pusat ikon menu (12px + 40px), logo tidak bergeser. */}
        <NavLink to="/" aria-label={collapsed ? `${t('app.name')} ${t('app.region')}` : undefined}
          className={cn('hidden h-full shrink-0 items-center gap-3 overflow-hidden pl-9 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:flex',
            collapsed ? 'w-[92px]' : 'w-[272px]')}>
          <Logo size={38} />
          <span aria-hidden={collapsed} className={cn('w-48 shrink-0 leading-tight transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', collapsed && 'opacity-0')}>
            <span className="block text-sm font-medium text-heading">{t('app.name')}</span>
            <span className="block text-xs text-muted">{t('app.region')}</span>
          </span>
        </NavLink>
        {/* min-w-0: kotak cari boleh menyempit di tablet, tidak mendorong menu akun keluar layar. */}
        <div className="flex min-w-0 flex-1 items-center gap-3 px-4 sm:px-6">
          <Button isIconOnly variant="ghost" onPress={() => setMenuOpen(true)} aria-label={t('nav.openMenu')} className="lg:hidden">
            <Bars className="size-5" />
          </Button>
          <PrefControls />
          {/* ponytail: di layar <640px kotak cari disembunyikan; tambahkan tombol ikon bila perlu cari dari HP. */}
          <GlobalSearch className="hidden max-w-[42rem] sm:flex" />
          {/* Lonceng peringatan tindak lanjut (ml-auto: lonceng + menu akun di ujung kanan). */}
          <AlertBell />
          {/* Menu akun: avatar + nama membuka pengaturan akun dan keluar. */}
          <Dropdown>
            <Tip label={t('nav.userMenuTip')}>
            <Button variant="ghost" aria-label={t('nav.userMenu')} className="gap-3 px-2 text-left">
              <Avatar size="sm" color="accent">
                <Avatar.Fallback className="text-xs font-medium">{initials}</Avatar.Fallback>
              </Avatar>
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-56 break-words text-sm font-medium text-heading">{user.name}</span>
                <span className="block text-xs text-muted">{t(`role.${user.role}`)}</span>
              </span>
              <ChevronDown className="hidden size-4 text-muted sm:block" aria-hidden />
            </Button>
            </Tip>
            <Dropdown.Popover placement="bottom end" className="min-w-56">
              <Dropdown.Menu aria-label={t('nav.userMenu')} onAction={(k) => (k === 'logout' ? logout() : navigate('/akun'))}>
                <Dropdown.Item id="account" textValue={t('nav.account')}>
                  <Gear className="size-4 text-muted" /><Label>{t('nav.account')}</Label>
                </Dropdown.Item>
                <Dropdown.Item id="logout" textValue={t('common.logout')} variant="danger">
                  <ArrowRightFromSquare className="size-4" /><Label>{t('common.logout')}</Label>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>
      </header>

      {/* Sidebar melayang: 12px dari header, tepi kiri & bawah; sudut 20px seperti kartu dasbor.
          Bayangan sama dengan panel layer peta (shadow-float) agar terpisah jelas dari peta di belakangnya; tema gelap ditambah garis tepi tipis. */}
      {/* Lebar panel tetap 260px; ringkas = clip-path memotong 180px dari kanan. Animasi clip-path hanya cat ulang,
          tanpa hitung ulang layout per frame seperti animasi width. Bayangan lewat drop-shadow di pembungkus karena
          box-shadow ikut terpotong clip-path. */}
      {/* Pembungkus tidak menerima klik (pointer-events-none): saat ringkas, 180px yang terpotong clip-path tidak boleh
          menghalangi konten di belakangnya. Hanya <aside> yang menerima klik, dan hit-test-nya ikut clip-path. */}
      <div className="pointer-events-none fixed top-[92px] bottom-3 left-3 z-20 hidden w-[260px] [filter:drop-shadow(1px_1px_7px_rgb(0_0_0/0.1))] lg:block dark:[filter:drop-shadow(0_0_1px_rgb(255_255_255/0.25))]">
        <aside className={cn('pointer-events-auto h-full overflow-hidden bg-surface transition-[clip-path] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          collapsed ? '[clip-path:inset(0_180px_0_0_round_20px)]' : '[clip-path:inset(0_0_0_0_round_20px)]')}>
          <div className={cn('h-full', collapsed && 'w-20')}>
            <Sidebar user={user} onLogout={logout} collapsed={collapsed} />
          </div>
        </aside>
      </div>
      {/* Tab perkecil/perbesar menempel di tepi kanan sidebar, tengah vertikal (seperti panel Google Maps).
          Di luar <aside> karena aside overflow-hidden; tengah sidebar = 50% + 40px (atas 92px, bawah 12px).
          Tanpa bayangan, warna sama dengan sidebar, dan menumpuk 1px di tepi sidebar agar tidak ada garis sambungan. */}
      <button type="button" onClick={toggleSidebar} aria-expanded={!collapsed} aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
        title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
        className={cn('fixed top-[calc(50%+40px)] z-20 hidden h-12 w-6 -translate-y-1/2 items-center justify-center rounded-r-lg bg-surface text-muted left-[271px] transition-[translate,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-heading focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none lg:flex',
          collapsed && '-translate-x-[180px]')}>
        {collapsed ? <ChevronRight className="size-4" aria-hidden /> : <ChevronLeft className="size-4" aria-hidden />}
      </button>

      <Drawer.Backdrop isOpen={menuOpen} onOpenChange={setMenuOpen}>
        <Drawer.Content placement="left" className="w-72">
          <Drawer.Dialog aria-label={t('nav.main')} className="h-full p-0">
            <Sidebar user={user} onLogout={logout} onNavigate={() => setMenuOpen(false)} showBrand />
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      {/* --sidebar-offset = tepi kanan sidebar melayang (12px + lebar). Halaman biasa diberi padding sebesar itu;
          halaman penuh (peta) tidak: peta tetap tergambar di belakang sidebar, panel peta yang digeser. */}
      <div className={cn(collapsed ? 'lg:[--sidebar-offset:92px]' : 'lg:[--sidebar-offset:272px]', !fullBleed && 'lg:pl-(--sidebar-offset)')}>
        {/* min-h: footer mulai di bawah layar walau halaman lazy masih dimuat, agar tidak terdorong turun (CLS). 80px = tinggi topbar. */}
        {/* Padding sidebar berubah seketika (satu kali reflow); layout="position" lalu menggeser konten dari posisi lama
            dengan transform. Dulu padding dianimasikan, sehingga dasbor dan grafik dihitung ulang setiap frame. */}
        <m.main layout="position" transition={{ duration: 0.3, ease: EASE }} className={cn(!fullBleed && "mx-auto min-h-[calc(100dvh-80px)] w-full max-w-[1300px] p-4 md:p-6 lg:p-8")}>
          {/* Halaman lama selesai memudar baru gulir ke atas: halaman baru muncul dari puncak tanpa lompatan terlihat. */}
          <AnimatePresence mode="wait" initial={false} onExitComplete={() => window.scrollTo({ top: 0, behavior: 'instant' })}>
            {/* Kunci per segmen pertama: /data/a -> /data/b tidak dianggap pindah halaman. */}
            <m.div key={pathname.split('/')[1]} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}>
              {page && !fullBleed && <PageHeader title={t(page.head)} crumb={t(page.label)} />}
              <ErrorBoundary resetKey={pathname}>
                <Suspense fallback={<Loading />}><div className="lazy-in">{outlet}</div></Suspense>
              </ErrorBoundary>
            </m.div>
          </AnimatePresence>
        </m.main>
        {!fullBleed && (
          <footer className="px-4 py-4 text-center text-sm text-muted">
            © {new Date().getFullYear()} {t('app.footer')}
          </footer>
        )}
      </div>
    </div>
    </RouterProvider>
  );
}
