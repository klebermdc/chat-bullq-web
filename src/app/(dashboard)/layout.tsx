'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { SidebarLayout } from '@/components/ui/sidebar-layout';
import { Navbar, NavbarSection, NavbarSpacer } from '@/components/ui/navbar';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MobileTabBar } from '@/components/layout/mobile-tab-bar';
import { useAuthStore } from '@/stores/auth-store';
import { useMobileChrome } from '@/stores/mobile-chrome-store';
import { authService } from '@/features/auth/services/auth.service';
import { usePermissionsSync } from '@/features/settings/hooks/use-permissions-sync';
import { usePermissions } from '@/lib/permissions';
import { requiredFeatureForPath } from '@/lib/route-permissions';
import { useNotificationListener } from '@/features/notifications/hooks/use-notification-listener';
import { usePresenceActivity } from '@/hooks/use-presence-activity';
import { ToolFailureBanner } from '@/features/ai-agents/components/tool-failure-banner';
import { DiaryBanner } from '@/features/diary/components/diary-banner';
import { CentralTicketLauncher } from '@/features/central-tickets/components/central-ticket-launcher';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, setAuth, activeOrgId, setActiveOrg } = useAuthStore();
  const [isLoading, setIsLoading] = useState(true);
  // Quando a tab bar se esconde (chat aberto no mobile), removemos a folga
  // inferior que a reservava — senão sobra uma faixa morta sob o chat.
  const hideTabBar = useMobileChrome((s) => s.hideTabBar);
  const { can, permissions } = usePermissions();

  usePermissionsSync();
  useNotificationListener();
  usePresenceActivity();

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/login');
      return;
    }

    if (user) {
      setIsLoading(false);
      return;
    }

    authService
      .getMe()
      .then((data) => {
        setAuth(data.user, data.organizations);
        // Ensure activeOrgId is set (setAuth handles this, but double-check)
        const currentOrgId = localStorage.getItem('active_org_id');
        if (!currentOrgId && data.organizations.length > 0) {
          setActiveOrg(data.organizations[0].id);
        }
        setIsLoading(false);
      })
      .catch(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        router.replace('/login');
      });
  }, [router, user, setAuth, setActiveOrg]);

  // Gate de rota client-side: expulsa pra /inbox quem não tem a permissão
  // exigida pela rota atual. permissions.length===0 evita chutar um
  // ADMIN legítimo enquanto o /auth/me ainda não voltou.
  useEffect(() => {
    if (permissions.length === 0) return;
    const feature = requiredFeatureForPath(pathname);
    if (feature && !can(feature)) router.replace('/inbox');
  }, [pathname, permissions, can, router]);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Carregando…"
        className="flex h-dvh items-center justify-center bg-background"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <SidebarLayout
      sidebar={<AppSidebar />}
      navbar={
        <Navbar>
          <NavbarSpacer />
          <NavbarSection><></></NavbarSection>
        </Navbar>
      }
    >
      <div className="flex h-full flex-col">
        <ToolFailureBanner />
        <DiaryBanner />
        <div
          className={`flex-1 min-h-0 md:pb-0 ${
            hideTabBar ? 'pb-0' : 'pb-[calc(3.5rem+env(safe-area-inset-bottom))]'
          }`}
        >{children}</div>
      </div>
      <MobileTabBar />
      <CentralTicketLauncher />
    </SidebarLayout>
  );
}
