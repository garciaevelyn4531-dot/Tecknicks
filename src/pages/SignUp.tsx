import React, { useState, useRef, useEffect, useMemo } from 'react';
import logoDark from '@/assets/logo-dark.png';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, User, Mail, Lock, Key, ArrowLeft, Phone, ChevronDown } from 'lucide-react';
import { hasFlag } from 'country-flag-icons';
import 'country-flag-icons/3x2/flags.css';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';
import COUNTRY_CODES from '@/lib/countryCodes';
import { loadPlatformSetting, subscribePlatformSetting } from '@/lib/contentStore';

function PasswordInput({ id, value, onChange, placeholder, icon: Icon = Lock }: {
  id: string; value: string; onChange: (v: string) => void; placeholder: string; icon?: React.ElementType;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9 pr-9 h-10 text-sm border border-border rounded-lg placeholder:text-muted-foreground/60"
        required
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function FlagIcon({ iso, name }: { iso?: string; name: string }) {
  const safeIso = iso && hasFlag(iso) ? iso : 'US';

  return (
    <span
      role="img"
      aria-label={`${name} flag`}
      className={`flag:${safeIso} shrink-0 rounded-[2px]`}
      style={{ width: '20px', height: '14px' }}
    />
  );
}

function CountryCodePicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = COUNTRY_CODES.find(c => c.iso === value);

  const filtered = useMemo(() => {
    if (!search) return [...COUNTRY_CODES];
    const q = search.toLowerCase();
    return COUNTRY_CODES.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.code.includes(q) ||
      c.iso.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => { setOpen(!open); setSearch(''); }}
        className="flex items-center gap-2 w-[140px] h-10 border border-border rounded-lg px-3 text-xs font-semibold bg-background hover:bg-accent/50 transition-colors"
      >
        <FlagIcon iso={selected?.iso} name={selected?.name ?? 'United States'} />
        <span className="truncate">{selected ? `${selected.iso} ${selected.code}` : 'US +1'}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-50 ml-auto shrink-0" />
      </button>
      {open && (
        <div className="absolute z-50 top-11 left-0 w-[260px] bg-popover border border-border rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-border">
            <Input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search or type code..."
              className="h-8 text-xs"
            />
          </div>
          <div className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">No results</p>
            ) : (
              filtered.map(c => (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => { onChange(c.iso); setOpen(false); setSearch(''); }}
                  className={`flex items-center gap-2.5 w-full px-3 py-2.5 text-xs font-semibold hover:bg-accent/60 transition-colors ${c.iso === value ? 'bg-accent text-accent-foreground' : ''}`}
                >
                  <FlagIcon iso={c.iso} name={c.name} />
                  <span className="truncate flex items-center gap-2 flex-1">
                    <span className="shrink-0">{c.iso}</span>
                    <span className="text-muted-foreground shrink-0">{c.code}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SignUp() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [countryIso, setCountryIso] = useState('US');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [transactionPassword, setTransactionPassword] = useState('');
  const [confirmTransactionPassword, setConfirmTransactionPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [registrationsAllowed, setRegistrationsAllowed] = useState<boolean | null>(null);
  const { signup, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePlatformSetting<boolean>('allow_registrations', value => {
      if (typeof value === 'boolean') setRegistrationsAllowed(value);
    });
    loadPlatformSetting<boolean>('allow_registrations', true)
      .then(value => { if (active) setRegistrationsAllowed(value !== false); })
      .catch(error => {
        console.error('Failed to load registration setting:', error);
        if (active) setRegistrationsAllowed(true);
      });
    return () => { active = false; unsubscribe(); };
  }, []);

  React.useEffect(() => {
    if (isAuthenticated) {
      navigate(user?.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registrationsAllowed !== true) {
      toast.error(registrationsAllowed === false ? 'New registrations are currently disabled' : 'Checking registration availability. Please try again shortly.');
      return;
    }
    if (!name.trim()) { toast.error('Full name is required'); return; }
    if (!username.trim()) { toast.error('Username is required'); return; }
    if (!email.trim()) { toast.error('Email is required'); return; }
    if (!password) { toast.error('Password is required'); return; }
    if (password !== confirmPassword) { toast.error('Passwords do not match'); return; }
    if (transactionPassword !== confirmTransactionPassword) { toast.error('Transaction passwords do not match'); return; }
    if (!referralCode.trim()) { toast.error('Invitation code is required'); return; }
    if (!agreedToTerms) { toast.error('You must agree to the Terms of Service and Privacy Policy'); return; }

    const selCountry = COUNTRY_CODES.find(c => c.iso === countryIso);
    const phone = phoneNumber ? `${selCountry?.code || '+1'}${phoneNumber}` : '';
    const result = await signup({ name, username, email, password, transactionPassword, referralCode, phone });
    if (result.success) {
      toast.success('Account created successfully!');
    } else {
      toast.error(result.error || 'Signup failed');
    }
  };

  const inputClass = "pl-9 h-10 text-sm border border-border rounded-lg placeholder:text-muted-foreground/60";

  return (
    <div className="min-h-screen flex flex-col items-center bg-background px-4 py-4 sm:py-6 sm:justify-center">
      {/* Back Button */}
      <div className="w-full max-w-md mb-2 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="font-bold text-sm gap-1.5 hover:bg-muted">
          <ArrowLeft className="h-4 w-4 stroke-[3]" />
          {t('auth.back', 'Back')}
        </Button>
        <LanguageSelector />
      </div>

      {/* Card */}
      <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-xl p-5 sm:p-7">
        <div className="text-center mb-4">
          <img src={logoDark} alt="Teknicks" className="h-10 object-contain mx-auto mb-1" />
          <p className="text-xs font-bold text-muted-foreground tracking-wide uppercase">{t('auth.signUp', 'Sign Up')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {registrationsAllowed === false && (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">New registrations are currently disabled.</p>
          )}
          {/* Row: Name + Username */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="name" className="text-xs font-bold">{t('auth.fullName', 'Full Name')}</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="John Doe" className={inputClass} required />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="username" className="text-xs font-bold">{t('auth.username', 'Username')}</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="johndoe" className={inputClass} required />
              </div>
            </div>
          </div>

          {/* Email */}
          <div className="space-y-1">
            <Label htmlFor="email" className="text-xs font-bold">{t('auth.email', 'Email')}</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass} required />
            </div>
          </div>

          {/* Row: Password + Confirm */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="password" className="text-xs font-bold">{t('auth.password', 'Password')}</Label>
              <PasswordInput id="password" value={password} onChange={setPassword} placeholder="Password" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm-password" className="text-xs font-bold">{t('auth.confirmPassword', 'Confirm Password')}</Label>
              <PasswordInput id="confirm-password" value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm" />
            </div>
          </div>

          {/* Phone */}
          <div className="space-y-1">
            <Label className="text-xs font-bold">{t('auth.phone', 'Phone Number')} <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <div className="flex gap-2">
              <CountryCodePicker value={countryIso} onChange={setCountryIso} />
              <div className="relative flex-1">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="Phone number"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Row: Transaction Password + Confirm */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="transaction-password" className="text-xs font-bold">{t('auth.transactionPassword', 'Transaction Password')}</Label>
              <PasswordInput id="transaction-password" value={transactionPassword} onChange={setTransactionPassword} placeholder="Withdrawal PIN" icon={Key} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm-transaction-password" className="text-xs font-bold">{t('auth.confirmPassword', 'Confirm Password')}</Label>
              <PasswordInput id="confirm-transaction-password" value={confirmTransactionPassword} onChange={setConfirmTransactionPassword} placeholder="Confirm" icon={Key} />
            </div>
          </div>

          {/* Invitation Code */}
          <div className="space-y-1">
            <Label htmlFor="referral-code" className="text-xs font-bold">{t('auth.invitationCode', 'Invitation Code')}</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="referral-code" value={referralCode} onChange={e => setReferralCode(e.target.value)} placeholder="SH123456" className={inputClass} required />
            </div>
          </div>

          {/* Terms */}
          <div className="flex items-start space-x-2">
            <Checkbox id="terms" checked={agreedToTerms} onCheckedChange={(checked) => setAgreedToTerms(checked === true)} className="h-4 w-4 mt-0.5" />
            <label htmlFor="terms" className="text-xs text-muted-foreground leading-tight">
              {t('auth.termsAgree', 'I agree to the Terms and Conditions')}
            </label>
          </div>

          <Button type="submit" disabled={registrationsAllowed !== true} className="w-full h-10 text-sm font-black tracking-wide rounded-xl shadow-lg">
            {t('auth.signUp', 'Sign Up')}
          </Button>
        </form>

        <p className="text-center text-xs font-bold text-muted-foreground mt-3">
          {t('auth.hasAccount', 'Already have an account?')}{' '}
          <Link to="/signin" className="text-primary font-extrabold hover:underline">{t('auth.signIn', 'Sign In')}</Link>
        </p>
      </div>
      <FloatingSupport />
    </div>
  );
}
