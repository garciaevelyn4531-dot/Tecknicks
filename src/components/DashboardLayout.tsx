import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';
import BonusPopup from '@/components/BonusPopup';
import EventRewardPopup from '@/components/EventRewardPopup';
import { useAuth } from '@/context/AuthContext';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { NavLink } from '@/components/NavLink';
import { LayoutDashboard, Send, FileText, UserCircle, LogOut, Bell, Wallet, Menu, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MEMBERSHIP_LABELS } from '@/types/membership';
import { useIsMobile, useIsTablet } from '@/hooks/use-mobile';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useState, useCallback, useEffect } from 'react';
import logoDark from '@/assets/logo-dark.png';
import { loadPlatformSetting, subscribePlatformSetting } from '@/lib/contentStore';

const menuItems = [
  { title: 'Home', url: '/dashboard', icon: LayoutDashboard },
  { title: 'Start Tasks', url: '/dashboard/submit', icon: Send },
  { title: 'Records', url: '/dashboard/records', icon: FileText },
  { title: 'Wallet', url: '/dashboard/wallet', icon: Wallet },
  { title: 'Notifications', url: '/dashboard/notifications', icon: Bell },
  { title: 'Profile', url: '/dashboard/profile', icon: UserCircle },
];

const bottomNavItems = [
  { title: 'Home', url: '/dashboard', icon: LayoutDashboard },
  { title: 'Start Tasks', url: '/dashboard/submit', icon: Send },
  { title: 'Records', url: '/dashboard/records', icon: FileText },
  { title: 'Wallet', url: '/dashboard/wallet', icon: Wallet },
  { title: 'Profile', url: '/dashboard/profile', icon: UserCircle },
];

