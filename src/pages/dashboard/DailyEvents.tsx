import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { CalendarCheck, RotateCcw, Gift, Loader2, Lock, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  getCheckInConfig, getSpinConfig, getMagicBoxConfig,
  canClaimEvent, recordClaim, creditUserBalance, getSpinAssignment,
  type CheckInConfig, type SpinConfig, type MagicBoxConfig, type SpinAssignment
} from '@/lib/eventSettingsStore';
import { clearPendingBonus } from '@/components/BonusPopup';
import { notifyEventClaimed } from '@/components/EventRewardPopup';

export default function DailyEvents() {
  const { user, refreshProfile } = useAuth();
  const [checkin, setCheckin] = useState<CheckInConfig | null>(null);
  const [spin, setSpin] = useState<SpinConfig | null>(null);
  const [magicBox, setMagicBox] = useState<MagicBoxConfig | null>(null);
  const [assignedEvents, setAssignedEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    if (!user) return;

    const [c, s, m, assignRes] = await Promise.all([
      getCheckInConfig(),
      getSpinConfig(),
      getMagicBoxConfig(),
      supabase.from('event_assignments').select('event_type').eq('user_id', user.id),
    ]);

    if (assignRes.error) {
      console.error('Failed to load event assignments:', assignRes.error);
    }

    setCheckin(c);
    setSpin(s);
    setMagicBox(m);
    setAssignedEvents(Array.from(new Set((assignRes.data || []).map((a: any) => a.event_type))));
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!user) return;

    const refreshEvents = () => {
      if (document.visibilityState === 'visible') {
        void loadEvents();
      }
    };

    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadEvents();
      }
    }, 3000);

    const channel = supabase
      .channel(`daily-events-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => {
        void loadEvents();
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'platform_settings',
      }, (payload: any) => {
        const changedKey = payload?.new?.key ?? payload?.old?.key;
        if (['checkin_config', 'spin_config', 'magic_box_config'].includes(changedKey)) {
          void loadEvents();
        }
      })
      .subscribe();

    window.addEventListener('focus', refreshEvents);
    document.addEventListener('visibilitychange', refreshEvents);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('focus', refreshEvents);
      document.removeEventListener('visibilitychange', refreshEvents);
      void supabase.removeChannel(channel);
    };
  }, [user, loadEvents]);

  if (loading || !user || !checkin || !spin || !magicBox) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const hasAnyEnabled = checkin.enabled || spin.enabled || magicBox.enabled;

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Sparkles className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Daily Events</h1>
          <p className="text-muted-foreground text-sm">Check in, spin the wheel, and open mystery boxes</p>
        </div>
      </div>

      {!hasAnyEnabled ? (
        <div className="text-center py-16 rounded-xl border bg-card">
          <Sparkles className="h-12 w-12 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground">No events available at the moment.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {checkin.enabled && (
            <CheckInCard config={checkin} userId={user.id} onClaim={refreshProfile} assigned={assignedEvents.includes('checkin')} />
          )}
          {spin.enabled && (
            <SpinCard config={spin} userId={user.id} onClaim={refreshProfile} assigned={assignedEvents.includes('spin')} />
          )}
          {magicBox.enabled && (
            <MagicBoxCard config={magicBox} userId={user.id} onClaim={refreshProfile} assigned={assignedEvents.includes('magic_box')} />
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Check-In Card ─── */
function CheckInCard({ config, userId, onClaim, assigned }: { config: CheckInConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [claiming, setClaiming] = useState(false);

  const handleClaim = async () => {
    if (!assigned) { toast.error('This event has not been assigned to you yet.'); return; }
    setClaiming(true);
    const canClaim = await canClaimEvent(userId, 'checkin', config.intervalHours);
    if (!canClaim) { toast.error('You already checked in! Come back later.'); setClaiming(false); return; }
    await recordClaim(userId, 'checkin', config.reward);
    await creditUserBalance(userId, config.reward);
    clearPendingBonus(userId);
    notifyEventClaimed('checkin');
    toast.success(`Check-in bonus: +$${config.reward.toFixed(2)}!`);
    onClaim();
    setClaiming(false);
  };

  return (
    <button
      onClick={handleClaim}
      disabled={claiming || !assigned}
      className={`relative flex flex-col items-center gap-3 p-6 rounded-xl border-2 transition-all ${
        assigned ? 'bg-green-500/10 border-green-500/20 hover:bg-green-500/20 hover:scale-[1.02]' : 'bg-muted/30 border-muted opacity-60'
      }`}
    >
      {!assigned && <Lock className="absolute top-2 right-2 h-4 w-4 text-muted-foreground" />}
      {claiming ? <Loader2 className="h-10 w-10 text-green-500 animate-spin" /> : <CalendarCheck className="h-10 w-10 text-green-500" />}
      <span className="text-sm font-bold text-green-600">Check In</span>
      <span className="text-xs text-muted-foreground">{assigned ? `Reward: +$${config.reward}` : '🔒 Locked'}</span>
    </button>
  );
}

/* ─── Spin Card ─── */
function SpinCard({ config, userId, onClaim, assigned }: { config: SpinConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!assigned) { toast.error('This event has not been assigned to you yet.'); return; }
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleClick}
        disabled={!assigned}
        className={`relative flex flex-col items-center gap-3 p-6 rounded-xl border-2 transition-all ${
          assigned ? 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20 hover:scale-[1.02]' : 'bg-muted/30 border-muted opacity-60'
        }`}
      >
        {!assigned && <Lock className="absolute top-2 right-2 h-4 w-4 text-muted-foreground" />}
        <RotateCcw className="h-10 w-10 text-amber-500" />
        <span className="text-sm font-bold text-amber-600">Spin & Win</span>
        <span className="text-xs text-muted-foreground">{assigned ? 'Win prizes' : '🔒 Locked'}</span>
      </button>
      <SpinWheelDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}

/* ─── Magic Box Card ─── */
function MagicBoxCard({ config, userId, onClaim, assigned }: { config: MagicBoxConfig; userId: string; onClaim: () => void; assigned: boolean }) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!assigned) { toast.error('This event has not been assigned to you yet.'); return; }
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleClick}
        disabled={!assigned}
        className={`relative flex flex-col items-center gap-3 p-6 rounded-xl border-2 transition-all ${
          assigned ? 'bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20 hover:scale-[1.02]' : 'bg-muted/30 border-muted opacity-60'
        }`}
      >
        {!assigned && <Lock className="absolute top-2 right-2 h-4 w-4 text-muted-foreground" />}
        <Gift className="h-10 w-10 text-purple-500" />
        <span className="text-sm font-bold text-purple-600">Magic Box</span>
        <span className="text-xs text-muted-foreground">{assigned ? 'Open box' : '🔒 Locked'}</span>
      </button>
      <MagicBoxDialog open={open} onOpenChange={setOpen} config={config} userId={userId} onClaim={onClaim} />
    </>
  );
}

/* ─── Spin Wheel Dialog ─── */
function SpinWheelDialog({ open, onOpenChange, config, userId, onClaim }: {
  open: boolean; onOpenChange: (v: boolean) => void; config: SpinConfig; userId: string; onClaim: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ label: string; amount: number } | null>(null);
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const [assignment, setAssignment] = useState<SpinAssignment | null>(null);
  const [allSpinsDone, setAllSpinsDone] = useState(false);
  const rotationRef = useRef(0);
  const segments = config.segments;

  // Load latest spin assignment whenever the dialog opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadAssignment = async () => {
      const a = await getSpinAssignment(userId);
      if (cancelled) return;
      setAssignment(a);
      setAllSpinsDone(a !== null && a.spinsRemaining <= 0);
      setResult(null);
      setRevealedIndex(null);
    };
    void loadAssignment();

    const refreshAssignment = () => { void loadAssignment(); };
    const pollId = window.setInterval(refreshAssignment, 2000);
    const channel = supabase
      .channel(`spin-wheel-assignment-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${userId}`,
      }, refreshAssignment)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_claims',
        filter: `user_id=eq.${userId}`,
      }, refreshAssignment)
      .subscribe();

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      void supabase.removeChannel(channel);
    };
  }, [open, userId]);

  const drawWheel = useCallback((rotation: number, opts?: { revealOnly?: number | null; revealAll?: boolean }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;
    const segAngle = (2 * Math.PI) / segments.length;
    const revealAll = opts?.revealAll ?? false;
    const revealOnly = opts?.revealOnly ?? null;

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

      // Only show label if revealing all (after all spins done) OR this segment is the pointed result
      const showLabel = revealAll || revealOnly === i;
      if (showLabel) {
        ctx.save();
        ctx.rotate(startAngle + segAngle / 2);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(seg.label, radius * 0.6, 5);
        ctx.restore();
      } else {
        // Hidden segment: show a question mark
        ctx.save();
        ctx.rotate(startAngle + segAngle / 2);
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('?', radius * 0.6, 8);
        ctx.restore();
      }
    });

    ctx.restore();

    // Pointer
    ctx.beginPath();
    ctx.moveTo(center + radius + 5, center);
    ctx.lineTo(center + radius - 15, center - 10);
    ctx.lineTo(center + radius - 15, center + 10);
    ctx.closePath();
    ctx.fillStyle = '#1f2937';
    ctx.fill();
  }, [segments]);

  // Redraw whenever reveal state changes
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      drawWheel(rotationRef.current, { revealOnly: revealedIndex, revealAll: allSpinsDone });
    }, 50);
    return () => clearTimeout(t);
  }, [open, drawWheel, revealedIndex, allSpinsDone]);

  // Pick a target segment matching admin's set outcome
  const pickTargetSegment = (outcome: 'win' | 'lose'): number => {
    const winIndices = segments.map((s, i) => ({ s, i })).filter(({ s }) => s.amount > 0).map(({ i }) => i);
    const loseIndices = segments.map((s, i) => ({ s, i })).filter(({ s }) => s.amount <= 0).map(({ i }) => i);
    const pool = outcome === 'win' ? winIndices : loseIndices;
    if (pool.length === 0) {
      // Fallback to any segment
      return Math.floor(Math.random() * segments.length);
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const handleSpin = async () => {
    if (!assignment) {
      toast.error('Spin not assigned to you yet.');
      return;
    }
    if (assignment.spinsRemaining <= 0) {
      toast.error('You have used all your spins.');
      setAllSpinsDone(true);
      return;
    }

    setSpinning(true);
    setResult(null);
    setRevealedIndex(null);

    const winIdx = pickTargetSegment(assignment.spinOutcome);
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
      drawWheel(currentRotation, { revealOnly: null, revealAll: false });

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        rotationRef.current = currentRotation;
        const won = segments[winIdx];
        setResult(won);
        setRevealedIndex(winIdx);
        setSpinning(false);

        // Refresh wheel showing only the pointed segment
        drawWheel(currentRotation, { revealOnly: winIdx, revealAll: false });

        recordClaim(userId, 'spin', won.amount);
        notifyEventClaimed('spin');
        if (won.amount > 0) {
          creditUserBalance(userId, won.amount);
          toast.success(`🎉 You won ${won.label}!`);
        } else {
          toast.error('Better luck next time!');
        }

        // Update remaining spins locally
        const newRemaining = Math.max(0, assignment.spinsRemaining - 1);
        const newAssignment: SpinAssignment = {
          ...assignment,
          spinsUsed: assignment.spinsUsed + 1,
          spinsRemaining: newRemaining,
        };
        setAssignment(newAssignment);

        if (newRemaining <= 0) {
          // All spins used → reveal everything
          setTimeout(() => {
            setAllSpinsDone(true);
            drawWheel(currentRotation, { revealOnly: null, revealAll: true });
          }, 800);
        }

        onClaim();
      }
    };
    requestAnimationFrame(animate);
  };

  const remaining = assignment?.spinsRemaining ?? 0;
  const total = assignment?.spinCount ?? 0;
  const used = assignment?.spinsUsed ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] rounded-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-center">🎰 Spin & Win</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <canvas
            ref={canvasRef}
            width={260}
            height={260}
            onClick={() => {
              if (!spinning && assignment && remaining > 0) void handleSpin();
            }}
            className={`rounded-full ${!spinning && assignment && remaining > 0 ? 'cursor-pointer' : 'cursor-default'}`}
            title={remaining > 0 ? 'Tap to spin' : undefined}
          />

          {assignment && (
            <p className="text-xs text-muted-foreground">
              Spins used: <span className="font-bold text-foreground">{used}</span> / {total}
            </p>
          )}

          {result && (
            <div className={`text-center font-bold text-lg ${result.amount > 0 ? 'text-green-500' : 'text-destructive'}`}>
              {result.amount > 0 ? `🎉 Congratulations! You won ${result.label}!` : '😢 Better luck next time!'}
            </div>
          )}

          <Button
            onClick={() => {
              if (spinning) return;
              if (!assignment || remaining <= 0) {
                toast.error('No spins available');
                return;
              }
              void handleSpin();
            }}
            disabled={spinning}
            size="lg"
            className="w-full font-bold text-base bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {spinning ? (
              <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Spinning...</>
            ) : remaining > 0 ? (
              <>🎰 SPIN THE WHEEL</>
            ) : (
              <>No Spins Available</>
            )}
          </Button>

          {allSpinsDone && (
            <p className="text-xs text-center text-muted-foreground">All spins used. Here's what was on the wheel.</p>
          )}

          {((assignment && remaining <= 0) || allSpinsDone) && (
            <Button onClick={() => onOpenChange(false)} variant="outline" className="w-full">Close</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Magic Box Dialog ─── */
function MagicBoxDialog({ open, onOpenChange, config, userId, onClaim }: {
  open: boolean; onOpenChange: (v: boolean) => void; config: MagicBoxConfig; userId: string; onClaim: () => void;
}) {
  const [revealing, setRevealing] = useState(false);
  const [revealedIdx, setRevealedIdx] = useState<number | null>(null);
  const [wonTier, setWonTier] = useState<typeof config.tiers[0] | null>(null);

  const handleOpen = async (idx: number) => {
    const canClaim = await canClaimEvent(userId, 'magic_box', 24);
    if (!canClaim) { toast.error('You already opened a box today! Come back tomorrow.'); return; }

    setRevealing(true);
    setRevealedIdx(idx);

    const winIdx = Math.floor(Math.random() * config.tiers.length);
    const tier = config.tiers[winIdx];

    await new Promise(r => setTimeout(r, 1500));
    setWonTier(tier);
    setRevealing(false);

    await recordClaim(userId, 'magic_box', tier.amount);
    await creditUserBalance(userId, tier.amount);
    notifyEventClaimed('magic_box');
    toast.success(`${tier.icon} You won ${tier.name}: +$${tier.amount.toFixed(2)}!`);
    onClaim();
  };

  const handleClose = () => {
    onOpenChange(false);
    setTimeout(() => { setRevealedIdx(null); setWonTier(null); }, 300);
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
