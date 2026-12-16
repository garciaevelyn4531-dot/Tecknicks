import { useState, useEffect } from 'react';
import { ArrowLeft, Gift, Wallet, MessageCircle, ChevronDown, ChevronRight, Pen, Save, Wrench, UserPlus, Image, BarChart3, ShieldCheck, Upload, Trash2, Loader2, Gamepad2, Send, Image as ImageIconLucide, Sparkles, FileText, HelpCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useNavigate } from 'react-router-dom';
import { getWalletAddresses, saveWalletAddresses, getWhatsAppNumber, saveWhatsAppNumber, getTelegramUsername, saveTelegramUsername, loadWhatsAppNumber, loadTelegramUsername, getTrialBonusEnabled, saveTrialBonusEnabled, loadTrialBonusEnabled, getTrialBonusAmount, saveTrialBonusAmount, loadTrialBonusAmount } from '@/lib/userStore';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import CarouselPosters from './CarouselPosters';
import ActivityCharts from './ActivityCharts';
import EventSettings from '@/components/EventSettings';
import TestimonialMedia from './TestimonialMedia';
import TermsEditor from './TermsEditor';
import FaqEditor from './FaqEditor';
import AboutEditor from './AboutEditor';

interface SectionProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  editable?: boolean;
  onSave?: () => void;
  editMode?: boolean;
  onEditToggle?: () => void;
}

function CollapsibleSection({ title, subtitle, icon, iconBg, children, defaultOpen = false, editable = false, onSave, editMode, onEditToggle }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <button
        type="button"
        className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors"
        onClick={() => setOpen(v => !v)}
      >
        <div className="flex items-center gap-3">
          <div className={`h-9 w-9 rounded-full ${iconBg} flex items-center justify-center`}>
            {icon}
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {editable && open && (
            <span
              role="button"
              className="p-1.5 rounded-md hover:bg-muted transition-colors"
              onClick={e => {
                e.stopPropagation();
                if (editMode && onSave) onSave();
                onEditToggle?.();
              }}
            >
              {editMode ? <Save className="h-4 w-4 text-green-500" /> : <Pen className="h-4 w-4 text-muted-foreground" />}
            </span>
          )}
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="border-t p-4">{children}</div>}
    </div>
  );
}

