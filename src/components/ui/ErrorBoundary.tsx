import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button, Card } from '@/components/ui';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Beklenmeyen bir arayüz hatası oluştu.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, message: '' });
    window.location.hash = '#/';
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-screen bg-canvas text-ink-body flex items-center justify-center p-6">
        <Card variant="surface" padding="lg" className="max-w-lg w-full text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--semantic-error-bg)] text-[var(--semantic-error)]">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="nav-label-upper text-ink-muted mb-2">Oturum Koruması</p>
          <h1 className="text-xl font-bold text-ink-heading mb-2">
            Beklenmeyen bir hata oluştu
          </h1>
          <p className="text-sm text-ink-body mb-6">
            Taslak verileriniz tarayıcınızda korunmaya devam eder. Sayfayı yenileyebilir veya
            ana sayfaya dönerek kaldığınız yerden devam edebilirsiniz.
          </p>
          {this.state.message && (
            <p className="mb-6 rounded-[var(--radius-control)] bg-well border border-border-subtle px-3 py-2 font-mono text-xs text-ink-muted break-words">
              {this.state.message}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={this.handleReload}
            >
              Sayfayı Yenile
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Home className="h-4 w-4" />}
              onClick={this.handleGoHome}
            >
              Ana Sayfaya Dön
            </Button>
          </div>
        </Card>
      </main>
    );
  }
}
