// Wallet page
import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getWalletAddresses, loadWalletAddresses, type DepositWalletAddresses } from '@/lib/userStore';
import { subscribePlatformSetting } from '@/lib/contentStore';
import { addTransaction, loadTransactions, type Transaction } from '@/lib/transactionStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Copy, CheckCircle2, Clock, XCircle, Upload, Plus, Trash2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { fetchProfile, type ProfileData } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';

const getCryptoOptions = (addrs = getWalletAddresses()) => {
  return [
    { id: 'btc', name: 'Bitcoin (BTC)', symbol: 'BTC', address: addrs.btc, icon: '₿' },
    { id: 'eth', name: 'Ethereum (ETH)', symbol: 'ETH', address: addrs.eth, icon: 'Ξ' },
    { id: 'usdt_trc', name: 'USDT (TRC-20)', symbol: 'USDT', address: addrs.usdt_trc, icon: '₮' },
    { id: 'usdt_erc', name: 'USDT (ERC-20)', symbol: 'USDT', address: addrs.usdt_erc, icon: '₮' },
    { id: 'bnb', name: 'BNB (BSC)', symbol: 'BNB', address: addrs.bnb, icon: '◆' },
  ];
};

const statusConfig: Record<string, { icon: typeof CheckCircle2; color: string; label: string }> = {
  approved: { icon: CheckCircle2, color: 'text-green-500', label: 'Completed' },
  pending: { icon: Clock, color: 'text-yellow-500', label: 'Pending' },
  under_review: { icon: RotateCcw, color: 'text-blue-500', label: 'Under Review' },
  rejected: { icon: XCircle, color: 'text-destructive', label: 'Rejected' },
};

interface SavedWallet {
  id: string;
  label: string;
  crypto: string;
  address: string;
}

