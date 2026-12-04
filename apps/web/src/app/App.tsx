import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'motion/react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { Loading } from '@/components/common/Loading';
import { can, meQuery, useMe } from '@/hooks/use-auth';
import { ApiError, endpoints } from '@/lib/api';
import { ErrorPage } from '@/features/errors/ErrorPage';
import { PrefsProvider } from '@/lib/prefs';
import type { Role } from '@/lib/types';

// Setiap halaman di-split per route: halaman login tidak ikut memuat MapLibre/Recharts.
const load = {
  auth: () => import('@/features/auth/AuthPage'),
  overview: () => import('@/features/overview/OverviewPage'),
  peta: () => import('@/features/peta/PetaPage'),
  prioritas: () => import('@/features/prioritas/PrioritasPage'),
  data: () => import('@/features/data/DataPage'),
  users: () => import('@/features/users/UsersPage'),
  audit: () => import('@/features/audit/AuditPage'),
  account: () => import('@/features/account/AccountPage'),
};
const AuthPage = lazy(load.auth);
const OverviewPage = lazy(load.overview);
const PetaPage = lazy(load.peta);
const PrioritasPage = lazy(load.prioritas);
const DataPage = lazy(load.data);
const UsersPage = lazy(load.users);
const AuditPage = lazy(load.audit);
const AccountPage = lazy(load.account);

const BY_SEGMENT: Record<string, () => Promise<unknown>> = {
  '': load.overview, peta: load.peta, prioritas: load.prioritas, data: load.data, pengguna: load.users, log: load.audit, akun: load.account,
  login: load.auth, register: load.auth,
};
/**
 * Unduh chunk halaman tujuan bersamaan dengan cek sesi (/auth/me), bukan sesudahnya: tanpa ini chunk baru diminta
 * setelah sesi terjawab dan shell dirender (waterfall ±100 ms sebelum data halaman mulai dimuat). import() di-cache,
 * jadi lazy() di bawah memakai modul yang sama.
 */
export function preloadPage(pathname: string) {
  return BY_SEGMENT[pathname.split('/')[1] ?? '']?.();
}

/**
 * Data awal Ringkasan diminta begitu sesi terjawab, paralel dengan unduhan chunk halaman. Tanpa ini query baru
 * berangkat setelah semua chunk OverviewPage tiba dan dievaluasi (±1 dtk di HTTP/1.1 lokal). Kunci & fungsi sama
 * dengan hook pemakainya, jadi halaman langsung memakai hasil di cache.
 */
export function prefetchData(client: QueryClient, url: URL) {
  if (url.pathname !== '/') return;
  const kec = url.searchParams.get('kec') ?? undefined;
  return client.fetchQuery(meQuery).then((user) => user && Promise.all([
    client.prefetchQuery({ queryKey: ['layers'], queryFn: endpoints.layers }),
    client.prefetchQuery({ queryKey: ['settings'], queryFn: endpoints.settings }),
    client.prefetchQuery({ queryKey: ['kpi'], queryFn: endpoints.kpis }),
    client.prefetchQuery({ queryKey: ['layout'], queryFn: endpoints.layout }),
    client.prefetchQuery({ queryKey: ['timeseries', kec], queryFn: () => endpoints.timeseries(kec) }),
  ]), () => undefined);
}

export const createQueryClient = () => {
  const client: QueryClient = new QueryClient({
    // Kembali ke tab = data > 60 dtk dimuat ulang: perubahan pengguna lain (data, KPI, tata letak) ikut tampil.
    defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: true, retry: 1 } },
    // Sesi habis di tengah jalan -> kembali ke halaman login.
    queryCache: new QueryCache({ onError: (e) => onSessionError(e) }),
    mutationCache: new MutationCache({ onError: (e) => onSessionError(e) }),
  });
  const onSessionError = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) client.setQueryData(['me'], null);
  };
  return client;
};

/** Shell dirender sekali untuk semua halaman internal, jadi indikator navigasi bisa beranimasi antar halaman. */
function Protected() {
  const { data: user, isPending } = useMe();
  if (isPending) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell user={user} />;
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { data: user } = useMe();
  return can(user, ...roles) ? children : <ErrorPage code={403} />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route element={<Protected />}>
          <Route index element={<OverviewPage />} />
          <Route path="peta" element={<PetaPage />} />
          <Route path="prioritas" element={<PrioritasPage />} />
          <Route path="data/:slug?" element={<DataPage />} />
          <Route path="pengguna" element={<RequireRole roles={['superadmin']}><UsersPage /></RequireRole>} />
          <Route path="log" element={<RequireRole roles={['superadmin', 'editor']}><AuditPage /></RequireRole>} />
          <Route path="akun" element={<AccountPage />} />
          <Route path="*" element={<ErrorPage code={404} />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

const loadMotion = () => import('./motion-features').then((r) => r.default);

export function App({ client: given }: { client?: QueryClient }) {
  // Dibuat sekali: default parameter akan membuat client (dan cache) baru setiap App dirender ulang.
  const [client] = useState(() => given ?? createQueryClient());
  return (
    <QueryClientProvider client={client}>
      <PrefsProvider>
      <LazyMotion features={loadMotion} strict>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </MotionConfig>
      </LazyMotion>
      </PrefsProvider>
    </QueryClientProvider>
  );
}
