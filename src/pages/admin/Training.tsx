import { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Trash2, Edit, UserCog, Eye, EyeOff, Hash, Users, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { MembershipLevel } from '@/types/membership';
import { supabase } from '@/integrations/supabase/client';
import { loadTrialBonusEnabled, loadTrialBonusAmount } from '@/lib/userStore';

const membershipColors: Record<MembershipLevel, string> = {
  normal: 'bg-slate-700 text-slate-100',
  silver: 'bg-gray-400 text-gray-900',
  gold: 'bg-amber-500 text-amber-950',
  platinum: 'bg-emerald-500 text-emerald-950',
  diamond: 'bg-blue-500 text-blue-950',
};

interface TrainingProfile {
  id: string;
  user_id: string;
  name: string;
  username: string;
  email: string;
  membership: MembershipLevel;
  balance: number;
  invitation_code: string;
  referred_by: string | null;
  transaction_password: string;
  is_training: boolean;
  status: string;
  referral_commission_enabled: boolean;
}

export default function Training() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<TrainingProfile[]>(() => {
    try {
      const cached = localStorage.getItem('dm_training_accounts');
      return cached ? JSON.parse(cached) : [];
    } catch { return []; }
  });
  const [loading, setLoading] = useState(() => {
    try { return !localStorage.getItem('dm_training_accounts'); } catch { return true; }
  });
  const [creating, setCreating] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [createStep, setCreateStep] = useState(1);
  const [editAccount, setEditAccount] = useState<TrainingProfile | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [showEditPw, setShowEditPw] = useState(false);
  const [editPassword, setEditPassword] = useState('');
  const [form, setForm] = useState({
    name: '', username: '', email: '', password: '', transactionPassword: '', membership: 'normal' as MembershipLevel, balance: '0', invitationCode: '', referralCommissionEnabled: false,
  });

  // Load training + virtual accounts from profiles table
  const loadAccounts = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .or('is_training.eq.true,status.eq.virtual')
      .order('created_at', { ascending: false });
    if (data) {
      const mapped = data.map(p => ({
        id: p.id,
        user_id: p.user_id,
        name: p.name,
        username: p.username,
        email: p.email,
        membership: p.membership as MembershipLevel,
        balance: p.balance,
        invitation_code: p.invitation_code,
        referred_by: p.referred_by,
        transaction_password: p.transaction_password,
        is_training: p.is_training,
        status: p.status,
        referral_commission_enabled: !!(p as any).referral_commission_enabled,
      }));
      setAccounts(mapped);
      try { localStorage.setItem('dm_training_accounts', JSON.stringify(mapped)); } catch {}
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAccounts();

    // Realtime subscription for training accounts
    const channel = supabase
      .channel('training-accounts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadAccounts();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  // Resolve referrer name
  const [referrerNames, setReferrerNames] = useState<Record<string, string>>({});
  useEffect(() => {
    const codes = accounts.map(a => a.referred_by).filter(Boolean) as string[];
    if (codes.length === 0) return;
    const uniqueCodes = [...new Set(codes)];
    supabase
      .from('profiles')
      .select('name, invitation_code')
      .in('invitation_code', uniqueCodes)
      .then(({ data }) => {
        if (data) {
          const map: Record<string, string> = {};
          data.forEach(p => { map[p.invitation_code] = p.name; });
          setReferrerNames(map);
        }
      });
  }, [accounts]);

  const handleDeleteAll = async () => {
    if (!confirm('Are you sure you want to delete ALL training/virtual accounts? This cannot be undone.')) return;
    setDeletingAll(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-create-training', {
        body: { action: 'delete-all-training' },
      });
      if (error) throw error;
      toast.success(`Deleted ${data?.deleted || 0} training accounts`);
      setAccounts([]);
      try { localStorage.removeItem('dm_training_accounts'); } catch {}
      loadAccounts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete accounts');
    } finally {
      setDeletingAll(false);
    }
  };

  const handleAdd = async () => {
    if (!form.name.trim() || !form.username.trim() || !form.password.trim()) {
      toast.error('Name, username and password are required');
      return;
    }

    setCreating(true);
    try {
      // If trial bonus is enabled globally, new virtual/training accounts
      // instantly receive the trial bonus amount.
      let balance = parseFloat(form.balance) || 0;
      try {
        const trialEnabled = await loadTrialBonusEnabled();
        if (trialEnabled) {
          const trialAmount = await loadTrialBonusAmount();
          balance = Math.max(balance, trialAmount);
        }
      } catch {}

      const { data, error } = await supabase.functions.invoke('admin-create-training', {
        body: {
          name: form.name.trim(),
          username: form.username.trim(),
          email: form.email.trim() || undefined,
          password: form.password,
          transactionPassword: form.transactionPassword || '000000',
          membership: form.membership,
          balance,
          referredBy: form.invitationCode.trim() || '',
          referralCommissionEnabled: form.referralCommissionEnabled,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success('Training account created');
      setForm({ name: '', username: '', email: '', password: '', transactionPassword: '', membership: 'normal', balance: '0', invitationCode: '', referralCommissionEnabled: false });
      setCreateStep(1);
      setAddOpen(false);
      loadAccounts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create training account');
    } finally {
      setCreating(false);
    }
  };

  const handleEditSave = async () => {
    if (!editAccount) return;
    const updates: Record<string, unknown> = {
      name: editAccount.name,
      username: editAccount.username,
      email: editAccount.email,
      membership: editAccount.membership,
      balance: editAccount.balance,
      transaction_password: editAccount.transaction_password,
      referred_by: editAccount.referred_by || '',
      referral_commission_enabled: editAccount.referral_commission_enabled,
    };

    // Use the admin-update-profile edge function for privileged updates
    await supabase.functions.invoke('admin-update-profile', {
      body: { userId: editAccount.user_id, updates },
    });

    // If password changed, update via admin API through edge function
    if (editPassword.trim()) {
      await supabase.functions.invoke('admin-create-training', {
        body: {
          action: 'update-password',
          userId: editAccount.user_id,
          password: editPassword.trim(),
        },
      });
    }

    toast.success('Training account updated');
    setEditAccount(null);
    setShowEditPw(false);
    setEditPassword('');
    loadAccounts();
  };

  const handleDelete = async (acc: TrainingProfile) => {
    // Delete profile and auth user
    await supabase.from('profiles').delete().eq('user_id', acc.user_id);
    // Note: auth user remains but profile is removed, they can't login
    toast.success('Training account deleted');
    loadAccounts();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="font-display text-xl font-bold">Training Accounts</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Create virtual accounts for training purposes. These accounts can log in to the user panel and perform tasks like normal users.
      </p>

      <div className="flex items-center gap-2 flex-wrap">
        <Button className="gap-2" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" /> Create Training/Virtual Account
        </Button>
        {accounts.length > 0 && (
          <Button variant="destructive" className="gap-2" onClick={handleDeleteAll} disabled={deletingAll}>
            {deletingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Delete All ({accounts.length})
          </Button>
        )}
      </div>

      {/* Accounts list */}
      <div className="space-y-3">
        {accounts.map(acc => (
          <div key={acc.id} className="rounded-xl border bg-card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                <UserCog className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm truncate">{acc.name}</span>
                  <Badge variant="outline" className={`text-[10px] capitalize ${membershipColors[acc.membership]}`}>
                    {acc.membership}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">Training</Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">@{acc.username} · {acc.email}</p>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1"><Hash className="h-3 w-3" /> Code: <span className="font-mono font-medium text-foreground">{acc.invitation_code}</span></span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" /> Referred by: <span className="text-foreground">{acc.referred_by ? (referrerNames[acc.referred_by] || acc.referred_by) : '—'}</span></span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground shrink-0">
              <div className="text-center">
                <p className="font-bold text-foreground text-sm">${acc.balance.toFixed(2)}</p>
                <p>Balance</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" className="h-8 gap-1 text-xs" onClick={() => { setEditAccount({ ...acc }); setShowEditPw(false); setEditPassword(''); }}>
                  <Edit className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button size="sm" variant="destructive" className="h-8 gap-1 text-xs" onClick={() => handleDelete(acc)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {accounts.length === 0 && (
        <div className="rounded-xl border bg-card p-12 text-center">
          <UserCog className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No training accounts yet. Create one to get started.</p>
        </div>
      )}

      {/* Add Dialog - Two Step Wizard */}
      <Dialog open={addOpen} onOpenChange={(open) => { setAddOpen(open); if (!open) setCreateStep(1); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create Training/Virtual Account</DialogTitle>
            <DialogDescription>
              {createStep === 1 ? 'Step 1 of 2 — Enter login credentials.' : 'Step 2 of 2 — Set account details.'}
            </DialogDescription>
          </DialogHeader>

          {createStep === 1 ? (
            <div className="space-y-3">
              <div className="space-y-1"><Label className="text-xs">Full Name</Label><Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Username</Label><Input value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))} /></div>
              <div className="space-y-1">
                <Label className="text-xs">Password</Label>
                <div className="relative">
                  <Input type={showPw ? 'text' : 'password'} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
                  <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setShowPw(!showPw)}>
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Transaction/Withdrawal Password</Label>
                <Input value={form.transactionPassword} onChange={e => setForm(p => ({ ...p, transactionPassword: e.target.value }))} placeholder="e.g. 000000" />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1"><Label className="text-xs">Email (optional)</Label><Input value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Membership Level</Label>
                  <Select value={form.membership} onValueChange={v => setForm(p => ({ ...p, membership: v as MembershipLevel }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="silver">Silver</SelectItem>
                      <SelectItem value="gold">Gold</SelectItem>
                      <SelectItem value="platinum">Platinum</SelectItem>
                      <SelectItem value="diamond">Diamond</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Starting Balance ($)</Label>
                  <Input type="number" min="0" step="0.01" value={form.balance} onChange={e => setForm(p => ({ ...p, balance: e.target.value }))} />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Invitation/Referral Code (optional)</Label>
                <Input value={form.invitationCode} onChange={e => setForm(p => ({ ...p, invitationCode: e.target.value }))} placeholder="Enter referrer's invitation code" />
                <p className="text-[10px] text-muted-foreground">The referrer earns 20% commission on profit from this account's tasks.</p>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="referralCommission" checked={form.referralCommissionEnabled} onChange={e => setForm(p => ({ ...p, referralCommissionEnabled: e.target.checked }))} className="rounded" />
                <Label htmlFor="referralCommission" className="text-xs cursor-pointer">Enable 20% referral commission for referrer</Label>
              </div>
            </div>
          )}

          <DialogFooter>
            {createStep === 1 ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button size="sm" onClick={() => {
                  if (!form.name.trim() || !form.username.trim() || !form.password.trim()) {
                    toast.error('Name, username and password are required');
                    return;
                  }
                  setCreateStep(2);
                }}>Next</Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={() => setCreateStep(1)}>Back</Button>
                <Button size="sm" onClick={handleAdd} disabled={creating}>
                  {creating && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                  Create Account
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editAccount} onOpenChange={() => { setEditAccount(null); setShowEditPw(false); setEditPassword(''); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Training Account</DialogTitle>
            <DialogDescription>Update training account details.</DialogDescription>
          </DialogHeader>
          {editAccount && (
            <div className="space-y-3">
              <div className="space-y-1"><Label className="text-xs">Full Name</Label><Input value={editAccount.name} onChange={e => setEditAccount({ ...editAccount, name: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs">Username</Label><Input value={editAccount.username} onChange={e => setEditAccount({ ...editAccount, username: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs">Email</Label><Input value={editAccount.email} onChange={e => setEditAccount({ ...editAccount, email: e.target.value })} /></div>
              <div className="space-y-1">
                <Label className="text-xs">New Password (leave empty to keep current)</Label>
                <div className="relative">
                  <Input type={showEditPw ? 'text' : 'password'} value={editPassword} onChange={e => setEditPassword(e.target.value)} placeholder="••••••••" />
                  <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setShowEditPw(!showEditPw)}>
                    {showEditPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Transaction/Withdrawal Password</Label>
                <Input value={editAccount.transaction_password} onChange={e => setEditAccount({ ...editAccount, transaction_password: e.target.value })} placeholder="e.g. 000000" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Membership</Label>
                  <Select value={editAccount.membership} onValueChange={v => setEditAccount({ ...editAccount, membership: v as MembershipLevel })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="silver">Silver</SelectItem>
                      <SelectItem value="gold">Gold</SelectItem>
                      <SelectItem value="platinum">Platinum</SelectItem>
                      <SelectItem value="diamond">Diamond</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Balance ($)</Label>
                  <Input type="number" min="0" step="0.01" value={editAccount.balance} onChange={e => setEditAccount({ ...editAccount, balance: parseFloat(e.target.value) || 0 })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Invitation Code</Label>
                <Input value={editAccount.invitation_code} readOnly className="font-mono bg-muted" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Referral Code (referrer)</Label>
                <Input value={editAccount.referred_by || ''} onChange={e => setEditAccount({ ...editAccount, referred_by: e.target.value })} placeholder="Referrer's invitation code" />
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="editReferralCommission" checked={editAccount.referral_commission_enabled} onChange={e => setEditAccount({ ...editAccount, referral_commission_enabled: e.target.checked })} className="rounded" />
                <Label htmlFor="editReferralCommission" className="text-xs cursor-pointer">Enable 20% referral commission for referrer</Label>
              </div>
            </div>
          )}
          <DialogFooter><Button className="w-full" onClick={handleEditSave}>Save Changes</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