function BusinessLicenseSection() {
  const [licenses, setLicenses] = useState<{ name: string; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchLicenses = async () => {
    setLoading(true);
    const { data } = await supabase.storage.from('certificates').list('licenses', { sortBy: { column: 'created_at', order: 'desc' } });
    const items = (data || []).filter(f => !f.name.startsWith('.')).map(f => ({
      name: f.name,
      url: supabase.storage.from('certificates').getPublicUrl(`licenses/${f.name}`).data.publicUrl,
    }));
    setLicenses(items);
    setLoading(false);
  };

  useEffect(() => { fetchLicenses(); }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Please upload a JPG or PNG image'); return; }
    setUploading(true);
    const fileName = `${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from('certificates').upload(`licenses/${fileName}`, file);
    if (error) { toast.error('Upload failed: ' + error.message); }
    else { toast.success('Business license uploaded'); await fetchLicenses(); }
    setUploading(false);
    e.target.value = '';
  };

  const handleDelete = async (name: string) => {
    const { error } = await supabase.storage.from('certificates').remove([`licenses/${name}`]);
    if (error) { toast.error('Delete failed'); }
    else { toast.success('License removed'); setLicenses(prev => prev.filter(l => l.name !== name)); }
  };

  return (
    <CollapsibleSection
      title="Business Licenses"
      subtitle="Upload business license certificates visible to users"
      icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}
      iconBg="bg-emerald-500/10"
    >
      <div className="space-y-4">
        <label className="flex items-center gap-3 cursor-pointer hover:bg-accent/50 rounded-lg p-3 transition-colors border-2 border-dashed border-primary/30">
          {uploading ? <Loader2 className="h-5 w-5 text-primary animate-spin" /> : <Upload className="h-5 w-5 text-primary" />}
          <span className="text-sm font-medium">{uploading ? 'Uploading...' : 'Upload Business License (JPG/PNG)'}</span>
          <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>

        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : licenses.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No licenses uploaded yet</p>
        ) : (
          <div className="grid gap-3">
            {licenses.map(l => (
              <div key={l.name} className="rounded-lg border overflow-hidden">
                <img src={l.url} alt={l.name} className="w-full object-contain max-h-[400px]" />
                <div className="p-2 flex items-center justify-between border-t">
                  <span className="text-xs text-muted-foreground truncate">{l.name}</span>
                  <button onClick={() => handleDelete(l.name)} className="text-destructive hover:bg-destructive/10 rounded-lg p-1.5 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

export default function PlatformSettings() {
  const navigate = useNavigate();
  const [maintenance, setMaintenance] = useState(false);
  const [registrations, setRegistrations] = useState(true);

  const [wallets, setWallets] = useState(getWalletAddresses);
  const [walletsEditing, setWalletsEditing] = useState(false);

  const [whatsapp, setWhatsapp] = useState(getWhatsAppNumber);
  const [whatsappEditing, setWhatsappEditing] = useState(false);

  const [telegram, setTelegram] = useState(getTelegramUsername);
  const [telegramEditing, setTelegramEditing] = useState(false);

  const [trialBonus, setTrialBonus] = useState(getTrialBonusEnabled);
  const [trialAmount, setTrialAmount] = useState<number>(getTrialBonusAmount);
  const [trialAmountInput, setTrialAmountInput] = useState<string>(() => String(getTrialBonusAmount()));
  const [trialAmountEditing, setTrialAmountEditing] = useState(false);

  // Load from DB on mount
  useEffect(() => {
    loadWhatsAppNumber().then(v => { if (v) setWhatsapp(v); });
    loadTelegramUsername().then(v => { if (v) setTelegram(v); });
    loadTrialBonusEnabled().then(setTrialBonus).catch(() => {});
    loadTrialBonusAmount().then(v => { setTrialAmount(v); setTrialAmountInput(String(v)); }).catch(() => {});
  }, []);

  const handleTrialBonusToggle = async (enabled: boolean) => {
    setTrialBonus(enabled);
    try {
      await saveTrialBonusEnabled(enabled);
      toast.success(enabled
        ? `Trial bonus enabled — new users get $${trialAmount}`
        : 'Trial bonus disabled — new users get no welcome bonus');
    } catch {
      toast.error('Failed to update trial bonus');
    }
  };

  const handleTrialAmountSave = async () => {
    const amt = Number(trialAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) { toast.error('Invalid amount'); return; }
    try {
      await saveTrialBonusAmount(amt);
      setTrialAmount(amt);
      setTrialAmountEditing(false);
      toast.success(`Trial bonus amount updated to $${amt}`);
    } catch {
      toast.error('Failed to update trial bonus amount');
    }
  };

  const handleWalletSave = () => {
    saveWalletAddresses(wallets);
    setWalletsEditing(false);
    toast.success('Deposit wallet addresses updated');
  };

  const handleWhatsAppSave = () => {
    saveWhatsAppNumber(whatsapp);
    setWhatsappEditing(false);
    toast.success('WhatsApp number updated');
  };

  const handleTelegramSave = () => {
    saveTelegramUsername(telegram);
    setTelegramEditing(false);
    toast.success('Telegram username updated');
  };

  const walletFields: { key: keyof typeof wallets; label: string; icon: string }[] = [
    { key: 'btc', label: 'Bitcoin (BTC)', icon: '₿' },
    { key: 'eth', label: 'Ethereum (ETH)', icon: 'Ξ' },
    { key: 'usdt_trc', label: 'USDT (TRC-20)', icon: '₮' },
    { key: 'usdt_erc', label: 'USDT (ERC-20)', icon: '₮' },
    { key: 'bnb', label: 'BNB (BSC)', icon: '◆' },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Platform Settings</h1>
      </div>
      <p className="text-sm text-muted-foreground">Payment methods and platform configuration.</p>

      <div className="space-y-3">
        {/* Maintenance Mode */}
        <CollapsibleSection
          title="Maintenance Mode"
          subtitle="Temporarily disable the platform for users"
          icon={<Wrench className="h-4 w-4 text-orange-500" />}
          iconBg="bg-orange-500/10"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm">Enable maintenance mode</p>
            <Switch checked={maintenance} onCheckedChange={(v) => { setMaintenance(v); toast.success(v ? 'Maintenance mode enabled' : 'Maintenance mode disabled'); }} />
          </div>
        </CollapsibleSection>

        {/* Allow Registrations */}
        <CollapsibleSection
          title="Allow New Registrations"
          subtitle="Allow new users to sign up"
          icon={<UserPlus className="h-4 w-4 text-blue-500" />}
          iconBg="bg-blue-500/10"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm">Allow registrations</p>
            <Switch checked={registrations} onCheckedChange={(v) => { setRegistrations(v); toast.success(v ? 'Registrations enabled' : 'Registrations disabled'); }} />
          </div>
        </CollapsibleSection>

        {/* Registration Bonuses */}
        <CollapsibleSection
          title="Registration Bonuses"
          subtitle="Configure welcome and trial bonuses for new sign-ups"
          icon={<Gift className="h-4 w-4 text-green-500" />}
          iconBg="bg-green-500/10"
        >
          <div className="space-y-6">
            {/* Trial Bonus */}
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Trial Bonus (${trialAmount.toFixed(2)})</p>
                <Switch checked={trialBonus} onCheckedChange={handleTrialBonusToggle} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="trial-bonus-amount">Trial Bonus Amount ($)</Label>
                {trialAmountEditing ? (
                  <div className="flex items-center gap-2">
                    <Input id="trial-bonus-amount" type="number" min="1" step="0.01" value={trialAmountInput} onChange={e => setTrialAmountInput(e.target.value)} className="max-w-[160px]" />
                    <Button size="sm" onClick={handleTrialAmountSave}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setTrialAmountEditing(false)}>Cancel</Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">${trialAmount.toFixed(2)}</p>
                    <Button size="sm" variant="ghost" onClick={() => setTrialAmountEditing(true)}><Pen className="h-3 w-3" /></Button>
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, every newly registered user instantly receives{' '}
                <strong>${trialAmount}</strong> as a trial bonus — enough to complete
                one set. When disabled, new registrations do not receive a welcome bonus.
              </p>
            </div>
          </div>
        </CollapsibleSection>

        {/* Deposit Wallet Addresses */}
        <CollapsibleSection
          title="Deposit Wallet Addresses"
          subtitle="Update the crypto wallet addresses users send deposits to"
          icon={<Wallet className="h-4 w-4 text-primary" />}
          iconBg="bg-primary/10"
          editable
          editMode={walletsEditing}
          onEditToggle={() => walletsEditing ? handleWalletSave() : setWalletsEditing(true)}
          onSave={handleWalletSave}
        >
          <div className="space-y-4">
            {walletFields.map(({ key, label, icon }) => (
              <div key={key} className="space-y-1.5">
                <Label className="text-xs flex items-center gap-2">
                  <span className="text-base">{icon}</span> {label}
                </Label>
                {walletsEditing ? (
                  <Input
                    value={wallets[key]}
                    onChange={e => setWallets(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={`Enter ${label} address`}
                    className="font-mono text-xs"
                  />
                ) : (
                  <p className="text-xs font-mono text-muted-foreground bg-muted/50 rounded-md px-3 py-2 break-all">{wallets[key] || '—'}</p>
                )}
              </div>
            ))}
            {walletsEditing && <Button onClick={handleWalletSave} className="w-full sm:w-auto">Save Wallet Addresses</Button>}
          </div>
        </CollapsibleSection>

        {/* WhatsApp Number */}
        <CollapsibleSection
          title="WhatsApp Support Number"
          subtitle="Update the WhatsApp number for customer support"
          icon={<MessageCircle className="h-4 w-4 text-green-500" />}
          iconBg="bg-green-500/10"
          editable
          editMode={whatsappEditing}
          onEditToggle={() => whatsappEditing ? handleWhatsAppSave() : setWhatsappEditing(true)}
          onSave={handleWhatsAppSave}
        >
          <div className="space-y-2">
            <Label className="text-xs">Phone Number (with country code)</Label>
            {whatsappEditing ? (
              <div className="flex items-center gap-2">
                <Input value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="+1234567890" className="max-w-[250px]" />
                <Button size="sm" onClick={handleWhatsAppSave}>Save</Button>
              </div>
            ) : (
              <p className="text-sm font-semibold">{whatsapp || 'Not set'}</p>
            )}
            <p className="text-xs text-muted-foreground">Include country code, e.g. +1 for US, +44 for UK</p>
          </div>
        </CollapsibleSection>

        {/* Telegram Username */}
        <CollapsibleSection
          title="Telegram Support"
          subtitle="Update the Telegram username for customer support"
          icon={<Send className="h-4 w-4 text-blue-400" />}
          iconBg="bg-blue-400/10"
          editable
          editMode={telegramEditing}
          onEditToggle={() => telegramEditing ? handleTelegramSave() : setTelegramEditing(true)}
          onSave={handleTelegramSave}
        >
          <div className="space-y-2">
            <Label className="text-xs">Telegram Username (without @)</Label>
            {telegramEditing ? (
              <div className="flex items-center gap-2">
                <Input value={telegram} onChange={e => setTelegram(e.target.value)} placeholder="username" className="max-w-[250px]" />
                <Button size="sm" onClick={handleTelegramSave}>Save</Button>
              </div>
            ) : (
              <p className="text-sm font-semibold">{telegram ? `@${telegram}` : 'Not set'}</p>
            )}
            <p className="text-xs text-muted-foreground">Enter just the username, e.g. "support_bot"</p>
          </div>
        </CollapsibleSection>

        {/* Carousel Posters */}
        <CollapsibleSection
          title="Carousel Posters"
          subtitle="Manage the moving carousel products per VIP level"
          icon={<Image className="h-4 w-4 text-purple-500" />}
          iconBg="bg-purple-500/10"
        >
          <CarouselPosters />
        </CollapsibleSection>

        {/* Activity Charts */}
        <CollapsibleSection
          title="Activities Management"
          subtitle="Edit check-in program, membership & employee levels"
          icon={<BarChart3 className="h-4 w-4 text-blue-500" />}
          iconBg="bg-blue-500/10"
        >
          <ActivityCharts />
        </CollapsibleSection>

        {/* Events Settings */}
        <CollapsibleSection
          title="Events & Rewards"
          subtitle="Manage check-in, spin wheel, and magic box events"
          icon={<Gamepad2 className="h-4 w-4 text-pink-500" />}
          iconBg="bg-pink-500/10"
        >
          <EventSettings />
        </CollapsibleSection>

        {/* Testimonial Photos */}
        <CollapsibleSection
          title="Testimonial Photos"
          subtitle="Upload, replace, or remove testimonial logos and photos"
          icon={<ImageIconLucide className="h-4 w-4 text-amber-500" />}
          iconBg="bg-amber-500/10"
        >
          <TestimonialMedia />
        </CollapsibleSection>

        {/* Business License */}
        <BusinessLicenseSection />

        {/* Terms & Conditions */}
        <CollapsibleSection
          title="Terms & Conditions"
          subtitle="Edit the T&C sections shown to users"
          icon={<FileText className="h-4 w-4 text-indigo-500" />}
          iconBg="bg-indigo-500/10"
        >
          <TermsEditor />
        </CollapsibleSection>

        {/* FAQ */}
        <CollapsibleSection
          title="FAQ"
          subtitle="Edit the frequently asked questions"
          icon={<HelpCircle className="h-4 w-4 text-cyan-500" />}
          iconBg="bg-cyan-500/10"
        >
          <FaqEditor />
        </CollapsibleSection>

        {/* About */}
        <CollapsibleSection
          title="About Page"
          subtitle="Edit About page text and images"
          icon={<Info className="h-4 w-4 text-teal-500" />}
          iconBg="bg-teal-500/10"
        >
          <AboutEditor />
        </CollapsibleSection>
      </div>
    </div>
  );
}
