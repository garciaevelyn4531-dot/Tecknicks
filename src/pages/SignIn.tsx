import React, { useState } from 'react';
import logoDark from '@/assets/logo-dark.png';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, Mail, Lock, ArrowLeft } from 'lucide-react';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';

export default function SignIn({ adminMode = false }: { adminMode?: boolean }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { login, logout, isAuthenticated, user, isLoading } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  React.useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(
        adminMode ? (user?.role === 'admin' ? '/admin' : '/') : (user?.role === 'admin' ? '/admin' : '/dashboard'),
        { replace: true },
      );
    }
  }, [adminMode, isAuthenticated, user, navigate, isLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await login(identifier, password, adminMode ? 'admin' : 'user');
      if (result.success) {
        if (!adminMode && result.redirectTo === '/admin') {
          await logout();
          toast.error('Please use the dedicated admin portal.');
          return;
        }
        if (adminMode && result.redirectTo !== '/admin') {
          await logout();
          toast.error('Admin or super admin access is required.');
          return;
        }
        toast.success(t('auth.welcomeBack'));
        navigate(adminMode ? '/admin' : result.redirectTo ?? '/dashboard', { replace: true });
      } else {
        toast.error(result.error || t('auth.invalidCredentials'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4">
      <div className="w-full max-w-md mb-4 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="font-bold text-sm gap-1.5 hover:bg-muted">
          <ArrowLeft className="h-4 w-4 stroke-[3]" />
          {t('auth.back', 'Back')}
        </Button>
        <LanguageSelector />
      </div>

      <div className="w-full max-w-md rounded-2xl border-2 border-border bg-card shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <img src={logoDark} alt="Teknicks" className="h-12 object-contain mx-auto" />
          <p className="text-sm font-bold text-muted-foreground tracking-wide uppercase">
            {adminMode ? 'Admin Login' : t('auth.signIn', 'Sign In')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="identifier" className="text-sm font-extrabold text-foreground tracking-wide">Email or Username</Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground stroke-[2.5]" aria-hidden="true" />
              <Input id="identifier" value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="Email or Username" className="pl-11 h-12 text-base font-semibold border-2 border-border rounded-xl placeholder:font-normal placeholder:text-muted-foreground/60" required />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-extrabold text-foreground tracking-wide">{t('auth.password', 'Password')}</Label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground stroke-[2.5]" />
              <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={t('auth.password', 'Password')} className="pl-11 pr-11 h-12 text-base font-semibold border-2 border-border rounded-xl placeholder:font-normal placeholder:text-muted-foreground/60" required />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showPassword ? <EyeOff className="h-5 w-5 stroke-[2.5]" /> : <Eye className="h-5 w-5 stroke-[2.5]" />}
              </button>
            </div>
          </div>

          <Button type="submit" disabled={submitting} className="w-full h-12 text-base font-black tracking-wide rounded-xl shadow-lg">
            {submitting ? t('auth.signingIn') : adminMode ? 'Admin Login' : t('auth.signIn', 'Sign In')}
          </Button>
        </form>

        {adminMode ? (
          <p className="text-center text-sm font-bold text-muted-foreground">Admin or super admin account required.</p>
        ) : (
          <p className="text-center text-sm font-bold text-muted-foreground">
            {t('auth.noAccount', "Don't have an account?")}{' '}
            <Link to="/signup" className="text-primary font-extrabold hover:underline">{t('auth.signUp', 'Sign Up')}</Link>
          </p>
        )}
      </div>
      <FloatingSupport />
    </div>
  );
}
