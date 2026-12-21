import { AppShell } from '@/components/shared/app-shell';
import { AuthProvider } from '@/components/auth/auth-provider';

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}