function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { impersonating, stopImpersonation } = useAuth();
  const { t } = useTranslation();

  if (impersonating) {
    return (
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t-2 border-emerald-500 bg-emerald-600 safe-area-bottom shadow-[0_-4px_20px_rgba(0,0,0,0.3)]">
        <div className="flex items-center justify-center h-[68px] px-4">
          <Button
            variant="ghost"
            className="text-white font-bold text-sm hover:bg-emerald-700"
            onClick={() => {
              stopImpersonation();
              navigate('/admin/users');
            }}
          >
            <ArrowLeft className="h-4 w-4 mr-2" /> Exit User View — Return to Admin
          </Button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t-2 border-sidebar-border bg-sidebar safe-area-bottom shadow-[0_-4px_20px_rgba(0,0,0,0.3)]">
      <div className="flex items-center justify-around h-[68px] px-2">
        {bottomNavItems.map(item => {
          const isActive = item.url === '/dashboard'
            ? location.pathname === '/dashboard'
            : location.pathname.startsWith(item.url);
          return (
            <button
              key={item.title}
              onClick={() => navigate(item.url)}
              className={`flex flex-col items-center justify-center gap-1 flex-1 h-full transition-all duration-200 ${
                isActive ? '' : 'text-sidebar-foreground/60 hover:text-sidebar-foreground'
              }`}
            >
              <div className={`flex items-center justify-center rounded-xl transition-all duration-200 ${
                isActive 
                  ? 'bg-sidebar-primary/20 w-11 h-8' 
                  : 'w-8 h-7'
              }`}>
                <item.icon className={`transition-all duration-200 ${
                  isActive ? 'h-[22px] w-[22px] text-sidebar-primary stroke-[2.5]' : 'h-5 w-5 text-sidebar-foreground/70 stroke-[1.8]'
                }`} />
              </div>
              <span className={`text-[11px] leading-tight transition-all ${
                isActive ? 'font-black text-sidebar-primary' : 'font-semibold text-sidebar-foreground/70'
              }`}>{item.title}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function TabletHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  const handleLogout = async () => {
    await logout();
    navigate('/signin', { replace: true });
  };

  return (
    <header className="h-14 flex items-center justify-between border-b bg-card px-4 sticky top-0 z-40">
      <div className="flex items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="border-2 border-border">
              <Menu className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56 border-2">
            {menuItems.map(item => {
              const isActive = item.url === '/dashboard'
                ? location.pathname === '/dashboard'
                : location.pathname.startsWith(item.url);
              return (
                <DropdownMenuItem
                  key={item.title}
                  onClick={() => navigate(item.url)}
                  className={`flex items-center gap-3 py-3 font-bold text-sm cursor-pointer ${
                    isActive ? 'bg-primary/10 text-primary' : ''
                  }`}
                >
                  <item.icon className="h-5 w-5 stroke-[2.5]" />
                  <span>{item.title}</span>
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            {user && (
              <div className="px-2 py-2">
                <p className="text-xs font-bold text-muted-foreground truncate">{user.name}</p>
                <Badge variant="outline" className="text-[10px] mt-1 font-bold">
                  {MEMBERSHIP_LABELS[user.membership]}
                </Badge>
              </div>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="flex items-center gap-3 py-3 font-bold text-destructive cursor-pointer">
              <LogOut className="h-5 w-5 stroke-[2.5]" />
              <span>Logout</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <img src={logoDark} alt="Teknicks" className="h-8 object-contain" />
      </div>
      <div className="flex items-center gap-2">
        <LanguageSelector />
        {user && (
          <button onClick={() => navigate('/dashboard/profile')} className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
            {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : <UserCircle className="h-5 w-5 text-primary" />}
          </button>
        )}
        <Button variant="ghost" size="icon" className="relative" onClick={() => navigate('/dashboard/notifications')}>
          <Bell className="h-5 w-5 text-muted-foreground" />
          <span className="absolute top-1 right-1 w-2 h-2 bg-destructive rounded-full" />
        </Button>
      </div>
    </header>
  );
}

function DashboardSidebar() {
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleLogout = async () => {
    await logout();
    navigate('/signin', { replace: true });
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="flex flex-col h-full">
        <div className="p-4">
          {!collapsed && (
            <span className="font-display text-sm font-bold text-sidebar-foreground">
              <span className="text-sidebar-primary">Teknicks</span>
            </span>
          )}
        </div>
        <SidebarGroup>
          <SidebarGroupLabel>{t('sidebar.menu')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map(item => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end={item.url === '/dashboard'} className="hover:bg-sidebar-accent/50" activeClassName="bg-sidebar-accent text-sidebar-primary font-medium">
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <div className="mt-auto p-4">
          {!collapsed && user && (
            <div className="mb-3">
              <p className="text-xs text-sidebar-foreground/70 truncate">{user.name}</p>
              <Badge variant="outline" className="text-[10px] mt-1 border-sidebar-border text-sidebar-foreground/60">
                {MEMBERSHIP_LABELS[user.membership]}
              </Badge>
            </div>
          )}
          <Button variant="ghost" size="sm" onClick={handleLogout} className="w-full justify-start text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent">
            <LogOut className="h-4 w-4 mr-2" />
            {!collapsed && 'Logout'}
          </Button>
        </div>
      </SidebarContent>
    </Sidebar>
  );
}

export default function DashboardLayout() {
  const isMobile = useIsMobile();
  const isTablet = useIsTablet();
  const { user, impersonating, stopImpersonation, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [maintenanceMode, setMaintenanceMode] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePlatformSetting<boolean>('maintenance_mode', value => {
      if (typeof value === 'boolean') setMaintenanceMode(value);
    });
    loadPlatformSetting<boolean>('maintenance_mode', false)
      .then(value => { if (active) setMaintenanceMode(value === true); })
      .catch(error => {
        console.error('Failed to load maintenance mode:', error);
        if (active) setMaintenanceMode(false);
      });
    return () => { active = false; unsubscribe(); };
  }, []);

  const handleDesktopLogout = async () => {
    await logout();
    navigate('/signin', { replace: true });
  };

  const ImpersonationBanner = () => (
    <div className="mb-4 rounded-lg border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 p-3 flex items-center justify-between gap-3">
      <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
        👁️ Viewing as user — read-only admin preview
      </p>
      <Button
        size="sm"
        variant="outline"
        className="text-xs border-emerald-500 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-400"
        onClick={() => {
          stopImpersonation();
          navigate('/admin/users');
        }}
      >
        <ArrowLeft className="h-3 w-3 mr-1" /> Back to Admin
      </Button>
    </div>
  );

  const isPlatformAdmin = user?.role === 'admin';
  if (maintenanceMode === null) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }
  if (maintenanceMode && !isPlatformAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <img src={logoDark} alt="Teknicks" className="h-12 object-contain" />
        <h1 className="text-2xl font-bold">Platform maintenance</h1>
        <p className="max-w-md text-muted-foreground">The user platform is temporarily unavailable while maintenance is in progress. Please try again later.</p>
        <Button variant="outline" onClick={handleDesktopLogout}>Sign out</Button>
      </div>
    );
  }

  // Mobile: bottom nav with dark sidebar-colored bar
  if (isMobile) {
    return (
      <div className="min-h-screen flex flex-col w-full overflow-x-hidden">
        <header className="h-14 flex items-center justify-between border-b bg-card px-4 sticky top-0 z-40">
          <img src={logoDark} alt="Teknicks" className="h-8 object-contain" />
          <div className="flex items-center gap-2">
            <LanguageSelector />
            {user && (
              <button onClick={() => navigate('/dashboard/profile')} className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
                {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : <UserCircle className="h-5 w-5 text-primary" />}
              </button>
            )}
            <Button variant="ghost" size="icon" className="relative" onClick={() => navigate('/dashboard/notifications')}>
              <Bell className="h-5 w-5 text-muted-foreground" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-destructive rounded-full" />
            </Button>
          </div>
        </header>
        <main className="flex-1 p-4 overflow-y-auto overflow-x-hidden pb-20">
        {impersonating && (
          <ImpersonationBanner />
        )}
          <Outlet />
        </main>
        <BottomNav />
        <FloatingSupport />
        <BonusPopup />
        <EventRewardPopup />
      </div>
    );
  }

  // Tablet: dropdown menu in header
  if (isTablet) {
    return (
      <div className="min-h-screen flex flex-col w-full overflow-x-hidden">
        <TabletHeader />
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto overflow-x-hidden">
          {impersonating && (
            <ImpersonationBanner />
          )}
          <Outlet />
        </main>
        <FloatingSupport />
        <BonusPopup />
        <EventRewardPopup />
      </div>
    );
  }
  return (
    <div className="min-h-screen flex flex-col w-full overflow-x-hidden">
      <header className="border-b bg-card sticky top-0 z-40">
        <div className="h-16 flex items-center justify-between px-6 gap-6">
          <div className="flex items-center gap-8 min-w-0">
            <img src={logoDark} alt="Teknicks" className="h-9 object-contain shrink-0" />
            <nav className="flex items-center gap-1">
              {menuItems.map(item => {
                const isActive = item.url === '/dashboard'
                  ? location.pathname === '/dashboard'
                  : location.pathname.startsWith(item.url);
                return (
                  <button
                    key={item.title}
                    onClick={() => navigate(item.url)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground/70 hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    <item.icon className="h-4 w-4 stroke-[2.2]" />
                    <span>{item.title}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSelector />
            {user && (
              <button onClick={() => navigate('/dashboard/profile')} className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
                {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full object-cover" /> : <UserCircle className="h-5 w-5 text-primary" />}
              </button>
            )}
            <Button variant="ghost" size="icon" className="relative" onClick={() => navigate('/dashboard/notifications')}>
              <Bell className="h-5 w-5 text-muted-foreground" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-destructive rounded-full" />
            </Button>
            <Button variant="ghost" size="sm" onClick={handleDesktopLogout} className="text-destructive font-semibold">
              <LogOut className="h-4 w-4 mr-1.5" />
              Logout
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1 p-4 sm:p-6 overflow-y-auto overflow-x-hidden">
        {impersonating && <ImpersonationBanner />}
        <Outlet />
      </main>
      <FloatingSupport />
      <BonusPopup />
      <EventRewardPopup />
    </div>
  );
}
