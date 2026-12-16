import { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck, Lock, Pencil, Save, Mail, User, Hash, Copy, MapPin, Phone, UserPlus, UserMinus, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { getSuperAdmin, SUPER_ADMIN_LOGIN_EMAIL } from '@/lib/userStore';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllProfiles, type ProfileData } from '@/lib/profileStore';

export default function ManageAdmins() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const [admin, setAdmin] = useState(getSuperAdmin);
  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [adminProfiles, setAdminProfiles] = useState<ProfileData[]>([]);
  const [allUsers, setAllUsers] = useState<ProfileData[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', username: '', email: '', password: '' });
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteSearch, setPromoteSearch] = useState('');

  const loadData = async () => {
    const profiles = await fetchAllProfiles();
    // Find super admin cloud profile
    const saProfile = profiles.find(p => p.email.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase());
    if (saProfile) setCloudProfile(saProfile);
    // Find all admin profiles (excluding super admin email)
    const admins = profiles.filter(p =>
      (p.role === 'admin' || p.role === 'super_admin')
      && p.email.toLowerCase() !== SUPER_ADMIN_LOGIN_EMAIL.toLowerCase()
    );
    setAdminProfiles(admins);
    // All regular users (not admin, not super admin)
    const regularUsers = profiles.filter(p =>
      p.role !== 'admin'
      && p.role !== 'super_admin'
      && p.email.toLowerCase() !== SUPER_ADMIN_LOGIN_EMAIL.toLowerCase()
    );
    setAllUsers(regularUsers);
  };

  useEffect(() => {
    loadData();
    const channel = supabase
      .channel('manage-admins-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadData();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const displayName = cloudProfile?.name || admin.name;
  const displayUsername = cloudProfile?.username || admin.username;
  const displayEmail = cloudProfile?.email || admin.email;
  const displayInvitationCode = cloudProfile?.invitation_code || admin.invitationCode;
  const displayLocation = cloudProfile?.location || '';
  const displayPhone = cloudProfile?.phone || '';
  const displayMembership = cloudProfile?.membership || admin.membership;
  const displayJoinedAt = cloudProfile?.joined_at ? new Date(cloudProfile.joined_at).toLocaleDateString() : admin.joinedAt;
  const displayBalance = cloudProfile?.balance ?? 0;

  const openEdit = () => {
    setEditForm({ name: displayName, username: displayUsername, email: displayEmail, password: '' });
    setEditOpen(true);
  };

  const handleSave = async () => {
    if (!editForm.name.trim() || !editForm.username.trim() || !editForm.email.trim()) {
      toast.error('Name, username and email are required');
      return;
    }

    const changes: string[] = [];
    if (editForm.name !== displayName) changes.push('Name');
    if (editForm.username !== displayUsername) changes.push('Username');
    if (editForm.email !== displayEmail) changes.push('Email');
    if (editForm.password) changes.push('Password');

    if (changes.length === 0) {
      toast.info('No changes made');
      setEditOpen(false);
      return;
    }

    if (cloudProfile) {
      const { data, error } = await supabase.functions.invoke('admin-update-profile', {
        body: {
          userId: cloudProfile.user_id,
          updates: {
          name: editForm.name.trim(),
          username: editForm.username.trim(),
          email: editForm.email.trim(),
          },
          newPassword: editForm.password || undefined,
        },
      });

      if (error || data?.success === false) {
        toast.error(data?.error || error?.message || 'Failed to update Super Admin');
        return;
      }
    }

    if (user?.id === admin.id || user?.email?.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL.toLowerCase()) {
      updateUser({ name: editForm.name.trim(), username: editForm.username.trim(), email: editForm.email.trim() });
    }

    setAdmin(prev => ({
      ...prev,
      name: editForm.name.trim(),
      username: editForm.username.trim(),
      email: editForm.email.trim(),
    }));
    await loadData();
    toast.success(`Super Admin updated: ${changes.join(', ')}`, { duration: 5000 });
    setEditOpen(false);
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const updateAdminRole = async (profile: ProfileData, role: 'admin' | 'user') => {
    const { data, error } = await supabase.functions.invoke('admin-update-profile', {
      body: { userId: profile.user_id, updates: { role } },
    });

    if (error || data?.success === false) {
      toast.error(data?.error || error?.message || 'Failed to update admin role');
      return false;
    }

    toast.success(role === 'admin' ? `${profile.name} promoted to Admin` : `${profile.name} demoted to User`);
    await loadData();
    return true;
  };

  const handlePromoteUser = async (profile: ProfileData) => {
    if (!(await updateAdminRole(profile, 'admin'))) return;
    setPromoteOpen(false);
    setPromoteSearch('');
  };

  const handleDemoteAdmin = async (profile: ProfileData) => {
    await updateAdminRole(profile, 'user');
  };

  const filteredPromoteUsers = allUsers.filter(u =>
    u.name.toLowerCase().includes(promoteSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(promoteSearch.toLowerCase()) ||
    u.username.toLowerCase().includes(promoteSearch.toLowerCase())
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Manage Admins</h1>
      </div>
      <p className="text-sm text-muted-foreground">Manage admin accounts and credentials. All admins share the same capabilities.</p>

      {/* Super Admin Card */}
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="bg-primary/5 px-5 py-3 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge className="text-xs bg-primary/10 text-primary px-2 py-1 flex items-center gap-1"><Crown className="h-3 w-3" /> Super Admin</Badge>
            <Lock className="h-3.5 w-3.5 text-muted-foreground" />
            <Badge variant="outline" className="text-xs uppercase">{displayMembership}</Badge>
          </div>
          <Button size="sm" variant="outline" className="text-xs gap-1" onClick={openEdit}>
            <Pencil className="h-3 w-3" /> Edit
          </Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg shrink-0">
              {displayName.split(' ').map(n => n[0]).join('').slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-lg text-foreground">{displayName}</p>
              <p className="text-sm text-muted-foreground">Super Administrator — Cannot be deleted</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><User className="h-3 w-3" /> Username</p>
              <div className="flex items-center gap-2">
                <p className="font-medium text-sm text-foreground">{displayUsername}</p>
                <button onClick={() => handleCopy(displayUsername, 'Username')} className="text-muted-foreground hover:text-foreground"><Copy className="h-3 w-3" /></button>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" /> Email</p>
              <div className="flex items-center gap-2">
                <p className="font-medium text-sm text-foreground">{displayEmail}</p>
                <button onClick={() => handleCopy(displayEmail, 'Email')} className="text-muted-foreground hover:text-foreground"><Copy className="h-3 w-3" /></button>
              </div>
            </div>
            {displayPhone && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" /> Phone</p>
                <p className="font-medium text-sm text-foreground">{displayPhone}</p>
              </div>
            )}
            {displayLocation && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="h-3 w-3" /> Location</p>
                <p className="font-medium text-sm text-foreground">{displayLocation}</p>
              </div>
            )}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><Hash className="h-3 w-3" /> Invitation Code</p>
              <div className="flex items-center gap-2">
                <p className="font-mono font-medium text-sm text-foreground">{displayInvitationCode}</p>
                <button onClick={() => handleCopy(displayInvitationCode, 'Invitation Code')} className="text-muted-foreground hover:text-foreground"><Copy className="h-3 w-3" /></button>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Member Since</p>
              <p className="font-medium text-sm text-foreground">{displayJoinedAt}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Balance</p>
              <p className="font-medium text-sm text-foreground">${displayBalance.toFixed(2)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Other Admin Cards */}
      {adminProfiles.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold">Admins</h2>
          {adminProfiles.map(ap => (
            <div key={ap.user_id} className="rounded-xl border bg-card shadow-sm overflow-hidden">
              <div className="bg-primary/5 px-5 py-3 border-b flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge className="text-xs bg-primary/10 text-primary px-2 py-1">Admin</Badge>
                  <Badge variant="outline" className="text-xs capitalize">{ap.status}</Badge>
                  <Badge variant="outline" className="text-xs uppercase">{ap.membership}</Badge>
                </div>
                <Button size="sm" variant="destructive" className="text-xs gap-1" onClick={() => handleDemoteAdmin(ap)}>
                  <UserMinus className="h-3 w-3" /> Demote
                </Button>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-full bg-primary/80 flex items-center justify-center text-primary-foreground font-bold text-base shrink-0">
                    {ap.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{ap.name}</p>
                    <p className="text-sm text-muted-foreground">{ap.email}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div><span className="text-muted-foreground">Username:</span> <span className="font-medium">{ap.username}</span></div>
                  <div><span className="text-muted-foreground">Code:</span> <span className="font-mono font-medium">{ap.invitation_code}</span></div>
                  {ap.location && <div><span className="text-muted-foreground">Location:</span> <span className="font-medium">{ap.location}</span></div>}
                  <div><span className="text-muted-foreground">Balance:</span> <span className="font-medium">${ap.balance.toFixed(2)}</span></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Button className="gap-2" onClick={() => { setPromoteOpen(true); setPromoteSearch(''); }}>
        <UserPlus className="h-4 w-4" /> Promote User to Admin
      </Button>

      {/* Edit Super Admin Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Super Admin</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sa-name">Full Name</Label>
              <Input id="sa-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sa-username">Username</Label>
              <Input id="sa-username" value={editForm.username} onChange={e => setEditForm(f => ({ ...f, username: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sa-email">Email</Label>
              <Input id="sa-email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sa-password">New Password <span className="text-xs text-muted-foreground">(leave blank to keep current)</span></Label>
              <Input id="sa-password" type="password" value={editForm.password} onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))} placeholder="Enter new password" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave}><Save className="h-3 w-3 mr-1" /> Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Promote User Dialog */}
      <Dialog open={promoteOpen} onOpenChange={setPromoteOpen}>
        <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Promote User to Admin</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Search users..."
            value={promoteSearch}
            onChange={e => setPromoteSearch(e.target.value)}
          />
          <div className="flex-1 overflow-auto space-y-2 max-h-[50vh]">
            {filteredPromoteUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No users found</p>
            ) : (
              filteredPromoteUsers.map(u => (
                <div key={u.user_id} className="flex items-center justify-between p-3 rounded-lg border bg-card">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1 text-xs shrink-0" onClick={() => handlePromoteUser(u)}>
                    <ShieldCheck className="h-3 w-3" /> Promote
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
