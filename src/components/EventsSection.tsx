import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { CalendarCheck, RotateCcw, Gift, Loader2, Lock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, getSpinConfig, getMagicBoxConfig,
  canClaimEvent, recordClaim, creditUserBalance,
  type CheckInConfig, type SpinConfig, type MagicBoxConfig
} from '@/lib/eventSettingsStore';

export default function EventsSection() {
  const { user, refreshProfile } = useAuth();
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [magicBox, setMagicBox] = useState<MagicBoxConfig | null>(null);
  const [assignedEvents, setAssignedEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      getCheckInConfig(),
      getSpinConfig(),
      getMagicBoxConfig(),
      supabase.from('event_assignments').select('event_type').eq('user_id', user.id),
    ]).then(([c, s, m, assignRes]) => {
      setCheckin(c);
      setSpin(s);
      setMagicBox(m);
      setAssignedEvents((assignRes.data || []).map((a: any) => a.event_type));
      setLoading(false);
    });
  }, [user]);

  if (loading || !user || !checkin || !spin || !magicBox) return null;

  const hasAnyEnabled = checkin.enabled || spin.enabled || magicBox.enabled;

  return (
    <Card className="border-2 rounded-xl">
      <CardContent className="p-4 space-y-3">
        <h3 className="font-display font-bold text-sm">Daily Events</h3>
        {!hasAnyEnabled ? (
          <p className="text-xs text-muted-foreground text-center py-3">No events available at the moment.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {checkin.enabled && (
              <CheckInButton
                config={checkin}
                userId={user.id}
                onClaim={refreshProfile}
                assigned={assignedEvents.includes('checkin')}
              />
            )}
            {spin.enabled && (
              <SpinButton
                config={spin}
                userId={user.id}
                onClaim={refreshProfile}
                assigned={assignedEvents.includes('spin')}
              />
            )}
            {magicBox.enabled && (
              <MagicBoxButton
                config={magicBox}
                userId={user.id}
                onClaim={refreshProfile}
                assigned={assignedEvents.includes('magic_box')}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CheckInButton({ config, userId, onClaim, assigned }: { config: CheckInConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [claiming, setClaiming] = useState(false);

  const handleClaim = async () => {
    if (!assigned) {
      toast.error('This event has not been assigned to you yet.');
      return;
    }
    setClaiming(true);
    const canClaim = await canClaimEvent(userId, 'checkin', config.intervalHours);
    if (!canClaim) {
      toast.error('You already checked in! Come back later.');
      setClaiming(false);
      return;
    }
    await recordClaim(userId, 'checkin', config.reward);
    await creditUserBalance(userId, config.reward);
    toast.success(`Check-in bonus: +$${config.reward.toFixed(2)}!`);
    onClaim();
    setClaiming(false);
  };

  return (
    <button onClick={handleClaim} disabled={claiming || !assigned} className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-colors ${assigned ? 'bg-green-500/10 border-green-500/20 hover:bg-green-500/20' : 'bg-muted/30 border-muted opacity-60'}`}>
      {!assigned && <Lock className="absolute top-1 right-1 h-3 w-3 text-muted-foreground" />}
      {claiming ? <Loader2 className="h-6 w-6 text-green-500 animate-spin" /> : <CalendarCheck className="h-6 w-6 text-green-500" />}
      <span className="text-[10px] font-bold text-green-600">Check In</span>
      <span className="text-[9px] text-muted-foreground">{assigned ? `+$${config.reward}` : 'Locked'}</span>
    </button>
  );
}

function SpinButton({ config, userId, onClaim, assigned }: { config: SpinConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!assigned) {
      toast.error('This event has not been assigned to you yet.');
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button onClick={handleClick} disabled={!assigned} className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-colors ${assigned ? 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20' : 'bg-muted/30 border-muted opacity-60'}`}>
        {!assigned && <Lock className="absolute top-1 right-1 h-3 w-3 text-muted-foreground" />}
        <RotateCcw className="h-6 w-6 text-amber-500" />
        <span className="text-[10px] font-bold text-amber-600">Spin</span>
        <span className="text-[9px] text-muted-foreground">{assigned ? 'Win prizes' : 'Locked'}</span>
      </button>
      <SpinWheelDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}

function MagicBoxButton({ config, userId, onClaim, assigned }: { config: MagicBoxConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!assigned) {
      toast.error('This event has not been assigned to you yet.');
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button onClick={handleClick} disabled={!assigned} className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-colors ${assigned ? 'bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20' : 'bg-muted/30 border-muted opacity-60'}`}>
        {!assigned && <Lock className="absolute top-1 right-1 h-3 w-3 text-muted-foreground" />}
        <Gift className="h-6 w-6 text-purple-500" />
        <span className="text-[10px] font-bold text-purple-600">Magic Box</span>
        <span className="text-[9px] text-muted-foreground">{assigned ? 'Open box' : 'Locked'}</span>
      </button>
      <MagicBoxDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}

// ─── Spin Wheel Dialog ───
function SpinWheelDialog({ open, onOpenChange, config, userId, onClaim }: {
  open: boolean; onOpenChange: (v: boolean) => void; config: SpinConfig; userId: string; onClaim: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ label: string; amount: number } | null>(null);
  const rotationRef = useRef(0);
  const segments = config.segments;

  const drawWheel = useCallback((rotation: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;
    const segAngle = (2 * Math.PI) / segments.length;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(rotation);

    segments.forEach((seg, i) => {
      const startAngle = i * segAngle;
      const endAngle = startAngle + segAngle;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.rotate(startAngle + segAngle / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(seg.label, radius * 0.6, 5);
      ctx.restore();
    });

    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(center + radius + 5, center);
    ctx.lineTo(center + radius - 15, center - 10);
    ctx.lineTo(center + radius - 15, center + 10);
    ctx.closePath();
    ctx.fillStyle = '#1f2937';
    ctx.fill();
  }, [segments]);

  useEffect(() => {
    if (open) {
      setTimeout(() => drawWheel(0), 50);
    }
  }, [open, drawWheel]);

  const handleSpin = async () => {
    const canClaim = await canClaimEvent(userId, 'spin', 24);
    if (!canClaim) {
      toast.error('You already spun today! Come back tomorrow.');
      return;
    }

    setSpinning(true);
    setResult(null);

    const winIdx = Math.floor(Math.random() * segments.length);
    const segAngle = (2 * Math.PI) / segments.length;
    const targetRotation = rotationRef.current + (Math.PI * 10) + (2 * Math.PI - winIdx * segAngle - segAngle / 2);
    const startRotation = rotationRef.current;
    const duration = 4000;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentRotation = startRotation + (targetRotation - startRotation) * eased;
      drawWheel(currentRotation);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        rotationRef.current = currentRotation;
        const won = segments[winIdx];
        setResult(won);
        setSpinning(false);

        recordClaim(userId, 'spin', won.amount);
        if (won.amount > 0) {
          creditUserBalance(userId, won.amount);
          toast.success(`🎉 You won ${won.label}!`);
        } else {
          toast.error('Better luck next time!');
        }
        onClaim();
      }
    };
    requestAnimationFrame(animate);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] rounded-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-center">🎰 Spin & Win</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <canvas ref={canvasRef} width={260} height={260} className="rounded-full" />
          {result && (
            <div className={`text-center font-bold text-lg ${result.amount > 0 ? 'text-green-500' : 'text-destructive'}`}>
              {result.amount > 0 ? `🎉 Won ${result.label}!` : '😢 Try again tomorrow!'}
            </div>
          )}
          <Button onClick={handleSpin} disabled={spinning} className="w-full">
            {spinning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Spinning...</> : 'Spin the Wheel'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Magic Box Dialog ───
function MagicBoxDialog({ open, onOpenChange, config, userId, onClaim }: {
  open: boolean; onOpenChange: (v: boolean) => void; config: MagicBoxConfig; userId: string; onClaim: () => void;
}) {
  const [revealing, setRevealing] = useState(false);
  const [revealedIdx, setRevealedIdx] = useState<number | null>(null);
  const [wonTier, setWonTier] = useState<typeof config.tiers[0] | null>(null);

  const handleOpen = async (idx: number) => {
    const canClaim = await canClaimEvent(userId, 'magic_box', 24);
    if (!canClaim) {
      toast.error('You already opened a box today! Come back tomorrow.');
      return;
    }

    setRevealing(true);
    setRevealedIdx(idx);

    const winIdx = Math.floor(Math.random() * config.tiers.length);
    const tier = config.tiers[winIdx];

    await new Promise(r => setTimeout(r, 1500));
    setWonTier(tier);
    setRevealing(false);

    await recordClaim(userId, 'magic_box', tier.amount);
    await creditUserBalance(userId, tier.amount);
    toast.success(`${tier.icon} You won ${tier.name}: +$${tier.amount.toFixed(2)}!`);
    onClaim();
  };

  const handleClose = () => {
    onOpenChange(false);
    setTimeout(() => {
      setRevealedIdx(null);
      setWonTier(null);
    }, 300);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-[340px] rounded-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-center">🎁 Magic Box</DialogTitle>
        </DialogHeader>
        <p className="text-center text-sm text-muted-foreground">Pick a box to reveal your prize!</p>
        <div className="grid grid-cols-3 gap-3 py-4">
          {config.tiers.map((tier, idx) => {
            const isRevealed = revealedIdx === idx && wonTier;
            const isOther = revealedIdx !== null && revealedIdx !== idx;

            return (
              <button
                key={idx}
                onClick={() => handleOpen(idx)}
                disabled={revealing || revealedIdx !== null}
                className={`relative flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all duration-500 ${
                  isRevealed
                    ? 'border-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 scale-110 shadow-lg'
                    : isOther
                    ? 'opacity-40 border-muted'
                    : 'border-primary/20 bg-primary/5 hover:bg-primary/10 hover:scale-105'
                }`}
              >
                {isRevealed && wonTier ? (
                  <div className="animate-scale-in text-center">
                    <span className="text-3xl">{wonTier.icon}</span>
                    <p className="text-xs font-bold mt-1">{wonTier.name}</p>
                    <p className="text-sm font-black text-green-500">+${wonTier.amount.toFixed(2)}</p>
                  </div>
                ) : revealing && revealedIdx === idx ? (
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                ) : (
                  <>
                    <span className="text-3xl">🎁</span>
                    <span className="text-[10px] font-bold mt-1 text-muted-foreground">Box {idx + 1}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        {wonTier && (
          <div className="text-center">
            <Button onClick={handleClose} variant="outline" className="w-full">Close</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
