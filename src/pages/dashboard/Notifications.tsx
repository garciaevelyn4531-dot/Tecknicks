import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bell, Megaphone, Star, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { loadItemsFromDB, isVisibleToUser } from '@/pages/admin/Announcements';
import { loadUpgradeRequests, deleteUpgradeRequest } from '@/lib/upgradeStore';
import { loadTransactions } from '@/lib/transactionStore';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { toast } from 'sonner';

interface ContentItem {
  id: string;
  type: 'announcement' | 'notification' | 'review' | 'update';
  title: string;
  message: string;
  date: string;
  active: boolean;
  expiresAt?: string | null;
  dismissible?: boolean;
  source?: 'general' | 'upgrade_request' | 'transaction';
  relatedStatus?: 'pending' | 'approved' | 'rejected' | 'under_review';
  targetAudience?: 'all' | string[];
}

const typeIcons: Record<string, typeof Megaphone> = {
  announcement: Megaphone,
  notification: Bell,
  review: Star,
  update: RefreshCw,
};

const typeColors: Record<string, string> = {
  announcement: 'bg-primary/10 text-primary',
  notification: 'bg-destructive/10 text-destructive',
  review: 'bg-amber-500/10 text-amber-600',
  update: 'bg-emerald-500/10 text-emerald-600',
};

function isExpired(expiresAt?: string | null) {
  if (!expiresAt) return false;
  const expiry = new Date(expiresAt);
  expiry.setHours(23, 59, 59, 999);
  return expiry.getTime() < Date.now();
}

