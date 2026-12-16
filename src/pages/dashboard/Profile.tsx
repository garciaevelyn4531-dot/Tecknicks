import { useState, useRef, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { fetchProfile, updateProfile, type ProfileData } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { getTodaySubmissions } from '@/lib/submissionStore';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MEMBERSHIP_LABELS } from '@/types/membership';
import { getSuperAdmin, getDemoCredentials, setDemoCredentials } from '@/lib/userStore';
import { supabase } from '@/integrations/supabase/client';

import { toast } from 'sonner';
import {
  UserCircle, Camera, Copy, Shield, Star, Mail, Lock, KeyRound,
  Calendar, CalendarCheck, CreditCard, ArrowDownToLine, ArrowUpFromLine, Activity,
  Award, HelpCircle, FileText, LogOut, Eye, EyeOff, Pencil, Check, X, DollarSign,
  ChevronDown, ChevronUp
} from 'lucide-react';

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const { balance: globalBalance, todayEarnings: globalTodayEarnings, loaded: balanceLoaded } = useBalance();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit states
  const [editField, setEditField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showTxPassword, setShowTxPassword] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);

  const isSuperAdminUser = user?.id === getSuperAdmin().id;

  useEffect(() => {
    if (user && !isSuperAdminUser) {
      fetchProfile(user.id).then(p => setCloudProfile(p));
    }
  }, [user, isSuperAdminUser]);

  useEffect(() => {
    if (!user || isSuperAdminUser) return;

    const channel = supabase
      .channel(`profile-live-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` }, async () => {
        const profile = await fetchProfile(user.id);
        setCloudProfile(profile);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, isSuperAdminUser]);

  if (!user) return null;

  // Build fullUser from cloud profile or super admin
  const demoCredentials = getDemoCredentials(user.id);
  const fullUser = isSuperAdminUser
    ? { invitationCode: getSuperAdmin().invitationCode, password: '', transactionPassword: '', balance: 0, creditScore: 0, phone: '', status: 'active' as const }
    : cloudProfile
      ? { invitationCode: cloudProfile.invitation_code, password: demoCredentials.password, transactionPassword: demoCredentials.transactionPassword, balance: cloudProfile.balance ?? globalBalance, creditScore: cloudProfile.credit_score, phone: cloudProfile.phone, status: cloudProfile.status }
      : { invitationCode: '', password: demoCredentials.password, transactionPassword: demoCredentials.transactionPassword, balance: globalBalance, creditScore: 0, phone: '', status: 'active' as const };

  const membershipColor: Record<string, string> = {
    normal: 'bg-gray-500',
    silver: 'bg-slate-400',
    gold: 'bg-yellow-500',
    platinum: 'bg-purple-500',
    diamond: 'bg-cyan-400',
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be under 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      updateUser({ avatar: dataUrl });
      toast.success('Profile photo updated!');
    };
    reader.readAsDataURL(file);
  };

  const startEdit = (field: string, currentValue: string) => {
    setEditField(field);
    setEditValue(currentValue);
  };

  const saveEdit = async () => {
    if (!editField || !editValue.trim()) return;

    if (isSuperAdminUser) {
      if (editField === 'name') updateUser({ name: editValue });
      else if (editField === 'email') updateUser({ email: editValue });
      else if (editField === 'username') updateUser({ username: editValue });
    } else {
      // Cloud profile updates
      const profileMap: Record<string, Record<string, string>> = {
        name: { name: editValue },
        email: { email: editValue },
        username: { username: editValue },
        phone: { phone: editValue },
        transactionPassword: { transaction_password: editValue },
      };
      if (editField === 'password') {
        setDemoCredentials(user.id, { password: editValue });
      } else if (editField === 'transactionPassword') {
        setDemoCredentials(user.id, { transactionPassword: editValue });
      }
      const cloudUpdate = profileMap[editField];
      if (cloudUpdate) {
        await updateProfile(user.id, cloudUpdate as any);
        fetchProfile(user.id).then(p => setCloudProfile(p));
      }
      if (editField === 'name') updateUser({ name: editValue });
      else if (editField === 'email') updateUser({ email: editValue });
      else if (editField === 'username') updateUser({ username: editValue });
    }

    toast.success(`${editField.charAt(0).toUpperCase() + editField.slice(1)} updated!`);
    setEditField(null);
    setEditValue('');
  };

  const cancelEdit = () => {
    setEditField(null);
    setEditValue('');
  };

  const copyCode = () => {
    const code = fullUser?.invitationCode || '';
    navigator.clipboard.writeText(code);
    toast.success('Referral code copied!');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/signin', { replace: true });
  };

  const txPassword = (fullUser as any)?.transactionPassword || '••••••••';

  const menuItems = [
    { icon: ArrowDownToLine, label: 'Deposit', color: 'text-green-500', action: () => navigate('/dashboard/wallet') },
    { icon: ArrowUpFromLine, label: 'Withdraw', color: 'text-orange-500', action: () => navigate('/dashboard/wallet') },
    { icon: Activity, label: 'Activities', color: 'text-violet-500', action: () => navigate('/dashboard/activity') },
    { icon: Award, label: 'Certification', color: 'text-cyan-500', action: () => toast.info('Certification coming soon') },
    { icon: HelpCircle, label: 'FAQ', color: 'text-amber-500', action: () => navigate('/dashboard/faq') },
    { icon: FileText, label: 'About Us', color: 'text-blue-500', action: () => toast.info('About Us coming soon') },
  ];

  // Editable row component
  const InfoRow = ({ icon: Icon, label, value, field, iconColor, canEdit = true, isPassword = false }: {
    icon: any; label: string; value: string; field?: string; iconColor?: string; canEdit?: boolean; isPassword?: boolean;
  }) => {
    const isEditing = editField === field;
    const [visible, setVisible] = useState(false);

    return (
      <div className="flex items-center justify-between py-3 px-1">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Icon className={`h-4 w-4 shrink-0 ${iconColor || 'text-muted-foreground'}`} />
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{label}</p>
            {isEditing ? (
              <div className="flex items-center gap-1.5 mt-1">
                <Input
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  type={isPassword && !visible ? 'password' : 'text'}
                  className="h-7 text-xs"
                  autoFocus
                />
                {isPassword && (
                  <button onClick={() => setVisible(!visible)} className="text-muted-foreground">
                    {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                )}
                <button onClick={saveEdit} className="text-green-500 hover:text-green-600"><Check className="h-4 w-4" /></button>
                <button onClick={cancelEdit} className="text-destructive hover:text-destructive/80"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <p className="text-sm font-semibold truncate">
                {isPassword ? (visible ? value : '••••••••') : value}
              </p>
            )}
          </div>
        </div>
        {!isEditing && canEdit && field && (
          <button onClick={() => startEdit(field, value)} className="text-primary hover:text-primary/80 ml-2">
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
        {!isEditing && isPassword && !canEdit && (
          <button onClick={() => setVisible(!visible)} className="text-muted-foreground ml-2">
            {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 animate-fade-in pb-24">
      {/* Profile Header Card */}
      <Card className="border-2 rounded-xl overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-primary/20 via-primary/10 to-accent/20 relative" />
        <CardContent className="pt-0 pb-4 -mt-10 px-4">
          <div className="flex items-end gap-3">
            <div className="relative">
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
              {user.avatar ? (
                <img src={user.avatar} alt={user.name} className="h-16 w-16 rounded-full object-cover border-3 border-background shadow-lg" />
              ) : (
                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center border-3 border-background shadow-lg">
                  <UserCircle className="h-8 w-8 text-primary" />
                </div>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:scale-110 transition-transform"
              >
                <Camera className="h-3 w-3" />
              </button>
            </div>
            <div className="flex-1 min-w-0 pb-1">
              <h2 className="font-display font-black text-lg truncate">{user.name}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <Badge className={`${membershipColor[user.membership]} text-white text-[10px] font-bold px-2 py-0`}>
                  {MEMBERSHIP_LABELS[user.membership]}
                </Badge>
                <span className="text-xs text-muted-foreground">@{user.username}</span>
              </div>
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="text-center p-2 rounded-lg bg-muted/50 border">
              <p className="text-[10px] text-muted-foreground font-medium">Balance</p>
              <p className="font-display font-black text-base text-green-500">${(balanceLoaded ? globalBalance : ((fullUser as any)?.balance ?? 0)).toFixed(2)}</p>
            </div>
            <div className="text-center p-2 rounded-lg border-2 border-accent/20 bg-gradient-to-br from-accent/5 to-accent/15">
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <DollarSign className="h-3 w-3 text-accent" />
                <p className="text-[10px] text-accent font-bold uppercase">Today's Earnings</p>
              </div>
              <p className="font-display font-black text-base text-accent">${(balanceLoaded ? globalTodayEarnings : getTodaySubmissions(user.id).reduce((sum, s) => sum + s.profit, 0)).toFixed(2)}</p>
            </div>
            <div className="text-center p-2 rounded-lg bg-muted/50 border">
              <p className="text-[10px] text-muted-foreground font-medium">Member Since</p>
              <p className="font-display font-bold text-xs">{user.joinedAt}</p>
            </div>
          </div>

          {/* Referral Code */}
          <div className="mt-3 flex items-center justify-between p-2.5 rounded-lg bg-primary/5 border border-primary/20">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              <div>
                <p className="text-[10px] text-muted-foreground font-medium">Referral Code</p>
                <p className="font-mono font-bold text-sm">{fullUser?.invitationCode || 'N/A'}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={copyCode} className="h-7 px-2">
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Credit Score */}
          <div className="mt-3 flex items-center justify-between p-2.5 rounded-lg bg-muted/50 border">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-purple-500" />
              <div>
                <p className="text-[10px] text-muted-foreground font-medium">Credit Score</p>
                <p className="font-display font-black text-sm text-primary">{(fullUser as any)?.creditScore ?? 0}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Daily Events - navigates to full page */}
      <Card className="border-2 rounded-xl cursor-pointer hover:bg-accent/50 transition-colors" onClick={() => navigate('/dashboard/daily-events')}>
        <CardContent className="p-4 flex items-center gap-3">
          <CalendarCheck className="h-5 w-5 text-primary" />
          <span className="font-display font-bold text-sm flex-1">Daily Events</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground rotate-[-90deg]" />
        </CardContent>
      </Card>

      {/* Account Details - Collapsible */}
      <Card className="border-2 rounded-xl">
        <CardContent className="p-4">
          <button
            onClick={() => setAccountOpen(!accountOpen)}
            className="w-full flex items-center justify-between"
          >
            <h3 className="font-display font-bold text-sm">Account Details</h3>
            {accountOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </button>
          {accountOpen && (
            <div className="mt-2">
              <Separator className="mb-1" />
              <InfoRow icon={UserCircle} label="Full Name" value={user.name} field="name" iconColor="text-blue-500" />
              <Separator />
              <InfoRow icon={UserCircle} label="Username" value={user.username} field="username" iconColor="text-violet-500" />
              <Separator />
              <InfoRow icon={Mail} label="Email" value={user.email} field="email" iconColor="text-green-500" />
              <Separator />
              <InfoRow icon={Lock} label="Login Password" value={(fullUser as any)?.password || '000000'} field="password" iconColor="text-red-500" isPassword canEdit />
              <Separator />
              <InfoRow icon={KeyRound} label="Transaction Password" value={txPassword} field="transactionPassword" iconColor="text-amber-500" isPassword canEdit />
              <Separator />
              <InfoRow icon={Calendar} label="Date Joined" value={user.joinedAt} iconColor="text-cyan-500" canEdit={false} />
              <Separator />
              <InfoRow icon={Star} label="Membership Level" value={MEMBERSHIP_LABELS[user.membership]} iconColor="text-yellow-500" canEdit={false} />
              <Separator />
              <InfoRow icon={CreditCard} label="Credit Score" value={String((fullUser as any)?.creditScore ?? 0)} iconColor="text-purple-500" canEdit={false} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Menu */}
      <Card className="border-2 rounded-xl">
        <CardContent className="p-2">
          {menuItems.map((item, i) => (
            <div key={item.label}>
              <button
                onClick={item.action}
                className="w-full flex items-center gap-3 py-3 px-3 hover:bg-muted/50 rounded-lg transition-colors"
              >
                <item.icon className={`h-4.5 w-4.5 ${item.color}`} />
                <span className="text-sm font-semibold">{item.label}</span>
              </button>
              {i < menuItems.length - 1 && <Separator />}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Logout */}
      <Card className="border-2 border-destructive/20 rounded-xl">
        <CardContent className="p-2">
          <button
            onClick={() => setConfirmDialog(true)}
            className="w-full flex items-center justify-center gap-2 py-3 text-destructive hover:bg-destructive/5 rounded-lg transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span className="text-sm font-bold">Logout</span>
          </button>
        </CardContent>
      </Card>

      {/* Logout Confirmation */}
      <Dialog open={confirmDialog} onOpenChange={setConfirmDialog}>
        <DialogContent className="max-w-[320px] rounded-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-center">Confirm Logout</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground text-center">Are you sure you want to logout?</p>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" className="flex-1" onClick={() => setConfirmDialog(false)}>Cancel</Button>
            <Button variant="destructive" className="flex-1" onClick={handleLogout}>Logout</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
