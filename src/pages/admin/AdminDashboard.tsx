import { useNavigate } from 'react-router-dom';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Users, Package, CircleCheck, MessageCircle, X, ArrowUpCircle, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { updateUpgradeRequest, clearUpgradeTarget, type UpgradeRequest } from '@/lib/upgradeStore';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';

interface IncomingMessage {
  id: string;
  conversationId: string;
  senderName: string;
  text: string;
  timestamp: string;
  fileName?: string;
}

interface DashboardData {
  totalUsers: number | null;
  totalProducts: number | null;
  incomingMessages: IncomingMessage[];
  pendingUpgrades: UpgradeRequest[];
}

interface DashboardLoadingState {
  users: boolean;
  products: boolean;
  messages: boolean;
  upgrades: boolean;
}

const DASHBOARD_CACHE_KEY = 'dm_admin_dashboard_cache_v1';
const DISMISSED_CHAT_IDS_KEY = 'admin_dismissed_chat_ids';
const PROFILES_CACHE_KEY = 'dm_profiles_cache';

const EMPTY_DASHBOARD: DashboardData = {
  totalUsers: null,
  totalProducts: null,
  incomingMessages: [],
  pendingUpgrades: [],
};

function readCachedDashboard(): DashboardData | null {
  if (typeof localStorage === 'undefined') return null;

  try {
    const raw = localStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    return {
      totalUsers: typeof parsed?.totalUsers === 'number' ? parsed.totalUsers : null,
      totalProducts: typeof parsed?.totalProducts === 'number' ? parsed.totalProducts : null,
      incomingMessages: Array.isArray(parsed?.incomingMessages) ? parsed.incomingMessages : [],
      pendingUpgrades: Array.isArray(parsed?.pendingUpgrades) ? parsed.pendingUpgrades : [],
    };
  } catch {
    return null;
  }
}

function writeCachedDashboard(data: DashboardData) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore cache write failures
  }
}

function readCachedProfileCount(): number | null {
  if (typeof localStorage === 'undefined') return null;

  try {
    const raw = localStorage.getItem(PROFILES_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.length : null;
  } catch {
    return null;
  }
}

function readDismissedChatIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const saved = localStorage.getItem(DISMISSED_CHAT_IDS_KEY);
    return saved ? new Set(JSON.parse(saved)) : new Set();
  } catch {
    return new Set();
  }
}

function filterDismissedMessages(messages: IncomingMessage[], dismissedIds: Set<string>): IncomingMessage[] {
  return messages.filter((message) => !dismissedIds.has(message.conversationId));
}

