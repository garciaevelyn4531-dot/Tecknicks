import { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CalendarCheck, RotateCcw, Gift } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { PENDING_PRODUCT_UPDATED_EVENT, SUBMISSIONS_UPDATED_EVENT } from '@/lib/submissionEvents';
import {
  getCheckInConfig, getSpinConfig, getMagicBoxConfig, canClaimEvent,
} from '@/lib/eventSettingsStore';

type EventType = 'checkin' | 'spin' | 'magic_box';

/**
 * Notify the popup that submission count changed (e.g. after a successful task submit)
 * so it can re-evaluate position-gated events.
 */
export function notifyTaskSubmittedForEvents() {
  window.dispatchEvent(new CustomEvent('dm-task-submitted-for-events'));
}

interface PendingEvent {
  type: EventType;
  title: string;
  description: string;
  buttonLabel: string;
  Icon: typeof CalendarCheck;
}

/**
 * Notify the popup that an event was just claimed so it can hide instantly.
 * Called from DailyEvents page after a successful claim.
 */
export function notifyEventClaimed(eventType: EventType) {
  window.dispatchEvent(new CustomEvent('dm-event-claimed', { detail: { eventType } }));
}

/**
 * Persistent Events & Rewards popup.
 * Re-appears on every dashboard route change for any assigned event the user
 * has not yet claimed (within its claim interval). Disappears instantly once
 * the event is claimed on /dashboard/daily-events.
 */
export default function EventRewardPopup() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState<PendingEvent | null>(null);

  const evaluate = useCallback(async () => {
    if (!user) { setPending(null); return; }
    // Don't pop while the user is on the claim page itself
    if (location.pathname.startsWith('/dashboard/daily-events')) {
      setPending(null);
      return;
    }

    const { data: assignments } = await supabase
      .from('event_assignments')
      .select('event_type, event_position')
      .eq('user_id', user.id);

    if (!assignments || assignments.length === 0) {
      setPending(null);
      return;
    }

    // Fetch the user's current position. If a product has already been moved
    // to pending because of a reward gate, that pending product is the exact
    // position that must keep triggering the popup until the reward is claimed.
    const [{ count: submittedCount }, { data: pendingProduct }] = await Promise.all([
      supabase
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
      supabase
        .from('pending_products')
        .select('product_index')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);
    const nextPosition = (submittedCount ?? 0) + 1;
    const activePosition = pendingProduct?.product_index !== undefined && pendingProduct?.product_index !== null
      ? Number(pendingProduct.product_index) + 1
      : nextPosition;

    // Build a map of assigned event_type -> event_position (may be null).
    const positionByType = new Map<EventType, number | null>();
    for (const a of assignments as any[]) {
      positionByType.set(a.event_type as EventType, a.event_position ?? null);
    }

    // Check each event type in priority order: check-in, spin, magic box
    const order: EventType[] = ['checkin', 'spin', 'magic_box'];
    for (const type of order) {
      if (!positionByType.has(type)) continue;
      const position = positionByType.get(type) ?? null;

      // Position gating: if admin set a specific position, only show the popup
      // when the user has reached (i.e. is about to submit) that exact position.
      // If position is null, behave as before (always show when claimable).
      if (position !== null && activePosition !== position) continue;

      // Verify the event is enabled and the user can still claim it
      let enabled = false;
      let intervalHours = 24;
      if (type === 'checkin') {
        const cfg = await getCheckInConfig();
        enabled = cfg.enabled;
        intervalHours = cfg.intervalHours;
      } else if (type === 'spin') {
        const cfg = await getSpinConfig();
        enabled = cfg.enabled;
      } else {
        const cfg = await getMagicBoxConfig();
        enabled = cfg.enabled;
      }
      if (!enabled) continue;

      const claimable = await canClaimEvent(user.id, type, intervalHours);
      if (!claimable) continue;

      if (type === 'checkin') {
        setPending({
          type,
          title: 'Daily Check-In Available!',
          description: 'Your daily check-in bonus is ready. Claim it now to add it to your balance.',
          buttonLabel: 'Claim Check-In Bonus',
          Icon: CalendarCheck,
        });
      } else if (type === 'spin') {
        setPending({
          type,
          title: 'You just won a lottery ticket!',
          description: 'Spin & Win is unlocked for you. Try your luck now!',
          buttonLabel: 'Try Your Luck Now',
          Icon: RotateCcw,
        });
      } else {
        setPending({
          type,
          title: 'You just won a lottery ticket!',
          description: 'A Magic Box is waiting for you. Try your luck now!',
          buttonLabel: 'Try Your Luck Now',
          Icon: Gift,
        });
      }
      return;
    }

    setPending(null);
  }, [user, location.pathname]);

  // Re-evaluate on route change
  useEffect(() => {
    void evaluate();
  }, [evaluate]);

  // Listen for explicit claim events to hide instantly + re-evaluate for next pending
  useEffect(() => {
    const onClaimed = () => { void evaluate(); };
    const onAssignmentsChanged = () => { void evaluate(); };
    const onTaskSubmitted = () => { void evaluate(); };
    const onSubmissionStoreChanged = () => { void evaluate(); };
    const onPendingProductChanged = () => { void evaluate(); };
    window.addEventListener('dm-event-claimed', onClaimed);
    window.addEventListener('dm-event-assignments-changed', onAssignmentsChanged);
    window.addEventListener('dm-task-submitted-for-events', onTaskSubmitted);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, onSubmissionStoreChanged);
    window.addEventListener(PENDING_PRODUCT_UPDATED_EVENT, onPendingProductChanged);
    return () => {
      window.removeEventListener('dm-event-claimed', onClaimed);
      window.removeEventListener('dm-event-assignments-changed', onAssignmentsChanged);
      window.removeEventListener('dm-task-submitted-for-events', onTaskSubmitted);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, onSubmissionStoreChanged);
      window.removeEventListener(PENDING_PRODUCT_UPDATED_EVENT, onPendingProductChanged);
    };
  }, [evaluate]);

  // Realtime: react to assignment, claim, and submission changes for this user
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`event-popup-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_assignments',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'event_claims',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'submissions',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'pending_products',
        filter: `user_id=eq.${user.id}`,
      }, () => { void evaluate(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user, evaluate]);

  if (!user || !pending) return null;

  const { Icon } = pending;

  const goClaim = () => {
    setPending(null);
    navigate('/dashboard/daily-events');
  };

  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(open) => {
        // Closing without claiming just hides for now; re-appears on next navigation.
        if (!open) setPending(null);
      }}
    >
      <DialogContent className="sm:max-w-md text-center">
        <DialogHeader className="items-center">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-2">
            <Icon className="h-8 w-8 text-primary" />
          </div>
          <DialogTitle className="text-xl font-bold">{pending.title}</DialogTitle>
          <DialogDescription className="text-base mt-2">
            {pending.description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-center">
          <Button onClick={goClaim} className="px-8 font-bold gap-2">
            <Icon className="h-4 w-4" /> {pending.buttonLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
