import { Outlet, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { isSuperAdmin } from '@/lib/userStore';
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
  SidebarInset,
  useSidebar,
} from '@/components/ui/sidebar';
import { NavLink } from '@/components/NavLink';
import {
  LayoutDashboard, Users, Film, GraduationCap,
  CreditCard, ShieldCheck, Settings, MessageCircle, Warehouse,
  Megaphone, LogOut, ArrowUpCircle, ImageIcon
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import logoDark from '@/assets/logo-dark.png';

const menuItems = [
  { title: 'Overview', url: '/admin', icon: LayoutDashboard },
  { title: 'User Management', url: '/admin/users', icon: Users },
  { title: 'Product Tasks', url: '/admin/tasks', icon: Film },
  { title: 'Product Warehouse', url: '/admin/warehouse', icon: Warehouse },
  { title: 'Training', url: '/admin/training', icon: GraduationCap },
  { title: 'Payments', url: '/admin/payments', icon: CreditCard },
  { title: 'Upgrades', url: '/admin/upgrades', icon: ArrowUpCircle },
  { title: 'Manage Admins', url: '/admin/admins', icon: ShieldCheck },
  { title: 'Platform Settings', url: '/admin/settings', icon: Settings },
  { title: 'Live Chat', url: '/admin/chat', icon: MessageCircle },
  { title: 'Announcements', url: '/admin/announcements', icon: Megaphone },
];

function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const { logout } = useAuth();
  const navigate = useNavigate();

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
              <span className="text-[10px] ml-1 text-sidebar-foreground/50">Admin</span>
            </span>
          )}
        </div>
        <SidebarGroup>
          <SidebarGroupLabel>Admin</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map(item => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end={item.url === '/admin'} className="hover:bg-sidebar-accent/50" activeClassName="bg-sidebar-accent text-sidebar-primary font-medium">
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
          <Button variant="ghost" size="sm" onClick={handleLogout} className="w-full justify-start text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent">
            <LogOut className="h-4 w-4 mr-2" />
            {!collapsed && 'Logout'}
          </Button>
        </div>
      </SidebarContent>
    </Sidebar>
  );
}

export default function AdminLayout() {
  const { user, isLoading, isAuthenticated, impersonating } = useAuth();

  if (isLoading) return null;
  if (!isAuthenticated || (!user || (!isSuperAdmin(user.id) && user.role !== 'admin') && !impersonating)) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <SidebarProvider>
      <div className="flex h-dvh min-h-0 w-full overflow-hidden">
        <AdminSidebar />
        <SidebarInset className="min-w-0 min-h-0 basis-0 flex-1 overflow-visible">
          <header className="h-14 shrink-0 flex items-center border-b bg-card px-4">
            <SidebarTrigger className="mr-4" />
            <img src={logoDark} alt="Teknicks" className="h-8 object-contain" />
          </header>
          <main className="min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain p-3 sm:p-4 lg:p-6">
            <div className="mx-auto min-w-0 w-full max-w-[1800px]">
              <Outlet />
            </div>
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
