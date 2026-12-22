import { Suspense, lazy, useEffect } from 'react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { WelcomePage } from '@/features/welcome/WelcomePage';

const FormatGuidePage = lazy(() =>
  import('@/features/guide/FormatGuidePage').then((m) => ({
    default: m.FormatGuidePage,
  }))
);
const ProfileStagePage = lazy(() =>
  import('@/features/stage1-profile/ProfileStagePage').then((m) => ({
    default: m.ProfileStagePage,
  }))
);
const ArchetypeStagePage = lazy(() =>
  import('@/features/stage2-archetype/ArchetypeStagePage').then((m) => ({
    default: m.ArchetypeStagePage,
  }))
);
const TranslationStagePage = lazy(() =>
  import('@/features/stage3-translation/TranslationStagePage').then((m) => ({
    default: m.TranslationStagePage,
  }))
);
const ContinuityStagePage = lazy(() =>
  import('@/features/stage4-continuity/ContinuityStagePage').then((m) => ({
    default: m.ContinuityStagePage,
  }))
);
const SummaryPage = lazy(() =>
  import('@/features/summary/SummaryPage').then((m) => ({
    default: m.SummaryPage,
  }))
);

const AdminLoginPage = lazy(() =>
  import('@/features/admin/AdminLoginPage').then((m) => ({
    default: m.AdminLoginPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('@/features/admin/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const AdminSubmissionDetailPage = lazy(() =>
  import('@/features/admin/AdminSubmissionDetailPage').then((m) => ({
    default: m.AdminSubmissionDetailPage,
  }))
);
const AdminComparePage = lazy(() =>
  import('@/features/admin/AdminComparePage').then((m) => ({
    default: m.AdminComparePage,
  }))
);
const AdminCmsPage = lazy(() =>
  import('@/features/admin/AdminCmsPage').then((m) => ({
    default: m.AdminCmsPage,
  }))
);
const AdminInviteCodesPage = lazy(() =>
  import('@/features/admin/AdminInviteCodesPage').then((m) => ({
    default: m.AdminInviteCodesPage,
  }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-muted)] flex items-center justify-center px-6">
      <p className="nav-label-upper">Yükleniyor…</p>
    </div>
  );
}

export function AppRouter() {
  return (
    <HashRouter>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Aday Portalı */}
          <Route path="/" element={<WelcomePage />} />
          <Route path="/guide" element={<FormatGuidePage />} />
          <Route path="/exam/profile" element={<ProfileStagePage />} />
          <Route path="/exam/archetype" element={<ArchetypeStagePage />} />
          <Route path="/exam/translation" element={<TranslationStagePage />} />
          <Route path="/exam/continuity" element={<ContinuityStagePage />} />
          <Route path="/summary/:submissionId" element={<SummaryPage />} />

          {/* Admin Paneli (Faz 2) */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route
            path="/admin/submissions/:id"
            element={<AdminSubmissionDetailPage />}
          />
          <Route path="/admin/compare" element={<AdminComparePage />} />
          <Route path="/admin/cms" element={<AdminCmsPage />} />
          <Route path="/admin/invites" element={<AdminInviteCodesPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
