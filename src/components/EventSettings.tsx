import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Trash2, Plus, Users, Search, Loader2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, saveCheckInConfig, getSpinConfig, saveSpinConfig, getMagicBoxConfig, saveMagicBoxConfig,
  DEFAULT_CHECKIN, DEFAULT_SPIN, DEFAULT_MAGIC_BOX,
  type CheckInConfig, type SpinConfig, type MagicBoxConfig, type SpinSegment, type MagicBoxTier
} from '@/lib/eventSettingsStore';

interface UserProfile {
  user_id: string;
  name: string;
  username: string;
  membership: string;
}

interface AssignedUser {
  user_id: string;
  name?: string;
  username?: string;
}

export default function EventSettings() {
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [magicBox, setMagicBox] = useState<MagicBoxConfig | null>(null);
  const [loading, setLoading] = useState(true);

  // Assigned users per event type
  const [checkinAssigned, setCheckinAssigned] = useState<AssignedUser[]>([]);
  const [spinAssigned, setSpinAssigned] = useState<AssignedUser[]>([]);
  const [magicBoxAssigned, setMagicBoxAssigned] = useState<AssignedUser[]>([]);

  // User assignment dialog
  const [assignDialog, setAssignDialog] = useState<{ open: boolean; eventType: string }>({ open: false, eventType: '' });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  // Spin assignment options (only used when eventType === 'spin')
  const [spinOutcome, setSpinOutcome] = useState<'win' | 'lose'>('win');
  const [spinCount, setSpinCount] = useState<number>(1);
  // Event position — which product number triggers the popup during task submission
  const [eventPosition, setEventPosition] = useState<number>(1);

  const loadAssignedUsers = async () => {
    const { data: assignments, error: aErr } = await supabase.from('event_assignments').select('user_id, event_type');
    const { data: profiles, error: pErr } = await supabase.from('profiles').select('user_id, name, username');

    if (aErr) console.error('Error loading assignments:', aErr);
    if (pErr) console.error('Error loading profiles:', pErr);

    const profileMap = new Map((profiles || []).map(p => [String(p.user_id), p]));

    const buildList = (eventType: string): AssignedUser[] =>
      (assignments || [])
        .filter((a: any) => a.event_type === eventType)
        .map((a: any) => {
          const p = profileMap.get(String(a.user_id));
          return { user_id: a.user_id, name: p?.name, username: p?.username };
        });

    setCheckinAssigned(buildList('checkin'));
    setSpinAssigned(buildList('spin'));
    setMagicBoxAssigned(buildList('magic_box'));
  };

  useEffect(() => {
    Promise.all([getCheckInConfig(), getSpinConfig(), getMagicBoxConfig()]).then(([c, s, m]) => {
      setCheckin(c);
      setSpin(s);
      setMagicBox(m);
    }).catch((error) => {
      console.error('Failed to load event settings:', error);
      setCheckin(DEFAULT_CHECKIN);
      setSpin(DEFAULT_SPIN);
      setMagicBox(DEFAULT_MAGIC_BOX);
      toast.error('Could not load event settings');
    }).finally(() => setLoading(false));
    loadAssignedUsers();
  }, []);

  const openAssignDialog = async (eventType: string) => {
    setAssignDialog({ open: true, eventType });
    setUserSearch('');
    setLoadingUsers(true);

    const [usersRes, assignRes] = await Promise.all([
      supabase.from('profiles').select('user_id, name, username, membership').eq('role', 'user').order('name'),
      supabase.from('event_assignments').select('user_id').eq('event_type', eventType),
    ]);

    setUsers((usersRes.data as UserProfile[]) || []);
    setAssignedUserIds((assignRes.data || []).map((a: any) => a.user_id));
    setLoadingUsers(false);
  };

  const toggleUser = (userId: string) => {
    setAssignedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const selectAll = () => {
    const filtered = filteredUsers();
    const allIds = filtered.map(u => u.user_id);
    const allSelected = allIds.every(id => assignedUserIds.includes(id));
    if (allSelected) {
      setAssignedUserIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setAssignedUserIds(prev => [...new Set([...prev, ...allIds])]);
    }
  };

  const filteredUsers = () => {
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(u => u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q));
  };

  const saveAssignments = async () => {
    setSaving(true);
    const eventType = assignDialog.eventType;

    const { error: delErr } = await supabase.from('event_assignments').delete().eq('event_type', eventType);
    if (delErr) console.error('Error deleting assignments:', delErr);

    // Also clear prior spin claims so the spin counter resets for re-assigned users
    if (eventType === 'spin' && assignedUserIds.length > 0) {
      await supabase.from('event_claims').delete().in('user_id', assignedUserIds).eq('event_type', 'spin');
    }

    if (assignedUserIds.length > 0) {
      const rows = assignedUserIds.map(uid => {
        const base: any = { user_id: uid, event_type: eventType };
        base.event_position = Math.max(1, eventPosition);
        if (eventType === 'spin') {
          base.spin_outcome = spinOutcome;
          base.spin_count = Math.max(1, spinCount);
        }
        return base;
      });
      const { error: insErr } = await supabase.from('event_assignments').insert(rows);
      if (insErr) {
        console.error('Error inserting assignments:', insErr);
        toast.error('Failed to save assignments');
        setSaving(false);
        return;
      }
    }

    toast.success(`Event assigned to ${assignedUserIds.length} user(s)`);
    setSaving(false);
    setAssignDialog({ open: false, eventType: '' });
    await loadAssignedUsers();
  };

  const removeUserFromEvent = async (userId: string, eventType: string) => {
    await supabase.from('event_assignments').delete().eq('user_id', userId).eq('event_type', eventType);
    toast.success('User removed from event');
    await loadAssignedUsers();
  };

  const clearAllFromEvent = async (eventType: string) => {
    await supabase.from('event_assignments').delete().eq('event_type', eventType);
    toast.success('All users removed from event');
    await loadAssignedUsers();
  };

  if (loading || !checkin || !spin || !magicBox) return <p className="text-sm text-muted-foreground">Loading...</p>;

  const saveCheckin = async (updated: CheckInConfig) => {
    try {
      await saveCheckInConfig(updated);
      setCheckin(updated);
      toast.success('Check-in settings saved');
    } catch (error) {
      console.error('Failed to save check-in settings:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save check-in settings');
    }
  };

  const saveSpin = async (updated: SpinConfig) => {
    try {
      await saveSpinConfig(updated);
      setSpin(updated);
      toast.success('Spin settings saved');
    } catch (error) {
      console.error('Failed to save spin settings:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save spin settings');
    }
  };

  const addSegment = () => {
    const seg: SpinSegment = { label: '$1', amount: 1, color: '#3b82f6' };
    saveSpin({ ...spin, segments: [...spin.segments, seg] });
  };

  const removeSegment = (i: number) => {
    saveSpin({ ...spin, segments: spin.segments.filter((_, idx) => idx !== i) });
  };

  const updateSegment = (i: number, field: keyof SpinSegment, value: string | number) => {
    const segs = [...spin.segments];
    segs[i] = { ...segs[i], [field]: value };
    saveSpin({ ...spin, segments: segs });
  };

  const saveMBox = async (updated: MagicBoxConfig) => {
    try {
      await saveMagicBoxConfig(updated);
      setMagicBox(updated);
      toast.success('Magic Box settings saved');
    } catch (error) {
      console.error('Failed to save Magic Box settings:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save Magic Box settings');
    }
  };

  const addTier = () => {
    const tier: MagicBoxTier = { name: 'New Tier', amount: 1, color: '#3b82f6', icon: '🎁' };
    saveMBox({ ...magicBox, tiers: [...magicBox.tiers, tier] });
  };

  const removeTier = (i: number) => {
    saveMBox({ ...magicBox, tiers: magicBox.tiers.filter((_, idx) => idx !== i) });
  };

  const updateTier = (i: number, field: keyof MagicBoxTier, value: string | number) => {
    const tiers = [...magicBox.tiers];
    tiers[i] = { ...tiers[i], [field]: value };
    saveMBox({ ...magicBox, tiers });
  };

  const filtered = filteredUsers();

  const AssignedUsersList = ({ assigned, eventType }: { assigned: AssignedUser[]; eventType: string }) => {
    if (assigned.length === 0) return <p className="text-[10px] text-muted-foreground italic pl-1">No users assigned</p>;
    return (
      <div className="space-y-1 mt-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-medium text-muted-foreground">{assigned.length} user(s) assigned</p>
          <button
            onClick={() => clearAllFromEvent(eventType)}
            className="text-[10px] text-destructive hover:underline"
          >
            Remove All
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {assigned.map(u => (
            <span
              key={u.user_id}
              className="inline-flex items-center gap-1 bg-muted/60 rounded-full px-2 py-0.5 text-[10px]"
            >
              {u.name || u.username || u.user_id.slice(0, 8)}
              <button
                onClick={() => removeUserFromEvent(u.user_id, eventType)}
                className="hover:text-destructive transition-colors"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Check-in */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm">✅ Check-in Bonus</h4>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openAssignDialog('checkin')}>
              <Users className="h-3 w-3" /> Assign
            </Button>
            <Switch checked={checkin.enabled} onCheckedChange={v => saveCheckin({ ...checkin, enabled: v })} />
          </div>
        </div>
        {checkin.enabled && (
          <div className="space-y-2 pl-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Interval (hours)</Label>
                <Input type="number" min={1} value={checkin.intervalHours} onChange={e => saveCheckin({ ...checkin, intervalHours: parseInt(e.target.value) || 24 })} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-xs">Reward ($)</Label>
                <Input type="number" min={0} step={0.01} value={checkin.reward} onChange={e => saveCheckin({ ...checkin, reward: parseFloat(e.target.value) || 0 })} className="h-8 text-xs" />
              </div>
            </div>
          </div>
        )}
        <AssignedUsersList assigned={checkinAssigned} eventType="checkin" />
      </div>

      <Separator />

      {/* Spin Wheel */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm">🎰 Spin & Win</h4>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openAssignDialog('spin')}>
              <Users className="h-3 w-3" /> Assign
            </Button>
            <Switch checked={spin.enabled} onCheckedChange={v => saveSpin({ ...spin, enabled: v })} />
          </div>
        </div>
        {spin.enabled && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Configure wheel segments (set amount to 0 for "Lose")</p>
            {spin.segments.map((seg, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="color" value={seg.color} onChange={e => updateSegment(i, 'color', e.target.value)} className="h-7 w-7 rounded cursor-pointer border-0" />
                <Input value={seg.label} onChange={e => updateSegment(i, 'label', e.target.value)} placeholder="Label" className="h-7 text-xs flex-1" />
                <Input type="number" min={0} step={0.01} value={seg.amount} onChange={e => updateSegment(i, 'amount', parseFloat(e.target.value) || 0)} placeholder="$" className="h-7 text-xs w-20" />
                <button onClick={() => removeSegment(i)} className="text-destructive hover:bg-destructive/10 rounded p-1"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addSegment} className="w-full text-xs">
              <Plus className="h-3 w-3 mr-1" /> Add Segment
            </Button>
          </div>
        )}
        <AssignedUsersList assigned={spinAssigned} eventType="spin" />
      </div>

      <Separator />

      {/* Magic Box */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm">🎁 Magic Box</h4>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => openAssignDialog('magic_box')}>
              <Users className="h-3 w-3" /> Assign
            </Button>
            <Switch checked={magicBox.enabled} onCheckedChange={v => saveMBox({ ...magicBox, enabled: v })} />
          </div>
        </div>
        {magicBox.enabled && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Configure mystery box tiers</p>
            {magicBox.tiers.map((tier, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input value={tier.icon} onChange={e => updateTier(i, 'icon', e.target.value)} className="h-7 text-xs w-12 text-center" />
                <Input value={tier.name} onChange={e => updateTier(i, 'name', e.target.value)} placeholder="Name" className="h-7 text-xs flex-1" />
                <Input type="number" min={0} step={0.01} value={tier.amount} onChange={e => updateTier(i, 'amount', parseFloat(e.target.value) || 0)} placeholder="$" className="h-7 text-xs w-20" />
                <button onClick={() => removeTier(i)} className="text-destructive hover:bg-destructive/10 rounded p-1"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addTier} className="w-full text-xs">
              <Plus className="h-3 w-3 mr-1" /> Add Tier
            </Button>
          </div>
        )}
        <AssignedUsersList assigned={magicBoxAssigned} eventType="magic_box" />
      </div>

      {/* User Assignment Dialog */}
      <Dialog open={assignDialog.open} onOpenChange={v => setAssignDialog({ ...assignDialog, open: v })}>
        <DialogContent className="max-w-[380px] rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-sm">
              Assign {assignDialog.eventType === 'checkin' ? 'Check-in' : assignDialog.eventType === 'spin' ? 'Spin & Win' : 'Magic Box'} to Users
            </DialogTitle>
          </DialogHeader>

          {loadingUsers ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search users..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="h-8 text-xs pl-8"
                />
              </div>

              <div className="flex items-center justify-between px-1">
                <button onClick={selectAll} className="text-xs text-primary hover:underline">
                  {filtered.every(u => assignedUserIds.includes(u.user_id)) ? 'Deselect All' : 'Select All'}
                </button>
                <span className="text-xs text-muted-foreground">{assignedUserIds.length} selected</span>
              </div>

              <div className="rounded-lg border bg-primary/5 p-2.5 space-y-1.5">
                <Label className="text-[11px] font-semibold">Trigger at product position</Label>
                <p className="text-[10px] text-muted-foreground leading-tight">
                  The reward popup will appear when the user reaches this product number during task submission. They must claim it before they can submit that product.
                </p>
                <Input
                  type="number"
                  min={1}
                  value={eventPosition}
                  onChange={e => setEventPosition(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8 text-xs w-24"
                  placeholder="e.g. 5"
                />
              </div>

              {assignDialog.eventType === 'spin' && (
                <div className="rounded-lg border bg-muted/30 p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold">Spin Outcome (applies to selected users)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSpinOutcome('win')}
                      className={`text-xs h-8 rounded-md border-2 font-bold transition ${spinOutcome === 'win' ? 'border-green-500 bg-green-500/10 text-green-600' : 'border-muted bg-background text-muted-foreground'}`}
                    >
                      ✓ Win
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpinOutcome('lose')}
                      className={`text-xs h-8 rounded-md border-2 font-bold transition ${spinOutcome === 'lose' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-muted bg-background text-muted-foreground'}`}
                    >
                      ✗ Lose
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-[11px] flex-1">Number of spins</Label>
                    <Input
                      type="number"
                      min={1}
                      value={spinCount}
                      onChange={e => setSpinCount(Math.max(1, parseInt(e.target.value) || 1))}
                      className="h-7 text-xs w-20"
                    />
                  </div>
                </div>
              )}

              <ScrollArea className="h-[250px] border rounded-lg">
                <div className="p-2 space-y-1">
                  {filtered.map(user => (
                    <label
                      key={user.user_id}
                      className="flex items-center gap-2.5 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                    >
                      <Checkbox
                        checked={assignedUserIds.includes(user.user_id)}
                        onCheckedChange={() => toggleUser(user.user_id)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{user.name}</p>
                        <p className="text-[10px] text-muted-foreground">@{user.username} · {user.membership}</p>
                      </div>
                    </label>
                  ))}
                  {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No users found</p>}
                </div>
              </ScrollArea>

              <Button onClick={saveAssignments} disabled={saving} className="w-full text-xs">
                {saving ? <><Loader2 className="h-3 w-3 animate-spin mr-1" /> Saving...</> : `Confirm Assignment (${assignedUserIds.length})`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
