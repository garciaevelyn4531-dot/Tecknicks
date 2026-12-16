import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, User, Mail, Lock, Key } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: 'signin' | 'signup';
}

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
        className="pl-10 pr-10"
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

export function AuthModal({ open, onOpenChange, defaultTab = 'signin' }: AuthModalProps) {
  const [tab, setTab] = useState<'signin' | 'signup'>(defaultTab);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [transactionPassword, setTransactionPassword] = useState('');
  const [confirmTransactionPassword, setConfirmTransactionPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const { login, signup } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (tab === 'signin') {
      const result = await login(identifier, password);
      if (result.success) {
        toast.success('Welcome back!');
        onOpenChange(false);
      } else {
        toast.error(result.error || 'Invalid credentials');
      }
    } else {
      if (password !== confirmPassword) {
        toast.error('Passwords do not match');
        return;
      }
      if (transactionPassword !== confirmTransactionPassword) {
        toast.error('Transaction passwords do not match');
        return;
      }
      if (!referralCode.trim()) {
        toast.error('Invitation code is required');
        return;
      }
      if (!agreedToTerms) {
        toast.error('You must agree to the Terms of Service and Privacy Policy');
        return;
      }
      const result = await signup({ name, username, email, password, transactionPassword, referralCode });
      if (result.success) {
        toast.success('Account created successfully!');
        onOpenChange(false);
      } else {
        toast.error(result.error || 'Signup failed');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {tab === 'signin' ? 'Sign In' : 'Create Account'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-2 mb-4">
          <Button
            variant={tab === 'signin' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('signin')}
            className="flex-1"
          >
            Sign In
          </Button>
          <Button
            variant={tab === 'signup' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('signup')}
            className="flex-1"
          >
            Sign Up
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'signin' ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="identifier">Email or Username</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="identifier"
                    value={identifier}
                    onChange={e => setIdentifier(e.target.value)}
                    placeholder="you@example.com or username"
                    className="pl-10"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="signin-password">Password</Label>
                <PasswordInput id="signin-password" value={password} onChange={setPassword} placeholder="••••••••" />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="John Doe" className="pl-10" required />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="johndoe" className="pl-10" required />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="signup-email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="signup-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="pl-10" required />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="signup-password">Password</Label>
                <PasswordInput id="signup-password" value={password} onChange={setPassword} placeholder="••••••••" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <PasswordInput id="confirm-password" value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm your password" />
              </div>

              <div className="space-y-1">
                <Label htmlFor="transaction-password">Transaction Password</Label>
                <p className="text-xs text-muted-foreground">Used to confirm withdrawals</p>
                <PasswordInput id="transaction-password" value={transactionPassword} onChange={setTransactionPassword} placeholder="Create a transaction password" icon={Key} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-transaction-password">Confirm Transaction Password</Label>
                <PasswordInput id="confirm-transaction-password" value={confirmTransactionPassword} onChange={setConfirmTransactionPassword} placeholder="Confirm transaction password" icon={Key} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="referral-code">Invitation Code</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="referral-code" value={referralCode} onChange={e => setReferralCode(e.target.value)} placeholder="SH123456" className="pl-10" required />
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="terms"
                  checked={agreedToTerms}
                  onCheckedChange={(checked) => setAgreedToTerms(checked === true)}
                />
                <label htmlFor="terms" className="text-sm text-muted-foreground leading-none">
                  I agree to the <span className="text-primary cursor-pointer hover:underline">Terms of Service</span> and <span className="text-primary cursor-pointer hover:underline">Privacy Policy</span>
                </label>
              </div>
            </>
          )}

          <Button type="submit" className="w-full">
            {tab === 'signin' ? 'Sign In' : 'Create Account'}
          </Button>
        </form>

        {tab === 'signin' && (
          <p className="text-xs text-muted-foreground text-center mt-2">
            Enter your email or username and password to sign in.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
