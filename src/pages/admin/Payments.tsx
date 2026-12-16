import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Clock, CheckCircle2, XCircle, Search, Trash2, Eye, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { type Transaction } from '@/lib/transactionStore';
import { adminLoadTransactions, adminUpdateTransaction, adminDeleteTransaction } from '@/lib/adminTransactionApi';
import { updateUpgradeRequest, getUpgradeRequests, clearUpgradeTarget } from '@/lib/upgradeStore';
import { adminUpdateProfile } from '@/lib/profileStore';
import type { MembershipLevel } from '@/types/membership';
import { supabase } from '@/integrations/supabase/client';

const statusConfig: Record<string, { icon: typeof CheckCircle2; className: string; label: string }> = {
  pending: { icon: Clock, className: 'text-yellow-600 bg-yellow-500/10 border-yellow-500/20', label: 'Pending' },
  under_review: { icon: RotateCcw, className: 'text-blue-600 bg-blue-500/10 border-blue-500/20', label: 'Under Review' },
  approved: { icon: CheckCircle2, className: 'text-green-600 bg-green-500/10 border-green-500/20', label: 'Approved' },
  rejected: { icon: XCircle, className: 'text-destructive bg-destructive/10 border-destructive/20', label: 'Rejected' },
};

export default function Payments() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try {
      const cached = localStorage.getItem('dm_admin_payments');
      return cached ? JSON.parse(cached) : [];
    } catch { return []; }
  });
  const [search, setSearch] = useState('');
  const [viewTx, setViewTx] = useState<Transaction | null>(null);
  const [trackingDialog, setTrackingDialog] = useState<Transaction | null>(null);
  const [trackingStatus, setTrackingStatus] = useState<Transaction['status']>('pending');
  const [trackingNote, setTrackingNote] = useState('');

  const refresh = useCallback(async () => {
    const tx = await adminLoadTransactions();
    if (!tx) return;
    setTransactions(tx);
    try { localStorage.setItem('dm_admin_payments', JSON.stringify(tx)); } catch {}
  }, []);

  useEffect(() => {
    void refresh();

    const channel = supabase
      .channel('admin-payments-' + Date.now())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => {
        void refresh();
      })
      .subscribe();

    const syncVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };

    const interval = window.setInterval(syncVisible, 2000);
    window.addEventListener('focus', syncVisible);
    document.addEventListener('visibilitychange', syncVisible);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(interval);
      window.removeEventListener('focus', syncVisible);
      document.removeEventListener('visibilitychange', syncVisible);
    };
  }, [refresh]);

  const filtered = transactions.filter(tx => {
    // Exclude upgrade transactions — those belong on the Upgrades page
    if (tx.type === 'upgrade') return false;
    if (!search) return true;
    return tx.userName.toLowerCase().includes(search.toLowerCase()) || tx.id.includes(search);
  });

  const optimisticUpdate = (id: string, status: Transaction['status']) => {
    setTransactions(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  };

  const handleApprove = async (tx: Transaction) => {
    optimisticUpdate(tx.id, 'approved');
    const updated = await adminUpdateTransaction(tx.id, { status: 'approved' });
    if (!updated) {
      optimisticUpdate(tx.id, tx.status);
      toast.error('Failed to approve transaction');
      return;
    }

    if (tx.type === 'upgrade' && tx.upgradeTo) {
      const targetLevel = tx.upgradeTo.toLowerCase() as MembershipLevel;
      await adminUpdateProfile(tx.userId, { membership: targetLevel });
      await clearUpgradeTarget(tx.userId);
      const requests = getUpgradeRequests();
      const req = requests.find(r => r.userId === tx.userId && r.status === 'pending');
      if (req) await updateUpgradeRequest(req.id, { status: 'approved' });
    }

    await refresh();
    toast.success(`Transaction ${tx.id.slice(-6)} approved${tx.type === 'upgrade' ? ' — user upgraded!' : ''}`);
  };

  const handleReject = async (tx: Transaction) => {
    optimisticUpdate(tx.id, 'rejected');
    const updated = await adminUpdateTransaction(tx.id, { status: 'rejected' });
    if (!updated) {
      optimisticUpdate(tx.id, tx.status);
      toast.error('Failed to reject transaction');
      return;
    }
    await refresh();
    toast.success(`Transaction ${tx.id.slice(-6)} rejected`);
  };

  const handlePending = async (tx: Transaction) => {
    optimisticUpdate(tx.id, 'pending');
    const updated = await adminUpdateTransaction(tx.id, { status: 'pending' });
    if (!updated) {
      optimisticUpdate(tx.id, tx.status);
      toast.error('Failed to update transaction');
      return;
    }
    await refresh();
    toast.success(`Transaction ${tx.id.slice(-6)} set to pending`);
  };

  const handleDelete = async (tx: Transaction) => {
    const deleted = await adminDeleteTransaction(tx.id);
    if (!deleted) {
      toast.error('Failed to delete transaction');
      return;
    }
    await refresh();
    toast.success('Transaction deleted');
  };

  const handleTrackingSave = async () => {
    if (!trackingDialog) return;
    const updated = await adminUpdateTransaction(trackingDialog.id, {
      status: trackingStatus,
      tracking: trackingNote || trackingDialog.tracking,
    });
    if (!updated) {
      toast.error('Failed to update tracking');
      return;
    }
    await refresh();
    toast.success('Tracking updated');
    setTrackingDialog(null);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Payment Management</h1>
        <Badge variant="secondary" className="ml-auto">{transactions.length} Total</Badge>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by name or transaction ID..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <Clock className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No transactions found</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(tx => {
            const si = statusConfig[tx.status] || statusConfig.pending;
            const StatusIcon = si.icon;
            return (
              <div key={tx.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-bold">{tx.userName}</p>
                      <Badge variant="outline" className={`text-[10px] gap-1 ${si.className}`}>
                        <StatusIcon className="h-3 w-3" /> {si.label}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] capitalize">{tx.type}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{tx.crypto}</span>
                      <span className="font-mono">ID: ...{tx.id.slice(-8)}</span>
                      <span>{tx.date}</span>
                      {tx.tracking && <span className="text-primary">Tracking: {tx.tracking}</span>}
                    </div>
                  </div>
                  <p className={`text-lg font-bold font-display shrink-0 ${tx.type === 'deposit' || tx.type === 'upgrade' ? 'text-green-600' : 'text-orange-500'}`}>
                    {tx.type === 'withdraw' ? '-' : '+'}${tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </p>
                </div>

                <div className="flex items-center gap-2 mt-3 pt-3 border-t flex-wrap">
                  <Button size="sm" variant="ghost" className="text-xs gap-1" onClick={() => setViewTx(tx)}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  {tx.status !== 'approved' && tx.status !== 'rejected' && (
                    <Button size="sm" variant="ghost" className="text-xs gap-1 text-green-600 hover:text-green-700 hover:bg-green-50" onClick={() => handleApprove(tx)}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                  )}
                  {tx.status !== 'approved' && tx.status !== 'rejected' && (
                    <Button size="sm" variant="ghost" className="text-xs gap-1 text-destructive hover:bg-destructive/10" onClick={() => handleReject(tx)}>
                      <XCircle className="h-3.5 w-3.5" /> Decline
                    </Button>
                  )}
                  {tx.status !== 'approved' && tx.status !== 'rejected' && tx.status !== 'pending' && (
                    <Button size="sm" variant="ghost" className="text-xs gap-1 text-yellow-600 hover:bg-yellow-50" onClick={() => handlePending(tx)}>
                      <Clock className="h-3.5 w-3.5" /> Pending
                    </Button>
                  )}
                  {tx.status !== 'approved' && tx.status !== 'rejected' && (
                    <Button size="sm" variant="ghost" className="text-xs gap-1" onClick={() => { setTrackingDialog(tx); setTrackingStatus(tx.status); setTrackingNote(tx.tracking); }}>
                      <RotateCcw className="h-3.5 w-3.5" /> Tracking
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="text-xs gap-1 text-destructive hover:bg-destructive/10 ml-auto" onClick={() => handleDelete(tx)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!viewTx} onOpenChange={() => setViewTx(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Transaction Details</DialogTitle>
            <DialogDescription>Full details of this transaction.</DialogDescription>
          </DialogHeader>
          {viewTx && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-muted-foreground">User</p><p className="font-semibold">{viewTx.userName}</p></div>
                <div><p className="text-xs text-muted-foreground">Type</p><p className="font-semibold capitalize">{viewTx.type}</p></div>
                <div><p className="text-xs text-muted-foreground">Crypto</p><p className="font-semibold">{viewTx.crypto}</p></div>
                <div><p className="text-xs text-muted-foreground">Amount</p><p className="font-semibold">${viewTx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p></div>
                <div><p className="text-xs text-muted-foreground">Status</p>
                  <Badge variant="outline" className={`text-[10px] gap-1 ${statusConfig[viewTx.status]?.className || ''}`}>
                    {statusConfig[viewTx.status]?.label || viewTx.status}
                  </Badge>
                </div>
                <div><p className="text-xs text-muted-foreground">Date</p><p className="font-semibold">{viewTx.date}</p></div>
                <div className="col-span-2"><p className="text-xs text-muted-foreground">TX Hash</p><p className="font-mono text-xs break-all">{viewTx.txHash}</p></div>
                {viewTx.walletAddress && (
                  <div className="col-span-2"><p className="text-xs text-muted-foreground">Wallet Address</p><p className="font-mono text-xs break-all">{viewTx.walletAddress}</p></div>
                )}
                {viewTx.tracking && (
                  <div className="col-span-2"><p className="text-xs text-muted-foreground">Tracking</p><p className="font-semibold text-primary">{viewTx.tracking}</p></div>
                )}
              </div>
              {viewTx.proofImage && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Proof of Payment</p>
                  <div className="rounded-lg border overflow-hidden">
                    <img src={viewTx.proofImage} alt="Proof" className="w-full max-h-64 object-contain bg-muted" />
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!trackingDialog} onOpenChange={() => setTrackingDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Update Tracking</DialogTitle>
            <DialogDescription>Set payment status and tracking info for {trackingDialog?.userName}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select value={trackingStatus} onValueChange={(v: Transaction['status']) => setTrackingStatus(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="under_review">Under Review</SelectItem>
                  <SelectItem value="approved">Successful</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tracking Note</Label>
              <Input value={trackingNote} onChange={e => setTrackingNote(e.target.value)} placeholder="e.g. Payment confirmed on blockchain" />
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={handleTrackingSave}>Save Tracking</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
