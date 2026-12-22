import { type ReactNode, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ExternalLink, Loader2, LogOut } from 'lucide-react';
import { useAdminAuth } from '@/hooks/useAdminAuth';

export type AdminNavKey = 'dashboard' | 'compare' | 'cms' | 'invites';

export interface AdminLayoutProps {
  activeNav: AdminNavKey;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

interface NavItem {
  key: AdminNavKey;
  label: string;
  to: string;
}

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { key: 'dashboard', label: 'BAŞVURULAR', to: '/admin' },
  { key: 'compare', label: 'KIYASLAMA', to: '/admin/compare' },
  { key: 'cms', label: 'SORU CMS', to: '/admin/cms' },
  { key: 'invites', label: 'DAVET KODLARI', to: '/admin/invites' },
] as const;

export function AdminLayout({
  activeNav,
  title,
  subtitle,
  actions,
  children,
}: AdminLayoutProps) {
  const { admin, loading, isFirebaseLive, signOut } = useAdminAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--brand-tag)]"
            aria-hidden="true"
          />
          <span>Yönetici oturumu doğrulanıyor…</span>
        </div>
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  const hasPageHeader = Boolean(title || subtitle || actions);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-body)]">
      {/* Letterboxd 72px düz üst bar */}
      <header className="sticky top-0 z-40 shrink-0 bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)]">
        <div className="mx-auto flex h-[72px] w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Sol: Wordmark + YÖNETİM teknik etiketi */}
          <div className="flex min-w-0 items-center">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2.5 rounded-[var(--radius-control)] py-1 pr-2 text-white hover:text-white transition-opacity hover:opacity-85"
            >
              <img
                src="./logo.png"
                alt="Kozmik Çizgi Roman"
                className="h-9 w-auto shrink-0 object-contain"
              />
              <span className="font-serif text-[1.1rem] sm:text-[1.15rem] font-bold tracking-[-0.02em] text-white whitespace-nowrap">
                Çevirmen Ölçücü
              </span>
              <span className="hidden sm:inline-flex items-center rounded-[var(--radius-poster)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-sans text-[10px] font-bold leading-none tracking-[0.08em] text-[var(--brand-tag)] uppercase">
                YÖNETİM
              </span>
            </Link>
          </div>

          {/* Orta: Düz uppercase Letterboxd sekmeleri (aktifte 2px alt çizgi) */}
          <nav
            aria-label="Yönetim navigasyonu"
            className="hidden md:flex h-full items-center gap-7"
          >
            {ADMIN_NAV_ITEMS.map((item) => {
              const isActive = item.key === activeNav;
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'nav-label-upper relative inline-flex h-full items-center whitespace-nowrap transition-colors duration-150',
                    isActive
                      ? 'text-white hover:text-white'
                      : 'text-[var(--ink-muted)] hover:text-white',
                  ].join(' ')}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-tag)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Sağ: Canlı/Yerel göstergesi + Aday Portalı + Çıkış */}
          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <span
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] whitespace-nowrap"
              title={
                isFirebaseLive
                  ? 'Firebase Firestore canlı veri kaynağı aktif'
                  : 'Tarayıcı içi yerel geliştirme deposu aktif'
              }
            >
              <span
                className={[
                  'h-1.5 w-1.5 rounded-full',
                  isFirebaseLive
                    ? 'bg-[var(--semantic-success)]'
                    : 'bg-[var(--semantic-warning)]',
                ].join(' ')}
                aria-hidden="true"
              />
              <span>{isFirebaseLive ? 'Canlı Mod' : 'Yerel Mod'}</span>
            </span>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--link-rest)] hover:text-[var(--link-hover)] whitespace-nowrap transition-colors"
            >
              <span className="hidden sm:inline">Aday Portalı</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>

            <span
              className="hidden sm:block h-4 w-px bg-[var(--border-subtle)]"
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-body)] hover:text-white hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{signingOut ? 'Çıkılıyor…' : 'Çıkış'}</span>
            </button>
          </div>
        </div>

        {/* Mobil / dar ekran navigasyon şeridi */}
        <nav
          aria-label="Yönetim mobil navigasyonu"
          className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[var(--border-subtle)] px-4"
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive = item.key === activeNav;
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'nav-label-upper relative inline-flex h-11 shrink-0 items-center whitespace-nowrap transition-colors',
                  isActive
                    ? 'text-white hover:text-white'
                    : 'text-[var(--ink-muted)] hover:text-white',
                ].join(' ')}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-tag)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Ana içerik alanı */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 py-8">
        {hasPageHeader && (
          <div className="mb-7 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              {title && (
                <h1 className="font-serif text-[1.85rem] sm:text-[2.1rem] font-bold tracking-[-0.02em] text-[var(--ink-heading)] leading-tight">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1.5 text-sm text-[var(--ink-muted)] max-w-2xl">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && (
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                {actions}
              </div>
            )}
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
