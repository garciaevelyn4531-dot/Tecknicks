import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Clock, CheckCircle2, XCircle, Search, ArrowUpCircle, Eye, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  loadUpgradeRequests,
  updateUpgradeRequest,
  deleteUpgradeRequest,
  clearUpgradeTarget,
  type UpgradeRequest,
} from '@/lib/upgradeStore';
import { adminUpdateTransaction } from '@/lib/adminTransactionApi';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { MEMBERSHIP_DEPOSITS } from '@/lib/upgradeStore';

const statusConfig: Record<string, { icon: typeof CheckCircle2; className: string; label: string }> = {
  pending: { icon: Clock, className: 'text-yellow-600 bg-yellow-500/10 border-yellow-500/20', label: 'Pending' },
  approved: { icon: CheckCircle2, className: 'text-green-600 bg-green-500/10 border-green-500/20', label: 'Approved' },
  rejected: { icon: XCircle, className: 'text-destructive bg-destructive/10 border-destructive/20', label: 'Rejected' },
};

const levelColors: Record<string, string> = {
  normal: 'bg-slate-500/10 text-slate-600 border-slate-500/20',
  silver: 'bg-gray-400/10 text-gray-500 border-gray-400/20',
  gold: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  platinum: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  diamond: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
};

export default function Upgrades() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<UpgradeRequest[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [viewReq, setViewReq] = useState<UpgradeRequest | null>(null);

  const refresh = useCallback(async () => {
    const data = await loadUpgradeRequests();
    setRequests(data);
  }, []);

  useEffect(() => {
    void refresh();

    const channel = supabase
      .channel('admin-upgrades-' + Date.now())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'upgrade_requests' }, () => {
        void refresh();
      })
      .subscribe();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 3000);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(interval);
    };
  }, [refresh]);

  const filtered = requests.filter(r => {
    if (filter !== 'all' && r.status !== filter) return false;
    if (!search) return true;
    return (
      r.userName.toLowerCase().includes(search.toLowerCase()) ||
      r.userId.includes(search) ||
      r.id.includes(search)
    );
  });

  const pendingCount = requests.filter(r => r.status === 'pending').length;

  const handleApprove = async (req: UpgradeRequest) => {
    // Optimistic
    setRequests(prev => prev.map(r => r.id === req.id ? { ...r, status: 'approved' as const } : r));

    // Update upgrade request
    await updateUpgradeRequest(req.id, { status: 'approved' });

    // Update user's membership via edge function
    await supabase.functions.invoke('admin-update-profile', {
      body: {
        userId: req.userId,
        updates: { membership: req.targetLevel },
      },
    });

    // Clear any upgrade target
    await clearUpgradeTarget(req.userId);

    // Also approve matching pending upgrade transaction
    const { data: txRows } = await supabase
      .from('transactions')
      .select('id')
      .eq('user_id', req.userId)
      .eq('type', 'upgrade')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1);

    if (txRows && txRows.length > 0) {
      await adminUpdateTransaction(txRows[0].id, { status: 'approved' });
    }

    await refresh();
    toast.success(`${req.userName} upgraded to ${MEMBERSHIP_LABELS[req.targetLevel] || req.targetLevel}!`);
  };

  const handleReject = async (req: UpgradeRequest) => {
    setRequests(prev => prev.map(r => r.id === req.id ? { ...r, status: 'rejected' as const } : r));
    await updateUpgradeRequest(req.id, { status: 'rejected' });

    // Also reject matching pending upgrade transaction
    const { data: txRows } = await supabase
      .from('transactions')
      .select('id')
      .eq('user_id', req.userId)
      .eq('type', 'upgrade')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1);

    if (txRows && txRows.length > 0) {
      await adminUpdateTransaction(txRows[0].id, { status: 'rejected' });
    }

    await refresh();
    toast.success(`Upgrade request from ${req.userName} rejected.`);
  };

  const handleDelete = async (req: UpgradeRequest) => {
    setRequests(prev => prev.filter(r => r.id !== req.id));
    await deleteUpgradeRequest(req.id);
    await refresh();
    toast.success('Upgrade request deleted.');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2">
          <ArrowUpCircle className="h-5 w-5 text-primary" />
          <h1 className="font-display text-xl font-bold">Upgrade Requests</h1>
        </div>
        {pendingCount > 0 && (
          <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 ml-2">
            {pendingCount} Pending
          </Badge>
        )}
        <Badge variant="secondary" className="ml-auto">{requests.length} Total</Badge>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex gap-1.5">
          {(['all', 'pending', 'approved', 'rejected'] as const).map(f => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? 'default' : 'outline'}
              onClick={() => setFilter(f)}
              className="capitalize text-xs"
            >
              {f}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <ArrowUpCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">
            {filter === 'pending' ? 'No pending upgrade requests' : 'No upgrade requests found'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(req => {
            const si = statusConfig[req.status] || statusConfig.pending;
            const StatusIcon = si.icon;
            const deposit = MEMBERSHIP_DEPOSITS[req.targetLevel] || 0;
            return (
              <div key={req.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <p className="text-sm font-bold">{req.userName}</p>
                      <Badge variant="outline" className={`text-[10px] gap-1 ${si.className}`}>
                        <StatusIcon className="h-3 w-3" /> {si.label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      <Badge variant="outline" className={`text-[10px] capitalize ${levelColors[req.currentLevel] || ''}`}>
                        {MEMBERSHIP_LABELS[req.currentLevel] || req.currentLevel}
                      </Badge>
                      <span className="text-xs text-muted-foreground">→</span>
                      <Badge variant="outline" className={`text-[10px] capitalize font-bold ${levelColors[req.targetLevel] || ''}`}>
                        {MEMBERSHIP_LABELS[req.targetLevel] || req.targetLevel}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mt-2">
                      <span className="font-mono">ID: ...{req.id.slice(-8)}</span>
                      <span>{new Date(req.requestedAt).toLocaleDateString()}</span>
                      <span className="font-semibold text-primary">${deposit.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-3 pt-3 border-t flex-wrap">
                  <Button size="sm" variant="ghost" className="text-xs gap-1" onClick={() => setViewReq(req)}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  {req.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs gap-1 text-green-600 hover:text-green-700 hover:bg-green-50"
                        onClick={() => handleApprove(req)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs gap-1 text-destructive hover:bg-destructive/10"
                        onClick={() => handleReject(req)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Decline
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs gap-1 text-destructive hover:bg-destructive/10 ml-auto"
                    onClick={() => handleDelete(req)}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Dialog */}
      <Dialog open={!!viewReq} onOpenChange={() => setViewReq(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Upgrade Request Details</DialogTitle>
            <DialogDescription>Full details of this upgrade request.</DialogDescription>
          </DialogHeader>
          {viewReq && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">User</p>
                  <p className="font-semibold">{viewReq.userName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge variant="outline" className={`text-[10px] gap-1 ${statusConfig[viewReq.status]?.className || ''}`}>
                    {statusConfig[viewReq.status]?.label || viewReq.status}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Current Level</p>
                  <p className="font-semibold capitalize">{MEMBERSHIP_LABELS[viewReq.currentLevel] || viewReq.currentLevel}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Target Level</p>
                  <p className="font-semibold capitalize">{MEMBERSHIP_LABELS[viewReq.targetLevel] || viewReq.targetLevel}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Deposit Required</p>
                  <p className="font-semibold">${(MEMBERSHIP_DEPOSITS[viewReq.targetLevel] || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Requested</p>
                  <p className="font-semibold">{new Date(viewReq.requestedAt).toLocaleString()}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground">User ID</p>
                  <p className="font-mono text-xs break-all">{viewReq.userId}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