export default function Notifications() {
  const { user } = useAuth();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('dm_read_notifications') || '[]')); } catch { return new Set(); }
  });
  const dismissedKey = user ? `dm_dismissed_notifications_${user.id}` : 'dm_dismissed_notifications_guest';
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      setDismissedIds(new Set(JSON.parse(localStorage.getItem(dismissedKey) || '[]')));
    } catch {
      setDismissedIds(new Set());
    }
  }, [dismissedKey]);

  useEffect(() => {
    let cancelled = false;

    const loadAllNotifications = async () => {
      try {
        const allGeneral = await loadItemsFromDB();
        const generalItems: ContentItem[] = allGeneral
              .filter((i: ContentItem) => {
                if (!i.active || isExpired(i.expiresAt)) return false;
                if (user) return isVisibleToUser(i, user.id);
                return true;
              })
              .map((i: ContentItem) => ({ ...i, source: 'general' as const }));

        if (!user) {
          if (!cancelled) setItems(generalItems);
          return;
        }

        const [upgradeRequests, transactions] = await Promise.all([
          loadUpgradeRequests(),
          loadTransactions(),
        ]);

        const userUpgradeItems: ContentItem[] = upgradeRequests
          .filter(req => req.userId === user.id)
          .map(req => ({
            id: `upgrade-${req.id}`,
            type: 'notification' as const,
            title:
              req.status === 'approved'
                ? 'Upgrade approved'
                : req.status === 'rejected'
                  ? 'Upgrade rejected'
                  : 'Upgrade request pending',
            message:
              req.status === 'approved'
                ? `Your account has been upgraded to ${MEMBERSHIP_LABELS[req.targetLevel as MembershipLevel]}.`
                : req.status === 'rejected'
                  ? `Your request to upgrade to ${MEMBERSHIP_LABELS[req.targetLevel as MembershipLevel]} was rejected.`
                  : `Your request to upgrade from ${MEMBERSHIP_LABELS[req.currentLevel as MembershipLevel]} to ${MEMBERSHIP_LABELS[req.targetLevel as MembershipLevel]} is awaiting admin approval.`,
            date: req.requestedAt,
            active: true,
            dismissible: req.status !== 'pending',
            source: 'upgrade_request',
            relatedStatus: req.status,
          }));

        const userTransactionItems: ContentItem[] = transactions
          .filter(tx => tx.userId === user.id)
          .filter(tx => tx.type === 'upgrade' || tx.status === 'approved' || tx.status === 'rejected' || tx.status === 'under_review')
          .map(tx => ({
            id: `transaction-${tx.id}`,
            type: 'update' as const,
            title:
              tx.status === 'approved'
                ? 'Transaction approved'
                : tx.status === 'rejected'
                  ? 'Transaction rejected'
                  : tx.status === 'under_review'
                    ? 'Transaction under review'
                    : 'Transaction submitted',
            message:
              tx.type === 'upgrade' && tx.upgradeTo
                ? `Your ${tx.type} request for ${tx.upgradeTo} is ${tx.status.replace('_', ' ')}.`
                : `Your ${tx.type} transaction of $${tx.amount.toFixed(2)} is ${tx.status.replace('_', ' ')}.`,
            date: tx.date,
            active: true,
            dismissible: tx.status !== 'pending',
            source: 'transaction',
            relatedStatus: tx.status,
          }));

        if (!cancelled) {
          setItems([...generalItems, ...userUpgradeItems, ...userTransactionItems]);
        }
      } catch {
        if (!cancelled) setItems([]);
      }
    };

    loadAllNotifications();
    const onFocus = () => loadAllNotifications();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, [user]);

  useEffect(() => {
    localStorage.setItem('dm_read_notifications', JSON.stringify([...readIds]));
  }, [readIds]);

  const markRead = (id: string) => setReadIds(prev => new Set(prev).add(id));

  const cancelUpgradeRequest = async (id: string) => {
    const rawId = id.replace('upgrade-', '');
    await deleteUpgradeRequest(rawId);
    setItems(prev => prev.filter(item => item.id !== id));
    toast.success('Upgrade request cancelled');
  };

  const dismissNotification = async (item: ContentItem) => {
    if (item.source === 'upgrade_request' && item.relatedStatus === 'pending') {
      await cancelUpgradeRequest(item.id);
      return;
    }

    // Per-user dismissal: only hide from this user's view, do not delete shared records
    setDismissedIds(prev => {
      const next = new Set(prev).add(item.id);
      try { localStorage.setItem(dismissedKey, JSON.stringify([...next])); } catch {}
      return next;
    });
    toast.success('Notification removed');
  };

  const sorted = useMemo(
    () => [...items]
      .filter(item => !dismissedIds.has(item.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [items, dismissedIds],
  );
  const unreadCount = sorted.filter(n => !readIds.has(n.id)).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Notifications</h1>
          <p className="text-muted-foreground text-sm mt-1">Stay updated with announcements and alerts</p>
        </div>
        {unreadCount > 0 && <Badge className="bg-primary text-primary-foreground">{unreadCount} unread</Badge>}
      </div>

      <div className="space-y-3">
        {sorted.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">No notifications yet.</p>}
         {sorted.map(notif => {
          const Icon = typeIcons[notif.type] || Bell;
          const isUnread = !readIds.has(notif.id);
          return (
             <Card key={notif.id} className={`card-elevated transition-all ${isUnread ? 'border-primary/30 bg-primary/[0.02]' : ''}`}>
              <CardContent className="flex gap-4 py-4">
                <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${typeColors[notif.type] || 'bg-muted text-muted-foreground'}`}>
                  <Icon className="h-5 w-5" />
                </div>
                 <button className="flex-1 min-w-0 text-left" onClick={() => markRead(notif.id)}>
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm font-semibold ${isUnread ? 'text-foreground' : 'text-foreground/80'}`}>
                      {notif.title}
                      {isUnread && <span className="inline-block w-2 h-2 bg-primary rounded-full ml-2 align-middle" />}
                    </p>
                    <span className="text-xs text-muted-foreground shrink-0">{notif.date}</span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{notif.message}</p>
                 </button>
                 <Button
                     variant="ghost"
                     size="icon"
                     className="h-8 w-8 shrink-0"
                     onClick={() => dismissNotification(notif)}
                     title={notif.source === 'upgrade_request' && notif.relatedStatus === 'pending' ? 'Cancel request' : 'Delete notification'}
                   >
                     {notif.source === 'upgrade_request' && notif.relatedStatus === 'pending' ? (
                       <XCircle className="h-4 w-4 text-muted-foreground" />
                     ) : (
                       <Trash2 className="h-4 w-4 text-muted-foreground" />
                     )}
                 </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