async function fetchUsersCount(): Promise<number> {
  const { count, error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

async function fetchProductsCount(): Promise<number> {
  const { count, error } = await supabase.from('carousel_products').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

async function fetchIncomingMessages(): Promise<IncomingMessage[]> {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, conversation_id, sender_name, text, timestamp, file_name')
    .neq('sender_id', 'admin')
    .eq('deleted_for_all', false)
    .order('timestamp', { ascending: false })
    .limit(50);

  if (error) throw error;

  const latestByConversation = new Map<string, typeof data[number]>();
  for (const message of data ?? []) {
    if (!latestByConversation.has(message.conversation_id)) {
      latestByConversation.set(message.conversation_id, message);
    }
  }

  return Array.from(latestByConversation.values()).map((message) => ({
    id: message.id,
    conversationId: message.conversation_id,
    senderName: message.sender_name,
    text: message.text || (message.file_name ? `📎 ${message.file_name}` : ''),
    timestamp: message.timestamp,
    fileName: message.file_name || undefined,
  }));
}

async function fetchPendingUpgrades(): Promise<UpgradeRequest[]> {
  const { data, error } = await supabase
    .from('upgrade_requests')
    .select('id, user_id, user_name, current_level, target_level, requested_at, status')
    .eq('status', 'pending')
    .order('requested_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((request) => ({
    id: request.id,
    userId: request.user_id,
    userName: request.user_name,
    currentLevel: request.current_level as MembershipLevel,
    targetLevel: request.target_level as MembershipLevel,
    requestedAt: request.requested_at,
    status: request.status as UpgradeRequest['status'],
  }));
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => readDismissedChatIds());
  const dismissedIdsRef = useRef(dismissedIds);
  const initialDashboard = useRef<DashboardData | null>(readCachedDashboard());
  const initialProfileCount = useRef<number | null>(readCachedProfileCount());
  const [dashboard, setDashboard] = useState<DashboardData>(() => {
    if (initialDashboard.current) {
      return {
        ...initialDashboard.current,
        incomingMessages: filterDismissedMessages(initialDashboard.current.incomingMessages, dismissedIds),
      };
    }

    return {
      ...EMPTY_DASHBOARD,
      totalUsers: initialProfileCount.current,
    };
  });
  const [loading, setLoading] = useState<DashboardLoadingState>(() => ({
    users: !initialDashboard.current && initialProfileCount.current === null,
    products: !initialDashboard.current,
    messages: !initialDashboard.current,
    upgrades: !initialDashboard.current,
  }));

  useEffect(() => {
    dismissedIdsRef.current = dismissedIds;
  }, [dismissedIds]);

  const updateDashboard = useCallback((updater: (previous: DashboardData) => DashboardData) => {
    setDashboard((previous) => {
      const next = updater(previous);
      writeCachedDashboard(next);
      return next;
    });
  }, []);

  const refreshUsers = useCallback(async () => {
    if (!user) return;

    try {
      const count = await fetchUsersCount();
      updateDashboard((previous) => ({ ...previous, totalUsers: count }));
    } finally {
      setLoading((previous) => ({ ...previous, users: false }));
    }
  }, [updateDashboard, user]);

  const refreshProducts = useCallback(async () => {
    if (!user) return;

    try {
      const count = await fetchProductsCount();
      updateDashboard((previous) => ({ ...previous, totalProducts: count }));
    } finally {
      setLoading((previous) => ({ ...previous, products: false }));
    }
  }, [updateDashboard, user]);

  const refreshMessages = useCallback(async () => {
    if (!user) return;

    try {
      const messages = await fetchIncomingMessages();
      updateDashboard((previous) => ({
        ...previous,
        incomingMessages: filterDismissedMessages(messages, dismissedIdsRef.current),
      }));
    } finally {
      setLoading((previous) => ({ ...previous, messages: false }));
    }
  }, [updateDashboard, user]);

  const refreshUpgrades = useCallback(async () => {
    if (!user) return;

    try {
      const upgrades = await fetchPendingUpgrades();
      updateDashboard((previous) => ({ ...previous, pendingUpgrades: upgrades }));
    } finally {
      setLoading((previous) => ({ ...previous, upgrades: false }));
    }
  }, [updateDashboard, user]);

  const refreshAllDashboardData = useCallback(() => {
    if (!user) return;

    void Promise.allSettled([
      refreshUsers(),
      refreshProducts(),
      refreshMessages(),
      refreshUpgrades(),
    ]);
  }, [refreshMessages, refreshProducts, refreshUpgrades, refreshUsers, user]);

  // Debounce realtime handlers to prevent cascading DB requests
  const debounceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const debouncedRefresh = useCallback((key: string, fn: () => void, delay = 3000) => {
    if (debounceTimersRef.current[key]) clearTimeout(debounceTimersRef.current[key]);
    debounceTimersRef.current[key] = setTimeout(fn, delay);
  }, []);


  useEffect(() => {
    if (!user) return;

    refreshAllDashboardData();

    const interval = window.setInterval(() => {
      refreshAllDashboardData();
    }, 60000); // 60s polling instead of 30s to reduce DB load

    const dashboardChannel = supabase
      .channel('admin-dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        debouncedRefresh('users', () => void refreshUsers());
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carousel_products' }, () => {
        debouncedRefresh('products', () => void refreshProducts());
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, () => {
        debouncedRefresh('messages', () => void refreshMessages());
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'upgrade_requests' }, () => {
        debouncedRefresh('upgrades', () => void refreshUpgrades());
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      Object.values(debounceTimersRef.current).forEach(clearTimeout);
      supabase.removeChannel(dashboardChannel);
    };
  }, [debouncedRefresh, refreshAllDashboardData, refreshMessages, refreshProducts, refreshUpgrades, refreshUsers, user]);


  const dismissMessage = (conversationId: string) => {
    // Local-only hide: only removes the message from the admin dashboard view.
    // It is NOT deleted from the database — the message still exists in Live Chat,
    // and only Live Chat can actually delete messages.
    const newDismissed = new Set(dismissedIdsRef.current);
    newDismissed.add(conversationId);
    setDismissedIds(newDismissed);
    try {
      localStorage.setItem(DISMISSED_CHAT_IDS_KEY, JSON.stringify([...newDismissed]));
    } catch {
      // ignore storage errors
    }
    updateDashboard((previous) => ({
      ...previous,
      incomingMessages: previous.incomingMessages.filter((message) => message.conversationId !== conversationId),
    }));
  };

  const openChat = (msg: IncomingMessage) => {
    navigate('/admin/chat');
  };

  const handleApproveUpgrade = async (req: UpgradeRequest) => {
    const targetLevel = req.targetLevel as MembershipLevel;
    await supabase.functions.invoke('admin-update-profile', {
      body: {
        userId: req.userId,
        updates: { membership: targetLevel },
      },
    });
    await updateUpgradeRequest(req.id, { status: 'approved' });
    await clearUpgradeTarget(req.userId);
    updateDashboard((previous) => ({
      ...previous,
      pendingUpgrades: previous.pendingUpgrades.filter((item) => item.id !== req.id),
    }));
    toast.success(`${req.userName} upgraded to ${MEMBERSHIP_LABELS[targetLevel]}!`);
  };

  const handleRejectUpgrade = async (req: UpgradeRequest) => {
    await updateUpgradeRequest(req.id, { status: 'rejected' });
    updateDashboard((previous) => ({
      ...previous,
      pendingUpgrades: previous.pendingUpgrades.filter((item) => item.id !== req.id),
    }));
    toast.success(`Upgrade request from ${req.userName} rejected`);
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs font-medium text-primary uppercase tracking-wider">Total Users</p>
            {loading.users && dashboard.totalUsers === null ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : (
              <p className="text-2xl font-black font-display text-foreground mt-1">{dashboard.totalUsers ?? '—'}</p>
            )}
          </div>
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Users className="h-5 w-5 text-primary" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs font-medium text-primary uppercase tracking-wider">Total Products</p>
            {loading.products && dashboard.totalProducts === null ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : (
              <p className="text-2xl font-black font-display text-foreground mt-1">{dashboard.totalProducts ?? '—'}</p>
            )}
          </div>
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Package className="h-5 w-5 text-primary" />
          </div>
        </div>
      </div>

      {/* Incoming Messages */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-foreground flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-primary" />
            Incoming Messages
            {dashboard.incomingMessages.length > 0 && (
              <span className="bg-destructive text-destructive-foreground text-xs rounded-full px-2 py-0.5 font-bold">
                {dashboard.incomingMessages.length}
              </span>
            )}
          </h2>
          <button onClick={() => navigate('/admin/chat')} className="text-xs text-primary font-medium hover:underline">
            View All Chats
          </button>
        </div>
        {loading.messages && dashboard.incomingMessages.length === 0 ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-border/60 px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-14" />
                </div>
                <Skeleton className="h-3 w-48" />
              </div>
            ))}
          </div>
        ) : dashboard.incomingMessages.length === 0 ? (
          <div className="p-8 flex flex-col items-center justify-center text-center">
            <CircleCheck className="h-10 w-10 text-muted-foreground/30 mb-2" />
            <p className="text-sm text-muted-foreground">No new messages</p>
          </div>
        ) : (
          <div className="divide-y max-h-80 overflow-y-auto">
            {dashboard.incomingMessages.slice(0, 10).map(msg => (
              <div key={msg.id} className="px-4 py-3 flex items-center gap-3 hover:bg-accent/30 transition-colors">
                <button onClick={() => openChat(msg)} className="flex-1 text-left min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-foreground truncate">{msg.senderName}</p>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">{formatTime(msg.timestamp)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{msg.text || '📎 Attachment'}</p>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={(e) => { e.stopPropagation(); dismissMessage(msg.conversationId); }}
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending Upgrade Requests */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-foreground flex items-center gap-2">
            <ArrowUpCircle className="h-4 w-4 text-purple-500" />
            Upgrade Requests
            {dashboard.pendingUpgrades.length > 0 && (
              <span className="bg-purple-500 text-white text-xs rounded-full px-2 py-0.5 font-bold">
                {dashboard.pendingUpgrades.length}
              </span>
            )}
          </h2>
        </div>
        {loading.upgrades && dashboard.pendingUpgrades.length === 0 ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 2 }).map((_, index) => (
              <div key={index} className="space-y-3 rounded-lg border border-border/60 px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-3 w-16" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Skeleton className="h-7 w-full rounded-md" />
                  <Skeleton className="h-7 w-full rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : dashboard.pendingUpgrades.length === 0 ? (
          <div className="p-8 flex flex-col items-center justify-center text-center">
            <CircleCheck className="h-10 w-10 text-muted-foreground/30 mb-2" />
            <p className="text-sm text-muted-foreground">No pending upgrade requests</p>
          </div>
        ) : (
          <div className="divide-y max-h-80 overflow-y-auto">
            {dashboard.pendingUpgrades.map(req => (
              <div key={req.id} className="px-4 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{req.userName}</p>
                    <p className="text-xs text-muted-foreground">
                      {MEMBERSHIP_LABELS[req.currentLevel as MembershipLevel]} → <span className="font-bold text-purple-600">{MEMBERSHIP_LABELS[req.targetLevel as MembershipLevel]}</span>
                    </p>
                  </div>
                  <span className="text-[10px] text-muted-foreground">{formatTime(req.requestedAt)}</span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="h-7 text-xs gap-1 bg-green-600 hover:bg-green-700 text-white flex-1" onClick={() => handleApproveUpgrade(req)}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </Button>
                  <Button size="sm" variant="destructive" className="h-7 text-xs gap-1 flex-1" onClick={() => handleRejectUpgrade(req)}>
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Pending Transactions */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-foreground">Pending Transactions</h2>
          <button onClick={() => navigate('/admin/payments')} className="text-xs text-primary font-medium hover:underline">
            View All
          </button>
        </div>
        <div className="p-8 flex flex-col items-center justify-center text-center">
          <CircleCheck className="h-10 w-10 text-muted-foreground/30 mb-2" />
          <p className="text-sm text-muted-foreground">No pending transactions</p>
        </div>
      </div>
    </div>
  );
}
