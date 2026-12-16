import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';

const bonusKey = (userId: string) => `dm_bonus_pending_${userId}`;
const seenKey = (userId: string) => `dm_bonus_seen_${userId}`;

export function getPendingBonusAmount(userId: string): number | null {
  if (!userId) return null;
  const raw = localStorage.getItem(bonusKey(userId));
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function clearPendingBonus(userId: string) {
  if (!userId) return;
  localStorage.removeItem(bonusKey(userId));
  window.dispatchEvent(new CustomEvent('dm-bonus-cleared', { detail: { userId } }));
}

/**
 * Welcome bonus popup.
 * Shows ONCE per login session. Closing it (X or outside click) dismisses
 * it permanently for the session — it never reappears on navigation.
 */
export default function BonusPopup() {
  const { user } = useAuth();
  const [amount, setAmount] = useState<number | null>(null);

  useEffect(() => {
    if (!user) {
      setAmount(null);
      return;
    }
    // Only show once per login session
    if (sessionStorage.getItem(seenKey(user.id))) {
      setAmount(null);
      return;
    }
    const pending = getPendingBonusAmount(user.id);
    if (pending !== null) {
      setAmount(pending);
      sessionStorage.setItem(seenKey(user.id), '1');
    }
  }, [user]);

  if (!user || amount === null) return null;

  return (
    <Dialog
      open={amount !== null}
      onOpenChange={(open) => {
        if (!open) setAmount(null);
      }}
    >
      <DialogContent className="sm:max-w-md text-center">
        <DialogHeader className="items-center">
          <div className="text-5xl mb-2">🎉</div>
          <DialogTitle className="text-xl font-bold">Congratulations!</DialogTitle>
          <DialogDescription className="text-base mt-2">
            Welcome! You have successfully registered and received a{' '}
            <span className="font-bold text-primary">${amount.toFixed(2)}</span> trial bonus.
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
