import { type FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Info, Loader2 } from 'lucide-react';
import { Button, FormField, TextInput } from '@/components/ui';
import { useAdminAuth } from '@/hooks/useAdminAuth';

export function AdminLoginPage() {
  const { admin, loading, isFirebaseLive, signIn } = useAdminAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--brand-tag)]"
            aria-hidden="true"
          />
          <span>Oturum kontrol ediliyor…</span>
        </div>
      </div>
    );
  }

  if (admin) {
    return <Navigate to="/admin" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (isFirebaseLive && !email.trim()) {
      setError('Lütfen yönetici e-posta adresinizi girin.');
      return;
    }
    if (!password) {
      setError('Lütfen yönetici şifrenizi girin.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Giriş yapılamadı. Bilgilerinizi kontrol edip tekrar deneyin.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-body)]">
      {/* Sade 72px üst bar */}
      <header className="h-[72px] shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-full w-full max-w-[1280px] items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-white hover:text-white transition-opacity hover:opacity-85"
          >
            <img
              src="./logo.png"
              alt="Kozmik Çizgi Roman"
              className="h-9 w-auto shrink-0 object-contain"
            />
            <span className="font-serif text-[1.15rem] font-bold tracking-[-0.02em] text-white whitespace-nowrap">
              Çevirmen Ölçücü
            </span>
            <span className="inline-flex items-center rounded-[var(--radius-poster)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-sans text-[10px] font-bold leading-none tracking-[0.08em] text-[var(--brand-tag)] uppercase">
              YÖNETİM
            </span>
          </Link>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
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
        </div>
      </header>

      {/* Giriş alanı */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-7">
            <img
              src="./logo.png"
              alt="Kozmik Çizgi Roman"
              className="h-12 w-auto object-contain mb-4"
            />
            <p className="nav-label-upper text-[var(--brand-tag)] mb-2">
              Yönetici Erişimi
            </p>
            <h1 className="font-serif text-[2rem] font-bold tracking-[-0.02em] text-[var(--ink-heading)] leading-tight">
              Değerlendirme Paneli
            </h1>
            <p className="mt-2 text-sm text-[var(--ink-muted)] leading-relaxed">
              Başvuruları incelemek, adayları kıyaslamak ve davet kodlarını yönetmek
              için yetkili hesabınızla giriş yapın.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[var(--radius-panel)] p-6 space-y-5"
            noValidate
          >
            <FormField
              label={isFirebaseLive ? 'E-posta' : 'E-posta (isteğe bağlı)'}
              required={isFirebaseLive}
            >
              {({ inputId }) => (
                <TextInput
                  id={inputId}
                  type="email"
                  autoComplete="email"
                  placeholder={isFirebaseLive ? 'editor@ekip.com' : 'yerel-admin@local'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                />
              )}
            </FormField>

            <FormField label="Şifre" required>
              {({ inputId }) => (
                <TextInput
                  id={inputId}
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
              )}
            </FormField>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-3 py-2.5 text-xs font-medium text-[var(--semantic-error)] leading-relaxed"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
            >
              Yönetici Girişi Yap
            </Button>
          </form>

          {!isFirebaseLive && (
            <div className="mt-4 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3.5 text-xs text-[var(--ink-muted)]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[var(--semantic-warning)]" aria-hidden="true" />
              <span>
                Yerel geliştirme modundasınız. Varsayılan şifre:{' '}
                <code className="font-mono font-semibold text-[var(--ink-high-contrast)]">
                  admin123
                </code>{' '}
                (veya{' '}
                <code className="font-mono text-[var(--ink-strong)]">
                  VITE_LOCAL_ADMIN_PASSWORD
                </code>
                ).
              </span>
            </div>
          )}

          <div className="mt-6">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--link-rest)] hover:text-[var(--link-hover)] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Aday Portalına Dön</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
