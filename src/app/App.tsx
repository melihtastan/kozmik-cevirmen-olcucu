import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { AdminAuthProvider } from '@/hooks/useAdminAuth';
import { ExamSessionProvider } from '@/hooks/useExamSession';
import { AppRouter } from '@/app/router';

export default function App() {
  return (
    <ErrorBoundary>
      <AdminAuthProvider>
        <ExamSessionProvider>
          <AppRouter />
        </ExamSessionProvider>
      </AdminAuthProvider>
    </ErrorBoundary>
  );
}