export default function WalletPage() {
  const { user } = useAuth();
  const { balance: globalBalance, onHoldBalance: globalOnHold, loaded: balanceLoaded } = useBalance();
  const [view, setView] = useState<'main' | 'deposit' | 'withdraw'>('main');
  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [walletAddresses, setWalletAddresses] = useState<DepositWalletAddresses>(getWalletAddresses);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePlatformSetting<Partial<DepositWalletAddresses>>('wallet_addresses', value => {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        setWalletAddresses(current => ({ ...current, ...value }));
      }
    });
    loadWalletAddresses()
      .then(addresses => { if (active) setWalletAddresses(addresses); })
      .catch(error => console.error('Failed to load deposit wallet addresses:', error));
    return () => { active = false; unsubscribe(); };
  }, []);

  // Deposit state
  const [depositCrypto, setDepositCrypto] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Withdraw state
  const [withdrawCrypto, setWithdrawCrypto] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedSavedWallet, setSelectedSavedWallet] = useState('');
  const [txPasswordPrompt, setTxPasswordPrompt] = useState(false);
  const [txPasswordInput, setTxPasswordInput] = useState('');

  // Saved wallets — per-user, persisted in localStorage
  const savedWalletsKey = user ? `dm_saved_wallets_${user.id}` : '';
  const [savedWallets, setSavedWallets] = useState<SavedWallet[]>(() => {
    if (typeof window === 'undefined' || !savedWalletsKey) return [];
    try {
      const raw = localStorage.getItem(savedWalletsKey);
      const parsed = raw ? JSON.parse(raw) : [];
      // Filter out any legacy mock/demo wallets that may have been saved previously
      return Array.isArray(parsed)
        ? parsed.filter((w: SavedWallet) =>
            w.address !== 'bc1q9h7x...4kpr5' &&
            w.address !== 'TJx8Kp...9mVz' &&
            w.label !== 'My BTC Wallet' &&
            w.label !== 'Main USDT'
          )
        : [];
    } catch {
      return [];
    }
  });

  // Persist whenever savedWallets change
  useEffect(() => {
    if (!savedWalletsKey) return;
    try {
      localStorage.setItem(savedWalletsKey, JSON.stringify(savedWallets));
    } catch {
      // ignore
    }
  }, [savedWallets, savedWalletsKey]);
  const [addWalletOpen, setAddWalletOpen] = useState(false);
  const [newWalletLabel, setNewWalletLabel] = useState('');
  const [newWalletCrypto, setNewWalletCrypto] = useState('');
  const [newWalletAddress, setNewWalletAddress] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    const [profile, txs] = await Promise.all([
      fetchProfile(user.id, true),
      loadTransactions(),
    ]);
    if (profile) setCloudProfile(profile);
    setTransactions(txs.filter(t => t.userId === user.id));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const handleProfileUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId === user.id) void loadData();
    };
    window.addEventListener('profile:updated', handleProfileUpdate);
    return () => window.removeEventListener('profile:updated', handleProfileUpdate);
  }, [user, loadData]);

  useEffect(() => {
    loadData();

    if (!user) return;
    const channel = supabase
      .channel(`wallet-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => loadData())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, loadData]);

  if (!user) return null;

  // Live balance context is the single source of truth. The profile is only
  // used for metadata and never overwrites a newer admin adjustment.
  const balance = balanceLoaded ? globalBalance : (cloudProfile?.balance ?? 0);
  const onHoldBalance = balanceLoaded ? globalOnHold : (cloudProfile?.on_hold_balance ?? 0);
  const userTxPassword = cloudProfile?.transaction_password ?? '';
  const depositCryptoData = getCryptoOptions(walletAddresses).find(c => c.id === depositCrypto);

  const handleCopyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    toast.success('Wallet address copied!');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) { toast.error('File must be under 5MB'); return; }
      setProofFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setProofPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleDeposit = async () => {
    if (!depositCrypto || !depositAmount || !proofFile) {
      toast.error('Please fill all fields and upload proof of payment');
      return;
    }
    const cryptoData = getCryptoOptions(walletAddresses).find(c => c.id === depositCrypto);
    await addTransaction({
      id: Date.now().toString(),
      userId: user.id,
      userName: user.name,
      type: 'deposit',
      crypto: cryptoData?.name || depositCrypto,
      amount: parseFloat(depositAmount),
      status: 'pending',
      tracking: '',
      date: new Date().toISOString().split('T')[0],
      txHash: `0x${Math.random().toString(16).slice(2, 14)}`,
      proofImage: proofPreview || undefined,
    });
    toast.success('Deposit request submitted!');
    setDepositAmount(''); setDepositCrypto(''); setProofFile(null); setProofPreview(null);
    setView('main');
    loadData();
  };

  const handleWithdrawClick = () => {
    if (!withdrawCrypto || !withdrawAmount || !selectedSavedWallet) {
      toast.error('Please fill all fields and select a wallet');
      return;
    }
    setTxPasswordInput('');
    setTxPasswordPrompt(true);
  };

  const handleWithdrawConfirm = async () => {
    if (txPasswordInput !== userTxPassword) {
      toast.error('Invalid transaction password');
      return;
    }
    const cryptoData = getCryptoOptions(walletAddresses).find(c => c.id === withdrawCrypto);
    const wallet = savedWallets.find(w => w.id === selectedSavedWallet);
    await addTransaction({
      id: Date.now().toString(),
      userId: user.id,
      userName: user.name,
      type: 'withdraw',
      crypto: cryptoData?.name || withdrawCrypto,
      amount: parseFloat(withdrawAmount),
      status: 'pending',
      tracking: '',
      date: new Date().toISOString().split('T')[0],
      txHash: `0x${Math.random().toString(16).slice(2, 14)}`,
      walletAddress: wallet?.address,
    });
    toast.success('Withdrawal request submitted!');
    setWithdrawAmount(''); setWithdrawCrypto(''); setSelectedSavedWallet('');
    setTxPasswordPrompt(false); setTxPasswordInput('');
    setView('main');
    loadData();
  };

  const handleAddWallet = () => {
    if (!newWalletLabel || !newWalletCrypto || !newWalletAddress) {
      toast.error('Please fill all wallet fields');
      return;
    }
    setSavedWallets(prev => [...prev, {
      id: Date.now().toString(),
      label: newWalletLabel,
      crypto: newWalletCrypto,
      address: newWalletAddress,
    }]);
    toast.success('Wallet saved!');
    setNewWalletLabel(''); setNewWalletCrypto(''); setNewWalletAddress('');
    setAddWalletOpen(false);
  };

  const handleDeleteWallet = (id: string) => {
    setSavedWallets(prev => prev.filter(w => w.id !== id));
    toast.success('Wallet removed');
  };

  // ──── DEPOSIT VIEW ────
  if (view === 'deposit') {
    return (
      <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setView('main')}>← Back</Button>
          <h1 className="font-display text-2xl font-bold">Deposit Crypto</h1>
        </div>

        <Card className="card-elevated">
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-2">
              <Label>Select Cryptocurrency</Label>
              <Select value={depositCrypto} onValueChange={setDepositCrypto}>
                <SelectTrigger><SelectValue placeholder="Choose a cryptocurrency" /></SelectTrigger>
                <SelectContent>
                  {getCryptoOptions(walletAddresses).map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      <span className="flex items-center gap-2"><span className="text-lg">{c.icon}</span> {c.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {depositCryptoData && (
              <div className="space-y-2">
                <Label>Deposit Address ({depositCryptoData.symbol})</Label>
                <div className="flex items-center gap-2">
                  <Input readOnly value={depositCryptoData.address} className="font-mono text-xs bg-muted" />
                  <Button variant="outline" size="icon" onClick={() => handleCopyAddress(depositCryptoData.address)}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Send only <strong>{depositCryptoData.symbol}</strong> to this address.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Amount (USD equivalent)</Label>
              <Input type="number" placeholder="Enter amount" value={depositAmount} onChange={e => setDepositAmount(e.target.value)} min="1" />
            </div>

            <div className="space-y-2">
              <Label>Proof of Payment</Label>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              {proofPreview ? (
                <div className="relative rounded-lg border overflow-hidden">
                  <img src={proofPreview} alt="Proof" className="w-full max-h-48 object-contain bg-muted" />
                  <Button variant="secondary" size="sm" className="absolute top-2 right-2" onClick={() => { setProofFile(null); setProofPreview(null); }}>Remove</Button>
                </div>
              ) : (
                <div onClick={() => fileInputRef.current?.click()} className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/[0.02] transition-colors">
                  <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm font-medium text-muted-foreground">Click to upload screenshot</p>
                  <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 5MB</p>
                </div>
              )}
            </div>

            <Button onClick={handleDeposit} className="w-full" size="lg">
              <ArrowDownToLine className="h-4 w-4 mr-2" /> Submit Deposit Request
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ──── WITHDRAW VIEW ────
  if (view === 'withdraw') {
    return (
      <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setView('main')}>← Back</Button>
          <h1 className="font-display text-2xl font-bold">Withdraw Crypto</h1>
        </div>

        <Card className="card-elevated">
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-2">
              <Label>Select Cryptocurrency</Label>
              <Select value={withdrawCrypto} onValueChange={setWithdrawCrypto}>
                <SelectTrigger><SelectValue placeholder="Choose a cryptocurrency" /></SelectTrigger>
                <SelectContent>
                  {getCryptoOptions(walletAddresses).map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      <span className="flex items-center gap-2"><span className="text-lg">{c.icon}</span> {c.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Select Saved Wallet</Label>
              <Select value={selectedSavedWallet} onValueChange={setSelectedSavedWallet}>
                <SelectTrigger><SelectValue placeholder="Choose a saved wallet" /></SelectTrigger>
                <SelectContent>
                  {savedWallets.filter(w => !withdrawCrypto || w.crypto === withdrawCrypto).length === 0 ? (
                    <div className="p-3 text-sm text-muted-foreground text-center">No saved wallets for this crypto</div>
                  ) : (
                    savedWallets.filter(w => !withdrawCrypto || w.crypto === withdrawCrypto).map(w => (
                      <SelectItem key={w.id} value={w.id}>
                        <span className="flex flex-col">
                          <span className="font-medium">{w.label}</span>
                          <span className="text-xs text-muted-foreground font-mono">{w.address}</span>
                        </span>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Amount (USD)</Label>
              <Input type="number" placeholder="Enter amount" value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} min="10" />
              <p className="text-xs text-muted-foreground">
                Available: <strong>${balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong> — Min: $10.00
              </p>
            </div>

            <Button onClick={handleWithdrawClick} className="w-full" size="lg">
              <ArrowUpFromLine className="h-4 w-4 mr-2" /> Submit Withdrawal Request
            </Button>
          </CardContent>
        </Card>

        {/* Transaction Password Dialog */}
        <Dialog open={txPasswordPrompt} onOpenChange={setTxPasswordPrompt}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Enter Transaction Password</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Please enter your transaction/withdrawal password to confirm this withdrawal.</p>
              <Input
                type="password"
                placeholder="Transaction password"
                value={txPasswordInput}
                onChange={e => setTxPasswordInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleWithdrawConfirm()}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setTxPasswordPrompt(false)}>Cancel</Button>
              <Button size="sm" onClick={handleWithdrawConfirm}>Confirm Withdrawal</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ──── MAIN VIEW ────
  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h1 className="font-display text-xl font-black">Wallet</h1>
        <p className="text-muted-foreground text-xs mt-0.5">Manage your crypto deposits and withdrawals</p>
      </div>

      {/* Balance */}
      <div className="grid grid-cols-2 gap-3">
        {/* Available Balance — premium card */}
        <div className="relative overflow-hidden rounded-2xl border-[2.5px] border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-background p-5 shadow-[0_8px_24px_-8px_hsl(var(--primary)/0.35),inset_0_1px_0_0_hsl(var(--primary)/0.25)]">
          <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full bg-primary/20 blur-2xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'radial-gradient(hsl(var(--foreground)) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
          <div className="relative flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-lg shadow-primary/30 ring-2 ring-primary/20">
              <Wallet className="h-6 w-6 text-primary-foreground" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_hsl(142_71%_45%)] animate-pulse" />
                <p className="text-[10px] font-black uppercase tracking-[0.12em] text-muted-foreground">Available Balance</p>
              </div>
              <p className="mt-1 font-display font-black tracking-tight leading-none text-foreground">
                <span className="text-base align-top text-muted-foreground mr-0.5">USD</span>
                <span className="text-[28px]">${balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </p>
            </div>
          </div>
        </div>

        {/* On Hold Balance — premium card */}
        <div className="relative overflow-hidden rounded-2xl border-[2.5px] p-5"
          style={{
            borderColor: 'hsl(var(--membership-gold) / 0.4)',
            background: 'linear-gradient(135deg, hsl(var(--membership-gold) / 0.18), hsl(var(--membership-gold) / 0.05) 60%, hsl(var(--background)))',
            boxShadow: '0 8px 24px -8px hsl(var(--membership-gold) / 0.35), inset 0 1px 0 0 hsl(var(--membership-gold) / 0.3)',
          }}>
          <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl" style={{ backgroundColor: 'hsl(var(--membership-gold) / 0.25)' }} />
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'radial-gradient(hsl(var(--foreground)) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
          <div className="relative flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg ring-2"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--membership-gold)), hsl(var(--membership-gold) / 0.7))',
                boxShadow: '0 6px 16px -4px hsl(var(--membership-gold) / 0.5)',
                ['--tw-ring-color' as any]: 'hsl(var(--membership-gold) / 0.25)',
              }}>
              <Clock className="h-6 w-6 text-white" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: 'hsl(var(--membership-gold))', boxShadow: '0 0 8px hsl(var(--membership-gold))' }} />
                <p className="text-[10px] font-black uppercase tracking-[0.12em]" style={{ color: 'hsl(var(--membership-gold))' }}>On Hold Balance</p>
              </div>
              <p className="mt-1 font-display font-black tracking-tight leading-none" style={{ color: 'hsl(var(--membership-gold))' }}>
                <span className="text-base align-top opacity-70 mr-0.5">USD</span>
                <span className="text-[28px]">${onHoldBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Deposit / Withdraw Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <Button className="h-12 text-sm font-black gap-2 border-2 rounded-xl" onClick={() => setView('deposit')}>
          <ArrowDownToLine className="h-4 w-4" /> Deposit
        </Button>
        <Button variant="outline" className="h-12 text-sm font-black gap-2 border-2 rounded-xl" onClick={() => setView('withdraw')}>
          <ArrowUpFromLine className="h-4 w-4" /> Withdraw
        </Button>
      </div>

      {/* Saved Wallets */}
      <div className="rounded-xl border-2 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-black">Saved Wallets</h2>
          <Dialog open={addWalletOpen} onOpenChange={setAddWalletOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1 text-xs h-8 border-2 rounded-lg font-bold">
                <Plus className="h-3.5 w-3.5" /> Add Wallet
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-display">Add New Wallet</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label>Wallet Label</Label>
                  <Input placeholder="e.g. My BTC Wallet" value={newWalletLabel} onChange={e => setNewWalletLabel(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Cryptocurrency</Label>
                  <Select value={newWalletCrypto} onValueChange={setNewWalletCrypto}>
                    <SelectTrigger><SelectValue placeholder="Select crypto" /></SelectTrigger>
                    <SelectContent>
                      {getCryptoOptions(walletAddresses).map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          <span className="flex items-center gap-2"><span>{c.icon}</span> {c.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Wallet Address</Label>
                  <Input placeholder="Enter wallet address" value={newWalletAddress} onChange={e => setNewWalletAddress(e.target.value)} className="font-mono text-xs" />
                </div>
                <Button onClick={handleAddWallet} className="w-full">Save Wallet</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        {savedWallets.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">No saved wallets yet.</p>
        ) : (
          <div className="space-y-2">
            {savedWallets.map(w => {
              const crypto = getCryptoOptions(walletAddresses).find(c => c.id === w.crypto);
              return (
                <div key={w.id} className="flex items-center justify-between p-2.5 rounded-lg border-2 bg-muted/20">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">{crypto?.icon ?? '?'}</span>
                    <div>
                      <p className="text-xs font-bold">{w.label}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{w.address}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteWallet(w.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transaction History */}
      <div className="rounded-xl border-2 p-4">
        <h2 className="font-display text-sm font-black mb-3">Transaction History</h2>
        {(() => {
          const userTxs = transactions;
          return userTxs.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No transactions yet.</p>
          ) : (
            <div className="space-y-2">
              {userTxs.map(tx => {
                const statusInfo = statusConfig[tx.status] || statusConfig.pending;
                const StatusIcon = statusInfo.icon;
                return (
                  <div key={tx.id} className="flex items-center justify-between py-2.5 border-b last:border-0">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${tx.type === 'deposit' ? 'bg-primary/10' : 'bg-accent/10'}`}>
                        {tx.type === 'deposit' ? <ArrowDownToLine className="h-3.5 w-3.5 text-primary" /> : <ArrowUpFromLine className="h-3.5 w-3.5 text-accent" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold capitalize">{tx.type}</p>
                        <p className="text-[10px] text-muted-foreground">{tx.crypto} · {tx.date}</p>
                        {tx.tracking && <p className="text-[9px] text-primary">{tx.tracking}</p>}
                      </div>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <div>
                        <p className="text-xs font-black font-display">{tx.type === 'deposit' ? '+' : '-'}${tx.amount < 1 ? tx.amount : tx.amount.toLocaleString()}</p>
                        <p className="text-[9px] text-muted-foreground font-mono">{tx.txHash}</p>
                      </div>
                      <Badge variant="outline" className={`text-[9px] gap-0.5 ${statusInfo.color}`}>
                        <StatusIcon className="h-2.5 w-2.5" /> {statusInfo.label}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
