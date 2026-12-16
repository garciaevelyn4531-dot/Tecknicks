import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Eye, EyeOff, DollarSign, Ban, Mail, Hash, Users, Key, Star, Pencil, Trash2, MapPin, Plus, Minus, ShieldCheck, Save, Phone, ArrowUpCircle } from 'lucide-react';
import { LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { adminUpdateProfile, fetchAllProfiles, invalidateProfileCache, resolveReferrerCloud, type ProfileData } from '@/lib/profileStore';
import { getDemoCredentials, setDemoCredentials, SUPER_ADMIN_LOGIN_EMAIL } from '@/lib/userStore';
import { adjustAdminFunds } from '@/lib/adminFunds.functions';

type UserDisplayRow =
  | { type: 'single'; users: [ProfileData] }
  | { type: 'pair'; users: [ProfileData, ProfileData]; invitationCode: string };

type PairSelectionState = {
  users: [ProfileData, ProfileData];
  invitationCode: string;
};

const buildInvitationPairMap = (profiles: ProfileData[]) => {
  const realByInvitationCode = new Map(
    profiles
      .filter((profile) => !profile.is_training)
      .map((profile) => [profile.invitation_code, profile] as const)
  );

  const pairMap = new Map<string, ProfileData>();

  profiles.forEach((profile) => {
    if (!profile.is_training || !profile.referred_by) return;

    const realAccount = realByInvitationCode.get(profile.referred_by);
    if (realAccount) {
      pairMap.set(realAccount.user_id, profile);
      pairMap.set(profile.user_id, realAccount);
    }
  });

  return pairMap;
};

const buildDisplayRows = (profiles: ProfileData[]): UserDisplayRow[] => {
  const realByInvitationCode = new Map(
    profiles
      .filter((profile) => !profile.is_training)
      .map((profile) => [profile.invitation_code, profile] as const)
  );

  const trainingByReferralCode = new Map<string, ProfileData>();
  profiles.forEach((profile) => {
    if (profile.is_training && profile.referred_by && !trainingByReferralCode.has(profile.referred_by)) {
      trainingByReferralCode.set(profile.referred_by, profile);
    }
  });

  const handled = new Set<string>();
  const rows: UserDisplayRow[] = [];

  profiles.forEach((profile) => {
    if (handled.has(profile.user_id)) return;

    const realAccount = profile.is_training && profile.referred_by
      ? realByInvitationCode.get(profile.referred_by)
      : !profile.is_training
        ? profile
        : undefined;

    const virtualAccount = profile.is_training
      ? profile
      : trainingByReferralCode.get(profile.invitation_code);

    if (realAccount && virtualAccount) {
      rows.push({
        type: 'pair',
        users: [realAccount, virtualAccount],
        invitationCode: virtualAccount.referred_by || realAccount.invitation_code || '',
      });
      handled.add(realAccount.user_id);
      handled.add(virtualAccount.user_id);
      return;
    }

    rows.push({ type: 'single', users: [profile] });
    handled.add(profile.user_id);
  });

  return rows;
};

export default function AdminUsers() {
  const { user: authUser, startImpersonation } = useAuth();
  const navigate = useNavigate();
  const isSuperAdmin = authUser?.email?.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase();
  const [users, setUsers] = useState<ProfileData[]>(() => {
    // Initialize from localStorage cache so users are visible immediately
    try {
      const raw = localStorage.getItem('dm_profiles_cache');
      if (raw) {
        const parsed = JSON.parse(raw) as ProfileData[];
        if (parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<ProfileData | null>(null);
  const [fundsUser, setFundsUser] = useState<ProfileData | null>(null);
  const [fundsAmount, setFundsAmount] = useState('');
  const [fundsMode, setFundsMode] = useState<'add' | 'deduct' | 'clear_onhold' | 'add_today' | 'deduct_today' | 'add_onhold' | 'deduct_onhold'>('add');
  const [editUser, setEditUser] = useState<ProfileData | null>(null);
  const [editForm, setEditForm] = useState({ name: '', username: '', email: '', phone: '', password: '', transactionPassword: '', creditScore: '' });
  const [referrerNames, setReferrerNames] = useState<Record<string, string>>({});
  const [upgradeUser, setUpgradeUser] = useState<ProfileData | null>(null);
  const [upgradeLevel, setUpgradeLevel] = useState<MembershipLevel>('silver');
  const [showPassword, setShowPassword] = useState(false);
  const [showTxPassword, setShowTxPassword] = useState(false);
  const [pairSelection, setPairSelection] = useState<PairSelectionState | null>(null);
  const loadIdRef = useRef(0);

  const [todayEarnings, setTodayEarnings] = useState<Record<string, number>>({});

  const loadTodayEarnings = useCallback(async () => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const { data, error } = await supabase
      .from('submissions')
      .select('user_id, profit')
      .gte('submitted_at', start.toISOString());
    if (error) { console.error('Failed to load today\'s earnings:', error); return; }
    const totals: Record<string, number> = {};
    (data ?? []).forEach((row: any) => {
      totals[row.user_id] = (totals[row.user_id] ?? 0) + Number(row.profit ?? 0);
    });
    setTodayEarnings(totals);
  }, []);

  const fetchTodayEarningsForUser = useCallback(async (userId: string) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const { data, error } = await supabase
      .from('submissions')
      .select('profit')
      .eq('user_id', userId)
      .gte('submitted_at', start.toISOString());
    if (error) { console.error('Failed to load today\'s earnings:', error); return 0; }
    return (data ?? []).reduce((sum, row: any) => sum + Number(row.profit ?? 0), 0);
  }, []);

  const loadUsers = useCallback(async () => {
    const id = ++loadIdRef.current;
    const profiles = await fetchAllProfiles();
    // Only apply if this is the latest request and data is non-empty
    if (id !== loadIdRef.current) return;
    if (profiles.length === 0) return; // Never wipe the list
    setUsers(profiles);
    // Resolve referrer names in background
    const names: Record<string, string> = {};
    for (const p of profiles) {
      if (p.referred_by && !names[p.referred_by]) {
        const name = await resolveReferrerCloud(p.referred_by);
        if (name) names[p.referred_by] = name;
      }
    }
    if (id === loadIdRef.current) {
      setReferrerNames(prev => ({ ...prev, ...names }));
    }
  }, []);

  useEffect(() => {
    if (!authUser) return;
    loadUsers();
    loadTodayEarnings();

    // Realtime: apply fund changes to the visible row instantly, then reconcile.
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => { void loadUsers(); }, 600);
    };

    const channel = supabase
      .channel('admin-profiles-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload: any) => {
        const row = payload?.new;
        if (row?.user_id && typeof row.balance !== 'undefined') {
          setUsers((current) => current.map((profile) => (
            profile.user_id === row.user_id
              ? {
                  ...profile,
                  balance: Number(row.balance),
                  on_hold_balance: Number(row.on_hold_balance ?? 0),
                  negative_cleared: !!row.negative_cleared,
                }
              : profile
          )));
        }
        scheduleReload();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, () => {
        void loadTodayEarnings();
      })
      .subscribe();

    const refreshInterval = setInterval(() => { void loadTodayEarnings(); }, 60_000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(refreshInterval);
      supabase.removeChannel(channel);
    };
  }, [authUser, loadUsers, loadTodayEarnings]);

  useEffect(() => {
    if (selectedUser) {
      const updated = users.find(u => u.user_id === selectedUser.user_id);
      if (updated) setSelectedUser(updated);
    }
  }, [users]);

  const eligibleUsers = useMemo(
    () => users.filter((u) => {
      if (u.email.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase()) return false;
      return isSuperAdmin || (u.role !== 'admin' && u.role !== 'super_admin');
    }),
    [isSuperAdmin, users]
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = buildDisplayRows(eligibleUsers);

    if (!query) return rows;

    return rows.filter(row =>
      row.users.some(user =>
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.username.toLowerCase().includes(query) ||
        user.referred_by.toLowerCase().includes(query)
      )
    );
  }, [eligibleUsers, search]);

  const invitationPairMap = useMemo(() => buildInvitationPairMap(eligibleUsers), [eligibleUsers]);
  const activeFundsUser = fundsUser ? users.find(u => u.user_id === fundsUser.user_id) ?? fundsUser : null;
  const selectedPairAccount = selectedUser ? invitationPairMap.get(selectedUser.user_id) ?? null : null;

  const membershipColor = (m: MembershipLevel) => {
    const colors: Record<MembershipLevel, string> = {
      normal: 'bg-muted text-muted-foreground',
      silver: 'bg-membership-silver text-white',
      gold: 'bg-membership-gold text-white',
      platinum: 'bg-membership-platinum text-white',
      diamond: 'bg-membership-diamond text-white',
    };
    return colors[m];
  };

  const getInitials = (name: string) =>
    name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  const initialsColor = (index: number) => {
    const colors = ['bg-primary', 'bg-accent', 'bg-membership-gold', 'bg-membership-diamond'];
    return colors[index % colors.length];
  };

  const handleSuspendToggle = async (userId: string) => {
    const user = users.find(u => u.user_id === userId);
    if (!user) return;
    const newStatus = user.status === 'active' ? 'suspended' : 'active';
    const success = await adminUpdateProfile(userId, { status: newStatus });
    if (!success) {
      toast.error(`Failed to ${newStatus === 'suspended' ? 'suspend' : 'unsuspend'} ${user.name}`);
      return;
    }

    setUsers((currentUsers) => currentUsers.map((profile) => (
      profile.user_id === userId ? { ...profile, status: newStatus } : profile
    )));
    setSelectedUser((currentUser) => (
      currentUser?.user_id === userId ? { ...currentUser, status: newStatus } : currentUser
    ));
    toast[newStatus === 'suspended' ? 'warning' : 'success'](
      `${user.name} ${newStatus === 'suspended' ? 'suspended' : 'unsuspended'}`
    );
  };

   const handleFundsSubmit = async () => {
    if (!fundsUser) return;

    const amount = fundsMode === 'clear_onhold' ? 1 : parseFloat(fundsAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }

    let result;
    try {
      result = await adjustAdminFunds({ userId: fundsUser.user_id, amount, mode: fundsMode });
    } catch (error) {
      console.error('Funds adjustment failed:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to update funds');
      return;
    }

    setUsers((current) => current.map((profile) => (
      profile.user_id === fundsUser.user_id
        ? {
            ...profile,
            balance: result.balance,
            on_hold_balance: result.onHoldBalance,
            negative_cleared: result.negativeCleared,
          }
        : profile
    )));

    setTodayEarnings((current) => ({ ...current, [fundsUser.user_id]: result.todayEarnings }));
    invalidateProfileCache(fundsUser.user_id);
    toast.success(`Funds updated. Balance: $${result.balance.toFixed(2)}, on hold: $${result.onHoldBalance.toFixed(2)}, today: $${result.todayEarnings.toFixed(2)}`);

    setFundsUser(null);
    setFundsAmount('');
  };

  const openEditDialog = (u: ProfileData) => {
    setEditUser(u);
    setShowPassword(false);
    setShowTxPassword(false);
    setEditForm({
      name: u.name,
      username: u.username,
      email: u.email,
      phone: u.phone || '',
      password: '',
      transactionPassword: u.transaction_password || getDemoCredentials(u.user_id).transactionPassword,
      creditScore: String(u.credit_score),
    });
  };

  const handleEditSubmit = async () => {
    if (!editUser) return;
    if (!editForm.name.trim() || !editForm.username.trim() || !editForm.email.trim()) {
      toast.error('Name, username and email are required');
      return;
    }

    const changes: string[] = [];
    if (editForm.name !== editUser.name) changes.push('Name');
    if (editForm.username !== editUser.username) changes.push('Username');
    if (editForm.email !== editUser.email) changes.push('Email');
    if (editForm.phone !== (editUser.phone || '')) changes.push('Phone');
    if (editForm.transactionPassword !== (editUser.transaction_password || getDemoCredentials(editUser.user_id).transactionPassword)) changes.push('Transaction Password');
    if (editForm.creditScore !== String(editUser.credit_score)) changes.push('Credit Score');

    if (changes.length === 0 && !editForm.password) {
      toast.info('No changes made');
      setEditUser(null);
      return;
    }

    const updates: Record<string, unknown> = {
      name: editForm.name.trim(),
      username: editForm.username.trim(),
      phone: editForm.phone.trim(),
      transaction_password: editForm.transactionPassword || '000000',
      credit_score: parseInt(editForm.creditScore) || 0,
    };
    if (editForm.email.trim() !== editUser.email) {
      updates.email = editForm.email.trim();
    }

    const updated = await adminUpdateProfile(editUser.user_id, updates, editForm.password || undefined);
    if (!updated) {
      toast.error('Failed to update profile');
      return;
    }
    setDemoCredentials(editUser.user_id, {
      ...(editForm.password ? { password: editForm.password } : {}),
      transactionPassword: editForm.transactionPassword || '000000',
    });
    if (editForm.password) changes.push('Password');

    invalidateProfileCache(editUser.user_id);
    await loadUsers();
    
    toast.success(`${editUser.name}'s account updated: ${changes.join(', ')}`, { duration: 5000 });
    setEditUser(null);
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('⚠️ DELETE USER: This will permanently delete this user account, all their task assignments, and submission records. This action is IRREVERSIBLE. Continue?')) return;

    // Delete related data first (task assignments and submissions), then the profile
    await Promise.all([
      supabase.from('task_assignments').delete().eq('user_id', userId),
      supabase.from('submissions').delete().eq('user_id', userId),
    ]);

    const { error } = await supabase.from('profiles').delete().eq('user_id', userId);
    if (error) {
      const cachedProfiles = users.filter((profile) => profile.user_id !== userId);
      try {
        localStorage.setItem('dm_profiles_cache', JSON.stringify(cachedProfiles));
      } catch {}
    }
    // Remove from local state immediately
    setUsers(prev => prev.filter(u => u.user_id !== userId));
    setSelectedUser(null);
    toast.success('User deleted permanently. This action cannot be undone.');
  };

  const handleUpgradeSubmit = async () => {
    if (!upgradeUser) return;
    if (upgradeLevel === upgradeUser.membership) {
      toast.info('User is already at this level');
      return;
    }
    const updated = await adminUpdateProfile(upgradeUser.user_id, { membership: upgradeLevel });
    if (!updated) {
      toast.error('Failed to update membership');
      return;
    }
    setUsers((currentUsers) => currentUsers.map((profile) => (
      profile.user_id === upgradeUser.user_id ? { ...profile, membership: upgradeLevel } : profile
    )));
    await loadUsers();
    toast.success(`${upgradeUser.name} updated to ${MEMBERSHIP_LABELS[upgradeLevel]}!`);
    setUpgradeUser(null);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="font-display text-2xl font-bold">User Management</h1>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search users..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
      </div>

      {filteredRows.length === 0 && (
        <div className="text-center py-20 text-muted-foreground">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p className="text-lg font-medium">No registered users yet</p>
          <p className="text-sm">Users will appear here once they sign up</p>
        </div>
      )}

      <div className="rounded-xl border bg-card divide-y">
        {filteredRows.map((row, idx) => {
          if (row.type === 'pair') {
            const pairUsers = [...row.users].sort((a, b) => Number(a.is_training) - Number(b.is_training));

            return (
              <button
                key={`pair-${pairUsers.map(user => user.id).join('-')}`}
                onClick={() => setPairSelection({ users: row.users, invitationCode: row.invitationCode })}
                className="w-full px-4 py-3 hover:bg-muted/50 transition-colors text-left"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap text-xs text-muted-foreground mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-[10px] px-2 py-0.5">INVITATION PAIR</Badge>
                    <span>Tap to choose real or virtual account</span>
                  </div>
                  {row.invitationCode && <span className="font-mono">Code used: {row.invitationCode}</span>}
                </div>

                <div className="flex flex-wrap items-stretch gap-3">
                  {pairUsers.map((user, pairIdx) => (
                    <div
                      key={user.id}
                      className="flex min-w-[260px] flex-1 items-center gap-3 rounded-xl border bg-background px-4 py-3"
                    >
                      <div className={`h-9 w-9 rounded-full ${initialsColor(idx + pairIdx)} flex items-center justify-center text-white font-bold text-xs shrink-0`}>
                        {getInitials(user.name)}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm text-foreground truncate">{user.name}</p>
                          <Badge variant="secondary" className="text-[10px] px-2 py-0.5 shrink-0">
                            {user.is_training ? 'VIRTUAL' : 'REAL'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">@{user.username}</p>
                      </div>
                      <Badge className={`text-[10px] px-2 py-0.5 shrink-0 ${membershipColor(user.membership)}`}>
                        {MEMBERSHIP_LABELS[user.membership].toUpperCase()}
                      </Badge>
                    </div>
                  ))}
                </div>
              </button>
            );
          }

          const u = row.users[0];

          return (
            <button
              key={u.id}
              onClick={() => setSelectedUser(u)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
            >
              <div className={`h-9 w-9 rounded-full ${initialsColor(idx)} flex items-center justify-center text-white font-bold text-xs shrink-0`}>
                {getInitials(u.name)}
              </div>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <p className="font-semibold text-sm text-foreground truncate">{u.name}</p>
                <Badge variant="secondary" className="text-[10px] px-2 py-0.5 shrink-0">
                  {u.is_training ? 'VIRTUAL' : 'REAL'}
                </Badge>
              </div>
              <Badge className={`text-[10px] px-2 py-0.5 shrink-0 ${membershipColor(u.membership)}`}>
                {MEMBERSHIP_LABELS[u.membership].toUpperCase()}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* View User Detail Dialog */}
      <Dialog open={!!selectedUser && !editUser} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>User Details</DialogTitle>
            <DialogDescription>Viewing profile for {selectedUser?.name}</DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 rounded-full bg-primary flex items-center justify-center text-white font-bold text-lg">
                  {getInitials(selectedUser.name)}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-lg">{selectedUser.name}</p>
                    <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                      {selectedUser.is_training ? 'Virtual/Training' : 'Real Account'}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{selectedUser.phone || 'No phone'}</p>
                </div>
              </div>

              {selectedUser.location && (
                <div className="flex items-center gap-2 text-sm rounded-lg bg-primary/5 p-3 border border-primary/10">
                  <MapPin className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Current Location</p>
                    <p className="font-medium text-foreground">{selectedUser.location}</p>
                  </div>
                </div>
              )}

              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" /> Email</p>
                  <p className="font-medium">{selectedUser.email || 'Not set'}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium">{selectedUser.phone || '—'}</p></div>
                  <div><p className="text-xs text-muted-foreground">Invitation Code</p><p className="font-mono font-medium">{selectedUser.invitation_code}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Membership Level</p><Badge className={`text-xs mt-1 ${membershipColor(selectedUser.membership)}`}>{MEMBERSHIP_LABELS[selectedUser.membership].toUpperCase()}</Badge></div>
                  <div><p className="text-xs text-muted-foreground">Account Type</p><p className="font-medium">{selectedUser.is_training ? 'Virtual / Training' : 'Real'}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Wallet Balance</p><p className="font-bold text-foreground">${selectedUser.balance.toFixed(2)}</p></div>
                  <div><p className="text-xs text-muted-foreground">On Hold Balance</p><p className="font-bold text-foreground">${selectedUser.on_hold_balance.toFixed(2)}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Today's Earnings</p><p className="font-bold text-foreground">${(todayEarnings[selectedUser.user_id] ?? 0).toFixed(2)}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Status</p>
                    {selectedUser.status === 'active'
                      ? <Badge variant="secondary" className="text-xs mt-1">Active</Badge>
                      : <Badge className="text-xs mt-1 bg-destructive/20 text-destructive border-destructive/30">Suspended</Badge>
                    }
                  </div>
                  <div><p className="text-xs text-muted-foreground">Negative State</p><p className="font-medium">{selectedUser.negative_cleared ? 'Cleared' : 'Active / None'}</p></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-muted-foreground">Joined</p><p className="font-medium">{new Date(selectedUser.joined_at).toLocaleDateString()}</p></div>
                  <div><p className="text-xs text-muted-foreground">Referred By</p><p className="font-medium">{selectedUser.referred_by ? (referrerNames[selectedUser.referred_by] || selectedUser.referred_by) : '—'}</p></div>
                </div>
                {selectedPairAccount && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs text-muted-foreground">Invitation-linked accounts</p>
                      {selectedUser.referred_by && <span className="text-xs font-mono text-muted-foreground">Code used: {selectedUser.referred_by}</span>}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[selectedUser, selectedPairAccount]
                        .sort((a, b) => Number(a.is_training) - Number(b.is_training))
                        .map((account) => (
                          <div key={account.user_id} className="rounded-xl border bg-muted/30 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium text-sm truncate">{account.name}</p>
                              <Badge variant="secondary" className="text-[10px] px-2 py-0.5 shrink-0">
                                {account.is_training ? 'VIRTUAL' : 'REAL'}
                              </Badge>
                            </div>
                            <div className="space-y-1 text-xs text-muted-foreground">
                              <p className="truncate">@{account.username}</p>
                              <p>Balance: ${account.balance.toFixed(2)}</p>
                              <p>Level: {MEMBERSHIP_LABELS[account.membership]}</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Key className="h-3 w-3" /> Transaction Password</p>
                  <p className="font-mono font-bold">{selectedUser.transaction_password}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 flex-wrap">
                <Button size="sm" variant="outline" className="text-xs" onClick={() => openEditDialog(selectedUser)}>
                  <Pencil className="h-3 w-3 mr-1" /> Edit
                </Button>
                <Button size="sm" variant="outline" className="text-xs" onClick={() => {
                  setFundsUser(selectedUser);
                  setSelectedUser(null);
                  setFundsMode('add');
                  setFundsAmount('');
                }}>
                  <DollarSign className="h-3 w-3 mr-1" /> Funds
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs text-emerald-600 border-emerald-500/30 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                  onClick={async () => {
                    await startImpersonation(selectedUser.user_id);
                    setSelectedUser(null);
                    navigate('/dashboard');
                  }}
                >
                  <LogIn className="h-3 w-3 mr-1" /> View as User
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={`text-xs ${selectedUser.status === 'active' ? 'text-destructive border-destructive/30 hover:bg-destructive/10' : 'text-green-600 border-green-500/30 hover:bg-green-500/10'}`}
                  onClick={() => handleSuspendToggle(selectedUser.user_id)}
                >
                  {selectedUser.status === 'active' ? <><Ban className="h-3 w-3 mr-1" /> Suspend</> : <><ShieldCheck className="h-3 w-3 mr-1" /> Unsuspend</>}
                </Button>
                <Button size="sm" variant="outline" className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => handleDeleteUser(selectedUser.user_id)}>
                  <Trash2 className="h-3 w-3 mr-1" /> Delete
                </Button>
                <Button size="sm" variant="outline" className="text-xs text-primary border-primary/30 hover:bg-primary/10" onClick={() => { setUpgradeUser(selectedUser); setUpgradeLevel(selectedUser.membership === 'diamond' ? 'diamond' : (['normal','silver','gold','platinum','diamond'] as MembershipLevel[])[(['normal','silver','gold','platinum','diamond'] as MembershipLevel[]).indexOf(selectedUser.membership) + 1]); }}>
                  <ArrowUpCircle className="h-3 w-3 mr-1" /> Upgrade
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!pairSelection} onOpenChange={() => setPairSelection(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Open linked account</DialogTitle>
            <DialogDescription>
              Choose which invitation-linked account you want to open.
              {pairSelection?.invitationCode ? ` Code used: ${pairSelection.invitationCode}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {pairSelection?.users
              .slice()
              .sort((a, b) => Number(a.is_training) - Number(b.is_training))
              .map((account) => (
                <div key={account.user_id} className="space-y-1">
                <Button
                  variant="outline"
                  className="h-auto w-full justify-start px-4 py-3"
                  onClick={() => {
                    setSelectedUser(account);
                    setPairSelection(null);
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-3 text-left">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold truncate">{account.name}</span>
                        <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                          {account.is_training ? 'VIRTUAL' : 'REAL'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">@{account.username}</p>
                    </div>
                    <Badge className={`text-[10px] px-2 py-0.5 shrink-0 ${membershipColor(account.membership)}`}>
                      {MEMBERSHIP_LABELS[account.membership].toUpperCase()}
                    </Badge>
                  </div>
                </Button>
                <div className="flex justify-end -mt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 gap-1"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await startImpersonation(account.user_id);
                      setPairSelection(null);
                      navigate('/dashboard');
                    }}
                  >
                    <LogIn className="h-3.5 w-3.5" /> View as User
                  </Button>
                </div>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={!!editUser} onOpenChange={() => setEditUser(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>Editing {editUser?.name}'s account details</DialogDescription>
          </DialogHeader>
          {editUser && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Full Name</Label>
                <Input id="edit-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-username">Username</Label>
                <Input id="edit-username" value={editForm.username} onChange={e => setEditForm(f => ({ ...f, username: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input id="edit-email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone Number</Label>
                <Input id="edit-phone" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-password">New Password <span className="text-xs text-muted-foreground">(leave blank to keep current)</span></Label>
                <div className="relative">
                  <Input id="edit-password" type={showPassword ? 'text' : 'password'} value={editForm.password} onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))} placeholder="Enter new password" className="pr-10" />
                  <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-txpass">Transaction Password</Label>
                <div className="relative">
                  <Input id="edit-txpass" type={showTxPassword ? 'text' : 'password'} value={editForm.transactionPassword} onChange={e => setEditForm(f => ({ ...f, transactionPassword: e.target.value }))} className="pr-10" />
                  <button type="button" onClick={() => setShowTxPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showTxPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-credit">Credit Score</Label>
                <Input id="edit-credit" type="number" min="0" max="100" value={editForm.creditScore} onChange={e => setEditForm(f => ({ ...f, creditScore: e.target.value }))} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button size="sm" onClick={handleEditSubmit}>
              <Save className="h-3 w-3 mr-1" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Funds Dialog */}
      <Dialog open={!!fundsUser} onOpenChange={() => setFundsUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Manage Funds</DialogTitle>
            <DialogDescription>{activeFundsUser?.name} — Balance: ${activeFundsUser?.balance.toFixed(2)} · On Hold: ${activeFundsUser?.on_hold_balance.toFixed(2)} · Today: ${(activeFundsUser ? todayEarnings[activeFundsUser.user_id] ?? 0 : 0).toFixed(2)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <Button variant={fundsMode === 'add' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('add')} className="text-xs">
                <Plus className="h-3 w-3 mr-1" /> Add Funds
              </Button>
              <Button variant={fundsMode === 'deduct' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('deduct')}
                className={`text-xs ${fundsMode === 'deduct' ? 'bg-destructive hover:bg-destructive/90' : ''}`}>
                <Minus className="h-3 w-3 mr-1" /> Deduct Funds
              </Button>
              <Button variant={fundsMode === 'clear_onhold' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('clear_onhold')}
                className={`text-xs ${fundsMode === 'clear_onhold' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}`}>
                <ArrowUpCircle className="h-3 w-3 mr-1" /> Return Balance
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant={fundsMode === 'add_today' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('add_today')}
                className={`text-xs ${fundsMode === 'add_today' ? 'bg-accent hover:bg-accent/90 text-accent-foreground' : ''}`}>
                <Plus className="h-3 w-3 mr-1" /> Add Today's Earnings
              </Button>
              <Button variant={fundsMode === 'deduct_today' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('deduct_today')}
                className={`text-xs ${fundsMode === 'deduct_today' ? 'bg-destructive hover:bg-destructive/90' : ''}`}>
                <Minus className="h-3 w-3 mr-1" /> Deduct Today's Earnings
              </Button>
              <Button variant={fundsMode === 'add_onhold' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('add_onhold')}
                className={`text-xs ${fundsMode === 'add_onhold' ? 'bg-primary hover:bg-primary/90' : ''}`}>
                <Plus className="h-3 w-3 mr-1" /> Add On-Hold
              </Button>
              <Button variant={fundsMode === 'deduct_onhold' ? 'default' : 'outline'} size="sm" onClick={() => setFundsMode('deduct_onhold')}
                className={`text-xs ${fundsMode === 'deduct_onhold' ? 'bg-destructive hover:bg-destructive/90' : ''}`}>
                <Minus className="h-3 w-3 mr-1" /> Deduct On-Hold
              </Button>
            </div>
            {fundsMode !== 'clear_onhold' && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Amount ($)</label>
                <Input type="number" placeholder="0.00" min="0" step="0.01" value={fundsAmount} onChange={e => setFundsAmount(e.target.value)} />
              </div>
            )}
            {fundsMode === 'clear_onhold' && (
              <p className="text-xs text-muted-foreground">This will add the on-hold balance of <strong>${activeFundsUser?.on_hold_balance.toFixed(2)}</strong> back to the user's main balance, auto-submit any pending product, and allow them to continue submitting tasks.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setFundsUser(null)}>Cancel</Button>
            <Button size="sm" onClick={handleFundsSubmit}
              className={(fundsMode === 'deduct' || fundsMode === 'deduct_today' || fundsMode === 'deduct_onhold') ? 'bg-destructive hover:bg-destructive/90' : fundsMode === 'clear_onhold' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}>
              {fundsMode === 'add' && `Add $${fundsAmount || '0.00'}`}
              {fundsMode === 'deduct' && `Deduct $${fundsAmount || '0.00'}`}
              {fundsMode === 'clear_onhold' && 'Return Balance'}
              {fundsMode === 'add_today' && `Add $${fundsAmount || '0.00'} to Today`}
              {fundsMode === 'deduct_today' && `Deduct $${fundsAmount || '0.00'} from Today`}
              {fundsMode === 'add_onhold' && `Add $${fundsAmount || '0.00'} to On-Hold`}
              {fundsMode === 'deduct_onhold' && `Deduct $${fundsAmount || '0.00'} from On-Hold`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upgrade Membership Dialog */}
      <Dialog open={!!upgradeUser} onOpenChange={() => setUpgradeUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Upgrade Membership</DialogTitle>
            <DialogDescription>
              {upgradeUser?.name} — Current: <Badge className={`text-[10px] px-2 py-0.5 ${membershipColor((upgradeUser?.membership || 'normal') as MembershipLevel)}`}>{MEMBERSHIP_LABELS[(upgradeUser?.membership || 'normal') as MembershipLevel]}</Badge>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>New Membership Level</Label>
              <Select value={upgradeLevel} onValueChange={(v) => setUpgradeLevel(v as MembershipLevel)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['normal', 'silver', 'gold', 'platinum', 'diamond'] as MembershipLevel[]).map(level => (
                    <SelectItem key={level} value={level} disabled={level === upgradeUser?.membership}>
                      {MEMBERSHIP_LABELS[level]} {level === upgradeUser?.membership ? '(current)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setUpgradeUser(null)}>Cancel</Button>
            <Button size="sm" onClick={handleUpgradeSubmit} disabled={upgradeLevel === upgradeUser?.membership}>
              <ArrowUpCircle className="h-3 w-3 mr-1" /> Upgrade
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
