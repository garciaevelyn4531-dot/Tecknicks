import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { MEMBERSHIP_LIMITS, MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { toast } from 'sonner';
import { ArrowLeft, DollarSign, Wallet, Clock, Star, Heart, Eye, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { getCarouselProducts, loadCarouselProducts, subscribeCarouselProducts, type CarouselProduct } from '@/lib/contentStore';
import { addSubmission, loadUserSubmissions, getTodaySubmissions, getUserSubmissions, getPendingProduct, setPendingProduct, clearPendingProduct, fetchPendingProductFromDB, type PendingProduct } from '@/lib/submissionStore';
import { getUpgradeTarget, loadUpgradeTargets } from '@/lib/upgradeStore';
import { fetchProfile, holdFundsForTask, releaseOnHoldFundsToBalance, creditReferrerCloud, invalidateProfileCache, type ProfileData } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { supabase } from '@/integrations/supabase/client';
import { fetchUserTaskAssignment, upsertTaskAssignment, type TaskAssignmentRecord } from '@/lib/taskAssignmentStore';
import { getTaskResetBlocked, getTaskResetGateKey, primeTaskResetBlocked, setTaskResetBlocked } from '@/lib/taskResetGateStore';
import { getAvailableTaskGroups, getTaskGroupProducts, parseTaskGroup, pickRandomTaskGroup, type TaskWarehouseDays } from '@/lib/taskGroups';
import { generateWarehouseForLevelWithEdits, generateTrialWarehouseProducts, TRIAL_GROUP_NAME } from '@/pages/admin/ProductWarehouse';
import { getUnclaimedAssignedEvents } from '@/lib/eventSettingsStore';
import { loadTrialBonusAmount } from '@/lib/userStore';

// Required balance per membership level for auto-reset
const MEMBERSHIP_REQUIRED_BALANCE: Record<MembershipLevel, number> = {
  normal: 50,
  silver: 50,
  gold: 50,
  platinum: 50,
  diamond: 50,
};

const brandColors: Record<string, string> = {
  SHEIN: '0 0% 10%',
  Amazon: '33 100% 50%',
  Walmart: '210 80% 45%',
  Alibaba: '25 90% 52%',
  eBay: '0 72% 50%',
  Target: '0 72% 50%',
  Nike: '0 0% 15%',
  Zara: '0 0% 10%',
};

// The dedicated "Trial" warehouse group is auto-assigned only to new users
// who still hold the trial bonus (trial_bonus_cleared = false). After the
// trial is cleared it must never be auto-assigned again. Day 1 Group A on
// the Normal level is now a regular group like any other.
const TRIAL_GROUP = TRIAL_GROUP_NAME;
const TRIAL_MEMBERSHIP: MembershipLevel = 'normal';

function selectGroupForAssignment(
  availableGroups: string[],
  membership: MembershipLevel,
  trialCleared: boolean,
  excludeGroup?: string,
): string | null {
  if (availableGroups.length === 0) return null;

  if (membership === TRIAL_MEMBERSHIP && !trialCleared) {
    // Trial group lives outside availableGroups (it's its own warehouse).
    return TRIAL_GROUP;
  }

  const pool = availableGroups.filter(g => g !== TRIAL_GROUP);
  const source = pool.length > 0 ? pool : availableGroups;
  if (source.length === 0) return null;
  return pickRandomTaskGroup(source, excludeGroup);
}

async function fetchTrialCleared(userId: string): Promise<boolean> {
  try {
    const { data } = await supabase
      .from('profiles')
      .select('trial_bonus_cleared')
      .eq('user_id', userId)
      .maybeSingle();
    return Boolean((data as any)?.trial_bonus_cleared);
  } catch {
    return false;
  }
}

// Get warehouse products for the user's assigned group - loads edits from DB
async function getAssignedProductsFromAssignment(assignment: TaskAssignmentRecord | null, membership: MembershipLevel) {
  if (!assignment?.group) return { products: [], group: '', premiumProduct: null, isValid: false };

  // Trial group is loaded from its own dedicated warehouse, not the per-level
  // Day/Group warehouse.
  if (assignment.group === TRIAL_GROUP) {
    const products = await generateTrialWarehouseProducts();
    return {
      products,
      group: TRIAL_GROUP,
      premiumProduct: assignment.premiumProduct,
      isValid: products.length > 0,
    };
  }

  const warehouseDays = await generateWarehouseForLevelWithEdits(membership) as TaskWarehouseDays;
  const parsedGroup = parseTaskGroup(assignment.group);
  const normalizedGroup = parsedGroup?.normalized ?? assignment.group;
  const products = getTaskGroupProducts(warehouseDays, normalizedGroup) as any[];

  return {
    products: products && products.length > 0 ? products : [],
    group: normalizedGroup,
    premiumProduct: assignment.premiumProduct,
    isValid: products.length > 0,
  };
}

const levelConfig: Record<MembershipLevel, { count: number; commission: number }> = {
  // Commission is stored as a percentage: profit = cost × commission / 100.
  //   normal   0.5%   (30 × $60–$86)  → $9.00–$12.90
  //   silver   0.75%  (35 × $58–$75)  → $15.23–$19.69
  //   gold     1%     (40 × $63–$74)  → $25.20–$29.60
  //   platinum 1.5%   (45 × $52–$59)  → $35.10–$39.83
  //   diamond  2%     (50 × $45–$50)  → $45.00–$50.00
  normal: { count: 30, commission: 0.5 },
  silver: { count: 35, commission: 0.75 },
  gold: { count: 40, commission: 1 },
  platinum: { count: 45, commission: 1.5 },
  diamond: { count: 50, commission: 2 },
};




// Calculate per-product profit: profit = price × commission (literal multiplier).
function calculateProductProfit(
  membership: MembershipLevel,
  productIndex: number,
  _totalProducts: number,
  premiumProduct: any | null,
  _userId: string,
  _group: string,
  productPrice: number = 0,
): { regularProfit: number; premiumProfit: number; isPremiumPos: boolean } {
  const baseComm = levelConfig[membership].commission;

  // Trial group: profit = price × commission (commission 0.029, prices
  // clamped to $33–$37 by the warehouse → totals $28.71–$32.19, within $27–$32).
  // Trial group ignores any premium product assignment.
  const isTrialGroup = membership === TRIAL_MEMBERSHIP && _group === TRIAL_GROUP;
  if (isTrialGroup) {
    const trialComm = 2.86; // 2.86%
    return {
      regularProfit: +((productPrice * trialComm) / 100).toFixed(2),
      premiumProfit: 0,
      isPremiumPos: false,
    };
  }

  // Premium / Exclusive product profit (non-trial groups only):
  // profit = price × (baseCommission × 10). 10× multiplier rewards the
  // exclusive task position.
  const premiumProducts = Array.isArray(premiumProduct) ? premiumProduct : premiumProduct ? [premiumProduct] : [];
  const premiumPositions = new Set(premiumProducts.map((product) => (product.position || 1) - 1));
  let premiumTotalProfit = 0;
  if (premiumProducts.length > 0) {
    const premComm = baseComm * 10; // 10× the base commission percent
    premiumTotalProfit = premiumProducts.reduce((total, product) => {
      const productProfit = (product.amount * premComm) / 100;
      const secondProductProfit = product.price2 ? (product.price2 * premComm) / 100 : 0;
      return total + productProfit + secondProductProfit;
    }, 0);
    premiumTotalProfit = +premiumTotalProfit.toFixed(2);
  }

  const isPremiumPos = premiumPositions.has(productIndex);

  if (isPremiumPos) {
    return { regularProfit: 0, premiumProfit: premiumTotalProfit, isPremiumPos: true };
  }

  // Regular product profit = price × commission (literal multiplier).
  // Position arg kept for API compatibility but no longer required.
  void productIndex;
  return {
    regularProfit: +((productPrice * baseComm) / 100).toFixed(2),
    premiumProfit: 0,
    isPremiumPos: false,
  };
}

export default function TaskSubmission() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { balance: globalBalance, onHoldBalance: globalOnHold, todayEarnings: globalTodayEarnings, loaded: balanceLoaded, refreshBalance } = useBalance();
  const skipPendingOnCloseRef = useRef(false);
  const skipPendingRecoveryUntilRef = useRef(0);
  const submissionSyncInFlightRef = useRef(false);

  // Product submission dialog
  const [showProduct, setShowProduct] = useState(false);
  const [currentProductIndex, setCurrentProductIndex] = useState(0);
  const [userRating, setUserRating] = useState(0);
  const [userReview, setUserReview] = useState('');
  const [isSubmittingPending, setIsSubmittingPending] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

   // Snapshot of the product locked at dialog-open time so it never changes mid-submission
  const [lockedProduct, setLockedProduct] = useState<{
    name: string; image: string; cost: number; profit: number; commission: number;
    group: string; isPremium: boolean; productIndex: number;
    // For premium dual-product combos
    secondProduct?: { name: string; image: string; cost: number; profit: number };
  } | null>(null);

  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [dbAssignment, setDbAssignment] = useState<TaskAssignmentRecord | null>(null);
  const [assignmentLoaded, setAssignmentLoaded] = useState(false);
  const [resetBlocked, setResetBlocked] = useState<boolean | null>(null);

  // Force re-render when submissions change
  const [storageVersion, setStorageVersion] = useState(0);
  // DB-backed total submission count for the user
  const [dbSubmittedCount, setDbSubmittedCount] = useState<number | null>(null);
  const effectiveMembership = (cloudProfile?.membership ?? user?.membership ?? 'normal') as MembershipLevel;
  const [carouselProducts, setCarouselProducts] = useState<CarouselProduct[]>(() => getCarouselProducts(effectiveMembership));

  useEffect(() => {
    if (!user?.id) {
      setCarouselProducts([]);
      return;
    }

    let active = true;
    setCarouselProducts(getCarouselProducts(effectiveMembership));
    const unsubscribe = subscribeCarouselProducts(effectiveMembership, setCarouselProducts);
    loadCarouselProducts(effectiveMembership)
      .then(products => { if (active) setCarouselProducts(products); })
      .catch(error => console.error('Failed to load carousel products:', error));

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.id, effectiveMembership]);

  // Load total submission count from DB so it only resets when admin clears records or deletes the task
  const loadSubmissionCount = useCallback(async (userId: string) => {
    const { count, error } = await supabase
      .from('submissions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (error) { console.error('Failed to count submissions:', error); return null; }
    const c = count ?? 0;
    // Cap at membership limit so display never exceeds max
    const membershipCap = MEMBERSHIP_LIMITS[(cloudProfile?.membership ?? user?.membership ?? 'normal') as MembershipLevel];
    const capped = Math.min(c, membershipCap);
    setDbSubmittedCount(capped);
    return capped;
  }, []);

  const syncSubmissionState = useCallback(async () => {
    if (!user || submissionSyncInFlightRef.current) return;

    submissionSyncInFlightRef.current = true;
    try {
      await Promise.all([
        loadUserSubmissions(user.id),
        loadSubmissionCount(user.id),
        fetchPendingProductFromDB(user.id),
      ]);
      setStorageVersion(v => v + 1);
    } finally {
      submissionSyncInFlightRef.current = false;
    }
  }, [user, loadSubmissionCount]);

  const loadCloudProfile = useCallback(async (skipCache = false) => {
    if (!user) return null;
    const profile = await fetchProfile(user.id, skipCache);
    setCloudProfile(profile);
    return profile;
  }, [user]);

  const loadAssignment = useCallback(async () => {
    if (!user) return;
    const assignment = await fetchUserTaskAssignment(user.id);
    setDbAssignment(assignment);
    setAssignmentLoaded(true);
    return assignment;
  }, [user]);

  const loadResetGate = useCallback(async (forceRefresh = false) => {
    if (!user) return false;
    const blocked = await getTaskResetBlocked(user.id, forceRefresh);
    setResetBlocked(blocked);
    primeTaskResetBlocked(user.id, blocked);
    return blocked;
  }, [user]);

  // Auto-create task assignment only when user has no active assignment and admin has already cleared records
  const autoResetRef = useRef(false);
  const tryAutoReset = useCallback(async ({
    assignment,
    balance,
    membership,
    blocked,
  }: {
    assignment: TaskAssignmentRecord | null;
    balance: number;
    membership: MembershipLevel;
    blocked: boolean | null;
  }): Promise<TaskAssignmentRecord | null> => {
    if (!user || autoResetRef.current) return null;

    const membershipLimit = MEMBERSHIP_LIMITS[membership];
    const requiredBalance = MEMBERSHIP_REQUIRED_BALANCE[membership];

    // blocked===null means gate was never set (e.g. older accounts) — treat as unblocked
    if (balance < requiredBalance || blocked === true) return null;

    const submittedCount = getUserSubmissions(user.id).length;
    const warehouseDays = await generateWarehouseForLevelWithEdits(membership) as TaskWarehouseDays;
    const availableGroups = getAvailableTaskGroups(warehouseDays);
    const currentAssignmentProducts = assignment
      ? (assignment.group === TRIAL_GROUP
          ? await generateTrialWarehouseProducts()
          : getTaskGroupProducts(warehouseDays, assignment.group) as any[])
      : [];
    const shouldRepairEmptyAssignment = Boolean(assignment && submittedCount === 0 && currentAssignmentProducts.length === 0);

    // Trial users can be assigned even when normal groups have no products.
    const trialClearedEarly = await fetchTrialCleared(user.id);
    const trialEligible = membership === TRIAL_MEMBERSHIP && !trialClearedEarly;
    if (availableGroups.length === 0 && !trialEligible) return null;

    // Only auto-create when there is no assignment, or repair a broken 0/X assignment with no products.
    if (assignment && !shouldRepairEmptyAssignment) return assignment;

    autoResetRef.current = true;
    try {
      const trialCleared = trialClearedEarly;
      const randomGroup = selectGroupForAssignment(
        availableGroups,
        membership,
        trialCleared,
        shouldRepairEmptyAssignment ? assignment?.group : undefined,
      );
      if (!randomGroup) return null;

      const newAssignment = await upsertTaskAssignment({
        userId: user.id,
        userName: user.name || user.username,
        membership,
        maxSubmissions: membershipLimit,
        premiumTasks: 0,
        group: randomGroup,
        premiumProduct: null,
      });

      if (newAssignment) {
        await setTaskResetBlocked(user.id, false);
        primeTaskResetBlocked(user.id, false);
        setResetBlocked(false);
        setDbAssignment(newAssignment);
        const newProducts = randomGroup === TRIAL_GROUP
          ? await generateTrialWarehouseProducts()
          : (getTaskGroupProducts(warehouseDays, randomGroup) as any[]);
        setAssignedProducts(newProducts);
        setAssignedGroup(randomGroup);
        setPremiumProduct(newAssignment.premiumProduct ?? null);
        setCurrentProductIndex(0);
        await loadUserSubmissions(user.id);
        setStorageVersion(v => v + 1);
        // Silent assignment — no toast notification to user
      }
      return newAssignment;
    } finally {
      autoResetRef.current = false;
    }
  }, [user]);

  // Pre-load warehouse data on mount so handleStart doesn't wait for DB
  const warehousePreloaded = useRef(false);
  useEffect(() => {
    if (!user || warehousePreloaded.current) return;
    warehousePreloaded.current = true;
    generateWarehouseForLevelWithEdits(effectiveMembership).catch(() => {});
  }, [user, effectiveMembership]);

  useEffect(() => {
    if (!user) return;

    setAssignmentLoaded(false);
    setResetBlocked(null);

    void Promise.all([
      loadCloudProfile(),
      loadAssignment(),
      loadResetGate(true),
      loadUpgradeTargets(),
      loadUserSubmissions(user.id),
      loadSubmissionCount(user.id),
    ]).then(() => {
      setStorageVersion(v => v + 1);
    });
  }, [user, loadCloudProfile, loadAssignment, loadResetGate, loadSubmissionCount]);

  useEffect(() => {
    if (!user) return;

    const runSync = async () => {
      if (document.visibilityState !== 'visible') return;
      await syncSubmissionState();
    };

    void runSync();

    const intervalId = window.setInterval(() => {
      void runSync();
    }, 2000);

    const handleFocus = () => {
      void runSync();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, syncSubmissionState]);

  // Auto-reset: trigger whenever profile or assignment changes
  useEffect(() => {
    if (!user || !assignmentLoaded || resetBlocked === null) return;

    void tryAutoReset({
      assignment: dbAssignment,
      balance: cloudProfile?.balance ?? 0,
      membership: effectiveMembership,
      blocked: resetBlocked,
    });
  }, [user, assignmentLoaded, dbAssignment, cloudProfile?.balance, effectiveMembership, resetBlocked, tryAutoReset, storageVersion]);

  // Realtime subscription for profile balance changes, task assignment changes, and admin reset gate changes
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('task-balance-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` }, () => {
        loadCloudProfile();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignments', filter: `user_id=eq.${user.id}` }, (payload: any) => {
        // If deleted, clear assignment immediately
        if (payload.eventType === 'DELETE') {
          setDbAssignment(null);
          setAssignmentLoaded(true);
        } else {
          loadAssignment();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings', filter: `key=eq.${getTaskResetGateKey(user.id)}` }, (payload: any) => {
        const nextBlocked = Boolean((payload?.new?.value as { blocked?: boolean } | undefined)?.blocked);
        primeTaskResetBlocked(user.id, nextBlocked);
        setResetBlocked(nextBlocked);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'upgrade_targets', filter: `user_id=eq.${user.id}` }, () => {
        loadUpgradeTargets();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions', filter: `user_id=eq.${user.id}` }, async (payload: any) => {
        await syncSubmissionState();
        // If submissions were deleted (admin clear), also reload assignment
        if (payload.eventType === 'DELETE') {
          loadAssignment();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pending_products', filter: `user_id=eq.${user.id}` }, async () => {
        await syncSubmissionState();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, loadCloudProfile, loadAssignment, syncSubmissionState]);

  // Keep currentProductIndex in sync with DB submission count
  useEffect(() => {
    if (!user) return;
    // Use DB count if available, fallback to in-memory — capped at membership limit
    const memLimit = MEMBERSHIP_LIMITS[effectiveMembership];
    const count = Math.min(dbSubmittedCount ?? getUserSubmissions(user.id).length, memLimit);
    setCurrentProductIndex(count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageVersion, user?.id, dbSubmittedCount]);

  // Get assigned products for this user from DB assignment (async due to DB edits)
  const [assignedProducts, setAssignedProducts] = useState<any[]>([]);
  const [assignedGroup, setAssignedGroup] = useState('');
  const [premiumProduct, setPremiumProduct] = useState<any>(null);

  useEffect(() => {
    if (!user) {
      setAssignedProducts([]);
      setAssignedGroup('');
      setPremiumProduct(null);
      setDbSubmittedCount(0);
      return;
    }
    if (!dbAssignment) {
      setAssignedProducts([]);
      setAssignedGroup('');
      setPremiumProduct(null);
      return;
    }
    getAssignedProductsFromAssignment(dbAssignment, effectiveMembership).then(result => {
      setAssignedProducts(result.products);
      setAssignedGroup(result.group);
      setPremiumProduct(result.premiumProduct);
    });
    // Reload DB count when assignment changes
    loadSubmissionCount(user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, effectiveMembership, dbAssignment]);

  const userId = user?.id ?? '';

  const membershipLimit = MEMBERSHIP_LIMITS[effectiveMembership];
  const limit = Math.min(dbAssignment?.maxSubmissions ?? membershipLimit, membershipLimit);
  // Use DB-backed count as primary source, fallback to in-memory cache — always capped at limit
  const rawSubmitted = dbSubmittedCount ?? getUserSubmissions(userId).length;
  const submitted = Math.min(rawSubmitted, limit);
  const todaySubmissions = getTodaySubmissions(userId);
  // Today's earnings come from the database via the live balance context.
  const todayEarnings = balanceLoaded
    ? globalTodayEarnings
    : todaySubmissions.reduce((sum, s) => sum + s.profit, 0);

  // Live funds context is authoritative; fetched profile is first-paint fallback.
  const balance = balanceLoaded ? globalBalance : (cloudProfile?.balance ?? 0);
  const onHold = balanceLoaded ? globalOnHold : (cloudProfile?.on_hold_balance ?? 0);

  const currentProduct = assignedProducts[currentProductIndex] || null;
  const cost = currentProduct?.price ?? 0;

  // Profit = price × commission (literal multiplier).
  const profitCalc = calculateProductProfit(
    effectiveMembership, currentProductIndex, limit,
    premiumProduct, userId, dbAssignment?.group || '', cost
  );

  const commissionRate = levelConfig[effectiveMembership].commission;
  const isPremiumPosition = premiumProduct && (currentProductIndex + 1) === premiumProduct.position;
  const membershipBaseCommission = levelConfig[effectiveMembership].commission;
  const premiumCommissionRate = isPremiumPosition ? (membershipBaseCommission * 10) : commissionRate;
  const displayName = isPremiumPosition ? premiumProduct.name : (currentProduct?.name || 'Product');
  const displayCost = isPremiumPosition ? premiumProduct.amount : cost;
  const displayProfit = profitCalc.isPremiumPos ? profitCalc.premiumProfit : profitCalc.regularProfit;
  const displayImage = isPremiumPosition ? (premiumProduct.image || currentProduct?.image || '') : (currentProduct?.image || '');

  const pendingProduct = user ? getPendingProduct(userId) : null;

  const buildCurrentPendingSnapshot = useCallback((): PendingProduct | null => {
    if (!user || onHold <= 0) return null;

    const activeGroup = assignedGroup || dbAssignment?.group || '';
    const hasRecoverableProduct = !!currentProduct || !!(premiumProduct && isPremiumPosition);

    if (!activeGroup || !hasRecoverableProduct) return null;

    const isPremium = !!(premiumProduct && isPremiumPosition);
    // Premium products are treated as a single product (no combo).
    const secondProductData: PendingProduct['secondProduct'] = undefined;
    const taskCost = isPremium ? premiumProduct.amount : displayCost;
    const taskProfit = displayProfit;

    if (taskCost <= 0) return null;

    return {
      userId: user.id,
      productName: isPremium && premiumProduct ? premiumProduct.name : displayName,
      productImage: displayImage,
      cost: taskCost,
      commission: isPremium && premiumProduct ? premiumCommissionRate : commissionRate,
      profit: taskProfit,
      group: activeGroup,
      isPremium,
      productIndex: currentProductIndex,
      createdAt: new Date().toISOString(),
      secondProduct: secondProductData,
    };
  }, [
    user,
    onHold,
    assignedGroup,
    dbAssignment?.group,
    currentProduct,
    premiumProduct,
    isPremiumPosition,
    displayCost,
    displayProfit,
    displayName,
    displayImage,
    premiumCommissionRate,
    commissionRate,
    currentProductIndex,
  ]);

  // Check if user has any real task assignment from DB
  const hasAssignment = !!dbAssignment;

  useEffect(() => {
    if (!user || showProduct || isStarting || isSubmitting || pendingProduct) return;
    if (onHold <= 0 || Date.now() < skipPendingRecoveryUntilRef.current) return;

    const recoveredPending = buildCurrentPendingSnapshot();
    if (!recoveredPending) return;

    void setPendingProduct(recoveredPending).then(() => {
      setStorageVersion(v => v + 1);
    });
  }, [user, showProduct, isStarting, isSubmitting, pendingProduct, onHold, buildCurrentPendingSnapshot]);

  if (!user) return null;

  const handleStart = async () => {
    // Prevent double-clicks
    if (isStarting) return;
    setIsStarting(true);

    try {
    // Check if user has an upgrade target set by admin
    const upgradeTarget = getUpgradeTarget(user.id);
    if (upgradeTarget) {
      toast.error(`You must upgrade to ${MEMBERSHIP_LABELS[upgradeTarget.targetLevel]} before you can submit tasks. Go to Activities to upgrade.`, { duration: 6000 });
      return;
    }

    // ── FAST LOCAL CHECK FIRST ──
    const localPending = getPendingProduct(user.id);
    if (localPending) {
      toast.error('You have a pending product on hold. Please submit it from your Records page before starting a new task.', { duration: 6000 });
      return;
    }

    // ── PARALLEL DB CHECKS: fetch profile, pending product, assignment, reset gate all at once ──
    const [freshProfile, dbPending, latestAssignment, latestResetBlocked, latestSubmittedCount] = await Promise.all([
      fetchProfile(user.id),
      fetchPendingProductFromDB(user.id),
      dbAssignment ? Promise.resolve(dbAssignment) : loadAssignment(),
      resetBlocked !== null ? Promise.resolve(resetBlocked) : loadResetGate(true),
      loadSubmissionCount(user.id),
    ]);

    // ── SINGLE-PRODUCT ON-HOLD GUARD ──
    if (dbPending) {
      toast.error('You have a pending product on hold. Please submit it from your Records page before starting a new task.', { duration: 6000 });
      return;
    }
    if (freshProfile && freshProfile.on_hold_balance > 0) {
      toast.error('You already have funds on hold for a pending product. Please submit or resolve it from your Records page first.', { duration: 6000 });
      return;
    }
    // ── NEGATIVE BALANCE GUARD ──
    if (freshProfile && freshProfile.balance < 0) {
      const negativeAmount = Math.abs(freshProfile.balance);
      toast.error(`Your balance is -$${negativeAmount.toFixed(2)}. Please deposit funds to clear your negative balance before starting a new task.`, { duration: 8000 });
      return;
    }
    setCloudProfile(freshProfile);
    const latestProfile = freshProfile;

    setStorageVersion(v => v + 1);

    const liveMembership = (latestProfile?.membership ?? user.membership) as MembershipLevel;
    const liveBalance = Number(latestProfile?.balance ?? globalBalance);
    const liveLimit = Math.min(latestAssignment?.maxSubmissions ?? MEMBERSHIP_LIMITS[liveMembership], MEMBERSHIP_LIMITS[liveMembership]);
    let liveSubmitted = Math.min(latestSubmittedCount ?? getUserSubmissions(user.id).length, liveLimit);
    let liveAssignment = latestAssignment;

    // Use already-cached products if we have them for this assignment
    let liveAssignmentResult = (latestAssignment && assignedProducts.length > 0 && assignedGroup === latestAssignment.group)
      ? { products: assignedProducts, group: assignedGroup, premiumProduct: premiumProduct, isValid: true }
      : latestAssignment
        ? await getAssignedProductsFromAssignment(latestAssignment, liveMembership)
        : { products: [], group: '', premiumProduct: null, isValid: false };

    if (latestAssignment) {
      setAssignedProducts(liveAssignmentResult.products);
      setAssignedGroup(liveAssignmentResult.group);
      setPremiumProduct(liveAssignmentResult.premiumProduct);
      setCurrentProductIndex(liveSubmitted);
    }

    // Auto-reset path: no assignment but eligible
    if (!latestAssignment) {
      const requiredBalance = MEMBERSHIP_REQUIRED_BALANCE[liveMembership];
      if (liveBalance < requiredBalance) {
        toast.error('Insufficient funds, please add funds.', { duration: 6000 });
        return;
      } else {
        // If background auto-reset is running, wait for it then re-load
        if (autoResetRef.current) {
          for (let i = 0; i < 15; i++) {
            await new Promise(r => setTimeout(r, 200));
            if (!autoResetRef.current) break;
          }
          const bgAssignment = await loadAssignment();
          if (bgAssignment) {
            liveAssignment = bgAssignment;
            liveAssignmentResult = await getAssignedProductsFromAssignment(bgAssignment, liveMembership);
            liveSubmitted = (await loadSubmissionCount(user.id)) ?? getUserSubmissions(user.id).length;
            setAssignedProducts(liveAssignmentResult.products);
            setAssignedGroup(liveAssignmentResult.group);
            setPremiumProduct(liveAssignmentResult.premiumProduct);
            setCurrentProductIndex(liveSubmitted);
          } else {
            toast.error('Unable to load your task set right now. Please try again.', { duration: 5000 });
            return;
          }
        } else {
          const membershipLimitLocal = MEMBERSHIP_LIMITS[liveMembership];
          const warehouseDays = await generateWarehouseForLevelWithEdits(liveMembership) as TaskWarehouseDays;
          const availableGroups = getAvailableTaskGroups(warehouseDays);
          const trialClearedNow = await fetchTrialCleared(user.id);
          const trialEligibleNow = liveMembership === TRIAL_MEMBERSHIP && !trialClearedNow;
          if (availableGroups.length === 0 && !trialEligibleNow) {
            toast.error('No tasks available right now. Please contact customer support.', { duration: 5000 });
            return;
          }
          const randomGroup = selectGroupForAssignment(availableGroups, liveMembership, trialClearedNow);
          if (!randomGroup) {
            toast.error('Unable to assign tasks. Please try again.', { duration: 5000 });
            return;
          }
          const newAssignment = await upsertTaskAssignment({
            userId: user.id,
            userName: user.name || user.username,
            membership: liveMembership,
            maxSubmissions: membershipLimitLocal,
            premiumTasks: 0,
            group: randomGroup,
            premiumProduct: null,
          });
          if (!newAssignment) {
            toast.error('Unable to create task set. Please try again.', { duration: 5000 });
            return;
          }
          await setTaskResetBlocked(user.id, false);
          primeTaskResetBlocked(user.id, false);
          setResetBlocked(false);
          setDbAssignment(newAssignment);
          liveAssignment = newAssignment;
          const products = randomGroup === TRIAL_GROUP
            ? await generateTrialWarehouseProducts()
            : (getTaskGroupProducts(warehouseDays, randomGroup) as any[]);
          liveAssignmentResult = { products, group: randomGroup, premiumProduct: null, isValid: products.length > 0 };
          liveSubmitted = 0;
          setAssignedProducts(products);
          setAssignedGroup(randomGroup);
          setPremiumProduct(null);
          setCurrentProductIndex(0);
          // Silent assignment — no toast notification to user
        }
      }
    }

    // If all tasks completed, admin must clear records first
    if (liveSubmitted >= liveLimit) {
      toast.error(`All products completed! (${liveSubmitted}/${liveLimit}). Please contact admin to reset your records.`, { duration: 6000 });
      return;
    }

    // Repair broken assignment with empty products
    if (liveSubmitted === 0 && liveAssignmentResult.products.length === 0 && !latestResetBlocked && liveBalance >= MEMBERSHIP_REQUIRED_BALANCE[liveMembership]) {
      const repairedAssignment = await tryAutoReset({
        assignment: liveAssignment ?? null,
        balance: liveBalance,
        membership: liveMembership,
        blocked: false,
      });
      if (repairedAssignment) {
        liveAssignment = repairedAssignment;
        liveAssignmentResult = await getAssignedProductsFromAssignment(repairedAssignment, liveMembership);
        liveSubmitted = 0;
        setAssignedProducts(liveAssignmentResult.products);
        setAssignedGroup(liveAssignmentResult.group);
        setPremiumProduct(liveAssignmentResult.premiumProduct);
        setCurrentProductIndex(0);
      }
      if (liveAssignmentResult.products.length === 0) {
        toast.error('No tasks available right now. Please contact customer support for assistance.', { duration: 5000 });
        return;
      }
    }

    // Use local variables for product data
    const localProducts = liveAssignmentResult.products as any[];
    const localGroup = liveAssignmentResult.group;
    const localPremium = liveAssignmentResult.premiumProduct as any;
    const localProductIndex = liveSubmitted;
    const localProduct = localProducts[localProductIndex] || null;

    if (!localProduct && !(localPremium && (localProductIndex + 1) === localPremium.position)) {
      toast.error('No tasks available right now. Please contact customer support for assistance.', { duration: 5000 });
      return;
    }

    // ── EVENT/REWARD POSITION GATE ──
    // If admin assigned an event at this exact product position, force the user
    // to claim it before they can submit this product.
    try {
      const unclaimedEvents = await getUnclaimedAssignedEvents(user.id);
      const triggerPosition = localProductIndex + 1; // 1-based
      const gating = unclaimedEvents.find(ev => ev.position === triggerPosition);
      if (gating) {
        const gateProduct = localPremium && (localProductIndex + 1) === localPremium.position;
        const gateCost = gateProduct ? localPremium.amount : (localProduct?.price ?? 0);
        const gateProfitCalc = calculateProductProfit(
          liveMembership, localProductIndex, liveLimit,
          localPremium, user.id, localGroup, gateCost,
        );
        const gateBaseComm = levelConfig[liveMembership].commission;
        // Premium products render as a single product (no combo).
        const gateSecondProduct: { name: string; image: string; cost: number; profit: number } | undefined = undefined;

        await setPendingProduct({
          userId: user.id,
          productName: gateProduct ? localPremium.name : (localProduct?.name || 'Product'),
          productImage: gateProduct ? (localPremium.image || localProduct?.image || '') : (localProduct?.image || ''),
          cost: gateProduct ? localPremium.amount : gateCost,
          commission: gateProduct ? gateBaseComm * 10 : gateBaseComm,
          profit: gateProduct ? gateProfitCalc.premiumProfit : gateProfitCalc.regularProfit,
          group: localGroup,
          isPremium: !!gateProduct,
          productIndex: localProductIndex,
          createdAt: new Date().toISOString(),
          secondProduct: gateSecondProduct,
        });
        setStorageVersion(v => v + 1);

        const eventLabel =
          gating.type === 'checkin' ? 'check-in bonus' :
          gating.type === 'spin' ? 'spin reward' : 'magic box reward';
        toast.error(
          `You have a ${eventLabel} waiting at product #${triggerPosition}. Please claim it before continuing.`,
          { duration: 6000 }
        );
        // Notify the global EventRewardPopup to re-evaluate so it pops immediately.
        window.dispatchEvent(new CustomEvent('dm-event-assignments-changed'));
        return;
      }
    } catch (err) {
      console.error('Event position gate check failed:', err);
      // Non-fatal — continue with normal flow.
    }

    // Use local variables for all remaining logic
    const localIsPremiumPos = localPremium && (localProductIndex + 1) === localPremium.position;
    const localCost = localProduct?.price ?? 0;
    const localProfitCalc = calculateProductProfit(
      liveMembership, localProductIndex, liveLimit,
      localPremium, user.id, localGroup, localCost,
    );
    const localCommRate = levelConfig[liveMembership].commission;
    const localMembershipBaseComm = levelConfig[liveMembership].commission;
    const localPremiumCommRate = localIsPremiumPos ? (localMembershipBaseComm * 10) : localCommRate;
    const localDisplayName = localIsPremiumPos ? localPremium.name : (localProduct?.name || 'Product');
    const localDisplayCost = localIsPremiumPos ? localPremium.amount : localCost;
    const localDisplayProfit = localProfitCalc.isPremiumPos ? localProfitCalc.premiumProfit : localProfitCalc.regularProfit;
    const localDisplayImage = localIsPremiumPos ? (localPremium.image || localProduct?.image || '') : (localProduct?.image || '');

    const isPremium = localIsPremiumPos;
    const taskCost = isPremium ? localPremium.amount : localCost;
    // Premium products render as a single product (no combo).
    const secondProductData: { name: string; image: string; cost: number; profit: number } | undefined = undefined;

    // Check if user has sufficient balance
    if (liveBalance < taskCost) {
      await holdFundsForTask(user.id, taskCost);
      await loadCloudProfile();
      
      await setPendingProduct({
        userId: user.id,
        productName: isPremium ? localPremium.name : localDisplayName,
        productImage: localDisplayImage,
        cost: taskCost,
        commission: isPremium ? localPremiumCommRate : localCommRate,
        profit: localDisplayProfit,
        group: localGroup,
        isPremium: !!isPremium,
        productIndex: localProductIndex,
        createdAt: new Date().toISOString(),
        secondProduct: undefined,
      });
      const negativeAmount = taskCost - liveBalance;
      toast.error(
        `Insufficient balance! Your balance is now -$${negativeAmount.toFixed(2)}. Product is on hold ($${taskCost.toFixed(2)}). Please deposit funds to continue.`,
        { duration: 8000 }
      );
      return;
    }

    // Deduct cost from balance and hold it
    await holdFundsForTask(user.id, taskCost);
    await loadCloudProfile();

    await setPendingProduct({
      userId: user.id,
      productName: isPremium ? localPremium.name : localDisplayName,
      productImage: localDisplayImage,
      cost: taskCost,
      commission: isPremium ? localPremiumCommRate : localCommRate,
      profit: localDisplayProfit,
      group: localGroup,
      isPremium: !!isPremium,
      productIndex: localProductIndex,
      createdAt: new Date().toISOString(),
      secondProduct: undefined,
    });
    setStorageVersion(v => v + 1);

    // Lock the product snapshot so it can't change while dialog is open
    setLockedProduct({
      name: localDisplayName, image: localDisplayImage, 
      cost: isPremium ? localPremium.amount : localDisplayCost,
      profit: localDisplayProfit, commission: isPremium ? localPremiumCommRate : localCommRate,
      group: localGroup, isPremium: !!isPremium, productIndex: localProductIndex,
      secondProduct: undefined,
    });
    setIsSubmittingPending(false);
    setUserRating(0);
    setUserReview('');
    setShowProduct(true);
    } finally {
      setIsStarting(false);
    }
  };

  // When user closes the dialog without submitting, keep funds on hold and put product in pending
  const handleDialogClose = (open: boolean) => {
    if (!open && skipPendingOnCloseRef.current) {
      skipPendingOnCloseRef.current = false;
      setShowProduct(false);
      setLockedProduct(null);
      return;
    }

    if (!open && showProduct && !isSubmittingPending) {
      const lp = lockedProduct;
      if (lp && onHold > 0) {
        const existingPending = getPendingProduct(user.id);

        if (!existingPending) {
          void setPendingProduct({
            userId: user.id,
            productName: lp.name,
            productImage: lp.image,
            cost: lp.cost + (lp.secondProduct?.cost || 0),
            commission: lp.commission,
            profit: lp.profit + (lp.secondProduct?.profit || 0),
            group: lp.group,
            isPremium: lp.isPremium,
            productIndex: lp.productIndex,
            createdAt: new Date().toISOString(),
            secondProduct: lp.secondProduct,
          });
        }

        toast.warning('Product moved to Pending. Funds remain on hold until you submit it.');
      }
    }
    setShowProduct(false);
    setLockedProduct(null);
  };

  const creditAndRecord = async (name: string, image: string, pCost: number, pComm: number, pProfit: number, pGroup: string, premium: boolean, returnHeld: boolean, refreshAfterRelease = true) => {
    const createdSubmission = await addSubmission({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      userId: user.id,
      productName: name,
      productImage: image,
      cost: pCost,
      commission: pComm,
      profit: pProfit,
      rating: userRating || undefined,
      review: userReview || undefined,
      submittedAt: new Date().toISOString(),
      group: pGroup,
      isPremium: premium,
    });

    if (!createdSubmission) {
      throw new Error('Failed to record task submission. Please try again.');
    }

    await loadUserSubmissions(user.id);
    // Refresh DB-backed count immediately after submission
    await loadSubmissionCount(user.id);
    // Notify the global EventRewardPopup so it re-checks position-gated events.
    try {
      const { notifyTaskSubmittedForEvents } = await import('@/components/EventRewardPopup');
      notifyTaskSubmittedForEvents();
    } catch { /* non-fatal */ }

    // Return held amount + profit to balance via cloud
    try {
      if (returnHeld) {
        await releaseOnHoldFundsToBalance(user.id, pProfit);
        if (refreshAfterRelease) {
          await loadCloudProfile(true);
        }
      }

      // Credit referrer via cloud (only if referral commission is enabled for this user)
      const profile = await fetchProfile(user.id);
      if (profile?.referred_by) {
        await creditReferrerCloud(profile.referred_by, pProfit, user.id);
      }
    } catch (error) {
      console.error('Post-submission sync failed:', error);
      void loadCloudProfile();
    }

    return createdSubmission;
  };

  const clearTrialBonusIfNeeded = async (completedGroup: string, completedProductIndex: number, completedLimit: number) => {
    const completedTrial = completedGroup === TRIAL_GROUP && completedProductIndex + 1 >= completedLimit;
    if (!completedTrial) return false;

    const { data: profileRow, error: profileError } = await supabase
      .from('profiles')
      .select('balance, on_hold_balance, trial_bonus_cleared')
      .eq('user_id', user.id)
      .maybeSingle();

    if (profileError || !profileRow || profileRow.trial_bonus_cleared) return false;

    const trialAmount = await loadTrialBonusAmount();
    const currentBalance = Number(profileRow.balance ?? 0);
    const newBalance = Math.max(0, currentBalance - (trialAmount || 0));
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ balance: newBalance, trial_bonus_cleared: true })
      .eq('user_id', user.id);

    if (updateError) throw updateError;

    invalidateProfileCache(user.id);
    setCloudProfile(current => current
      ? { ...current, balance: newBalance, on_hold_balance: Number(profileRow.on_hold_balance ?? 0) }
      : current
    );
    await Promise.all([loadCloudProfile(true), refreshBalance()]);
    if (trialAmount > 0) {
      toast.info(`Trial bonus of $${trialAmount.toFixed(2)} has ended. Your earned profit remains in your balance.`, { duration: 6000 });
    }
    return true;
  };

  const handleSubmitProduct = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      skipPendingRecoveryUntilRef.current = Date.now() + 4000;
      let submittedProductGroup = '';
      let submittedProductIndex = -1;

      if (isSubmittingPending && pendingProduct) {
        await creditAndRecord(pendingProduct.productName, pendingProduct.productImage, pendingProduct.cost, pendingProduct.commission, pendingProduct.profit, pendingProduct.group, pendingProduct.isPremium, true, false);
        submittedProductGroup = pendingProduct.group;
        submittedProductIndex = pendingProduct.productIndex;
        await clearTrialBonusIfNeeded(submittedProductGroup, submittedProductIndex, limit);
        await clearPendingProduct(user.id);
        toast.success(`Pending product submitted! Earned $${pendingProduct.profit.toFixed(2)}`);
      } else if (lockedProduct) {
        const totalProfit = lockedProduct.profit + (lockedProduct.secondProduct?.profit || 0);
        const totalCost = lockedProduct.cost + (lockedProduct.secondProduct?.cost || 0);
        await creditAndRecord(lockedProduct.name, lockedProduct.image, totalCost, lockedProduct.commission, totalProfit, lockedProduct.group, lockedProduct.isPremium, true, false);
        submittedProductGroup = lockedProduct.group;
        submittedProductIndex = lockedProduct.productIndex;
        await clearTrialBonusIfNeeded(submittedProductGroup, submittedProductIndex, limit);
        await clearPendingProduct(user.id);
        toast.success(`Submitted! Earned $${totalProfit.toFixed(2)}`);
      }
      skipPendingOnCloseRef.current = true;
      setShowProduct(false);
      setIsSubmittingPending(false);
      setLockedProduct(null);

      // After submission, use the updated local cache and only refresh what is still needed
      const latestAssignment = await fetchUserTaskAssignment(user.id);
      const latestSubmittedCount = await loadSubmissionCount(user.id);
      if (latestAssignment) {
        const latestLimit = Math.min(latestAssignment.maxSubmissions, MEMBERSHIP_LIMITS[effectiveMembership]);
        if ((latestSubmittedCount ?? getUserSubmissions(user.id).length) >= latestLimit) {
          await setTaskResetBlocked(user.id, true);
          primeTaskResetBlocked(user.id, true);
          setResetBlocked(true);

          await clearTrialBonusIfNeeded(submittedProductGroup, submittedProductIndex, latestLimit);
        }
      }
      setStorageVersion(v => v + 1);
      void loadCloudProfile();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Display values for dialog - use locked snapshot or pending product data
  const dialogName = isSubmittingPending && pendingProduct ? pendingProduct.productName : (lockedProduct?.name ?? displayName);
  const dialogImage = isSubmittingPending && pendingProduct ? pendingProduct.productImage : (lockedProduct?.image ?? displayImage);
  const dialogCost = isSubmittingPending && pendingProduct ? pendingProduct.cost : (lockedProduct?.cost ?? displayCost);
  const dialogProfit = isSubmittingPending && pendingProduct ? pendingProduct.profit : (lockedProduct?.profit ?? displayProfit);
  const dialogCommission = isSubmittingPending && pendingProduct ? pendingProduct.commission : (lockedProduct?.commission ?? commissionRate);

  // Carousel for display
  const scrollProducts = [...carouselProducts, ...carouselProducts];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-display text-xl font-bold">Starting</h1>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.12em] shadow-sm"
          style={{
            color: 'hsl(var(--membership-gold))',
            borderColor: 'hsl(var(--membership-gold) / 0.5)',
            background: 'linear-gradient(135deg, hsl(var(--membership-gold) / 0.18), hsl(var(--membership-gold) / 0.06))',
            boxShadow: '0 2px 10px -2px hsl(var(--membership-gold) / 0.35), inset 0 1px 0 0 hsl(var(--membership-gold) / 0.35)',
          }}
        >
          <Crown className="h-3.5 w-3.5" strokeWidth={2.5} />
          VIP · {MEMBERSHIP_LABELS[effectiveMembership]}
        </span>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="relative overflow-hidden rounded-2xl border-[2.5px] border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-background p-5 min-h-[120px] flex flex-col justify-between shadow-[0_8px_24px_-8px_hsl(var(--primary)/0.35),inset_0_1px_0_0_hsl(var(--primary)/0.25)]">
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-primary/20 blur-2xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'radial-gradient(hsl(var(--foreground)) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
          <div className="relative flex items-start gap-2.5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-lg shadow-primary/30 ring-2 ring-primary/20 shrink-0">
              <Wallet className="h-5 w-5 text-primary-foreground" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_hsl(142_71%_45%)] animate-pulse" />
                <p className="text-[9px] font-black uppercase tracking-[0.12em] text-muted-foreground">Balance</p>
              </div>
            </div>
          </div>
          <p className="relative mt-3 font-display font-black tracking-tight leading-none text-foreground">
            <span className="text-[10px] align-top text-muted-foreground mr-0.5">USD</span>
            <span className={`text-[26px] ${balance < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
              ${balance.toFixed(2)}
            </span>
          </p>
        </div>
        <div className="relative overflow-hidden rounded-2xl border-[2.5px] p-5 min-h-[120px] flex flex-col justify-between"
          style={{
            borderColor: 'hsl(var(--membership-gold) / 0.4)',
            background: 'linear-gradient(135deg, hsl(var(--membership-gold) / 0.18), hsl(var(--membership-gold) / 0.05) 60%, hsl(var(--background)))',
            boxShadow: '0 8px 24px -8px hsl(var(--membership-gold) / 0.35), inset 0 1px 0 0 hsl(var(--membership-gold) / 0.3)',
          }}>
          <div className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl" style={{ backgroundColor: 'hsl(var(--membership-gold) / 0.25)' }} />
          <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'radial-gradient(hsl(var(--foreground)) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
          <div className="relative flex items-start gap-2.5">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center shadow-lg ring-2 shrink-0"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--membership-gold)), hsl(var(--membership-gold) / 0.7))',
                boxShadow: '0 6px 16px -4px hsl(var(--membership-gold) / 0.5)',
                ['--tw-ring-color' as any]: 'hsl(var(--membership-gold) / 0.25)',
              }}>
              <Clock className="h-5 w-5 text-white" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: 'hsl(var(--membership-gold))', boxShadow: '0 0 8px hsl(var(--membership-gold))' }} />
                <p className="text-[9px] font-black uppercase tracking-[0.12em]" style={{ color: 'hsl(var(--membership-gold))' }}>On Hold</p>
              </div>
            </div>
          </div>
          <p className="relative mt-3 font-display font-black tracking-tight leading-none" style={{ color: 'hsl(var(--membership-gold))' }}>
            <span className="text-[10px] align-top opacity-70 mr-0.5">USD</span>
            <span className="text-[26px]">${onHold.toFixed(2)}</span>
          </p>
        </div>
      </div>

      {/* Moving Carousel */}
      <div>
        <h3 className="font-display text-base font-semibold mb-3">Top Rated & Best Selling Products</h3>
        <div className="overflow-hidden rounded-xl border bg-card py-4">
          <div className="product-carousel-track">
            {scrollProducts.map((product, i) => (
              <div
                key={`${product.id}-${i}`}
                className="flex-shrink-0 w-44 mx-3 rounded-xl border bg-card overflow-hidden text-left card-elevated group"
              >
                <div className="relative h-28 overflow-hidden">
                  <img src={product.image} alt={product.title} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" />
                  <span className="absolute top-1.5 left-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground">
                    {product.tag}
                  </span>
                  <span
                    className="absolute top-1.5 right-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full text-white"
                    style={{ backgroundColor: `hsl(${brandColors[product.brand] || '0 0% 30%'})` }}
                  >
                    {product.brand}
                  </span>
                </div>
                <div className="p-2.5 space-y-1.5">
                  <p className="text-[11px] font-semibold font-display line-clamp-1">{product.title}</p>
                  <div className="flex items-center gap-1">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span className="text-[10px] font-bold text-foreground">{product.rating}</span>
                    <span className="text-[9px] text-muted-foreground">({(product.reviews / 1000).toFixed(1)}k)</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span className="flex items-center gap-0.5 text-[9px]">
                      <Heart className="h-2.5 w-2.5 fill-destructive text-destructive" />
                      {(product.likes / 1000).toFixed(1)}k
                    </span>
                    <span className="flex items-center gap-0.5 text-[9px]">
                      <Eye className="h-2.5 w-2.5" />
                      {(product.sold / 1000).toFixed(1)}k sold
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-primary">${product.price}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* START Button */}
      <div className="flex justify-center">
        <Button
          onClick={handleStart}
          disabled={isStarting || (hasAssignment && submitted >= limit)}
          className="rounded-xl py-3 px-8 text-sm font-bold font-display gap-2"
        >
          {isStarting ? 'Loading...' : `START ${submitted}/${limit}`}
        </Button>
      </div>

      {/* Operating Hours Notice */}
      <div className="rounded-xl border bg-card p-4 space-y-2">
        <h3 className="font-display font-bold text-sm">Operating Hours</h3>
        <p className="text-sm text-muted-foreground">• Users may optimize the Product during the daily operation hours from 10:00 to 22:59</p>
        <div className="rounded-lg border bg-accent/10 p-3 text-center">
          <p className="text-xs text-muted-foreground">
            <strong>Notice:</strong> For further explanation, please click "Support" on the platform to contact our online customer service
          </p>
        </div>
      </div>

      {/* Product Submission Dialog */}
      <Dialog open={showProduct} onOpenChange={handleDialogClose}>
        <DialogContent className="w-[100vw] h-[100vh] max-w-[100vw] max-h-[100vh] sm:w-full sm:max-w-lg sm:h-auto sm:max-h-[95vh] p-0 overflow-y-auto bg-background border-0 sm:border sm:rounded-lg rounded-none" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Product Submission</DialogTitle>
          {(currentProduct || isSubmittingPending) && (
            <div className="text-center">
              {isSubmittingPending && (
                <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                  <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">⚠ Pending Product</p>
                </div>
              )}

              {/* Premium dual-product layout */}
              {lockedProduct?.secondProduct && !isSubmittingPending ? (
                <>
                  {/* Premium Combo Banner */}
                  <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                    <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">🎁 Exclusive Product</p>
                  </div>

                  <h2 className="font-display text-base font-bold pt-4 px-5">
                    {lockedProduct.name} + {lockedProduct.secondProduct.name}
                  </h2>

                  {/* Product 1 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={lockedProduct.image} alt={lockedProduct.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{lockedProduct.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${lockedProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Product 2 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={lockedProduct.secondProduct.image} alt={lockedProduct.secondProduct.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{lockedProduct.secondProduct.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${lockedProduct.secondProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Combined details */}
                  <div className="px-5 pt-3 pb-2 space-y-1">
                    <div className="border-t pt-3 space-y-1">
                      <p className="text-sm text-muted-foreground">
                        Combined Cost: <span className="font-bold text-foreground">${(lockedProduct.cost + lockedProduct.secondProduct.cost).toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Total Profit: <span className="font-bold text-green-600">${(lockedProduct.profit + lockedProduct.secondProduct.profit).toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Commission: <span className="font-bold text-foreground">{lockedProduct.commission}%</span>
                      </p>
                    </div>
                  </div>

                  <div className="border-t mx-5" />
                  <div className="px-5 pt-3 pb-2">
                    <p className="text-sm text-muted-foreground mb-2">Rating (optional):</p>
                    <div className="flex justify-center gap-1">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button key={star} onClick={() => setUserRating(prev => prev === star ? 0 : star)} className="focus:outline-none">
                          <Star className={`h-6 w-6 transition-colors ${star <= userRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="px-5 pb-3">
                    <p className="text-sm text-muted-foreground mb-1">Review (optional):</p>
                    <Textarea value={userReview} onChange={e => setUserReview(e.target.value)} placeholder="Share your thoughts..." className="text-sm min-h-[50px]" />
                  </div>

                  {/* Single submit for both */}
                  <div className="px-5 pb-5 pt-1">
                    <Button onClick={handleSubmitProduct} disabled={isSubmitting} className="w-full font-bold font-display text-sm py-3">
                      {isSubmitting ? 'Submitting...' : 'Submit'}
                    </Button>
                  </div>
                </>
              ) : (
                /* Standard single-product layout */
                <>
                  <h2 className="font-display text-lg font-bold pt-5 px-5">{dialogName}</h2>
                  <div className="px-8 py-4">
                    <div className="rounded-xl overflow-hidden border shadow-md mx-auto max-w-[200px]">
                      <img src={dialogImage} alt={dialogName} className="w-full h-48 object-cover" />
                    </div>
                  </div>
                  <div className="space-y-1 px-5 pb-3">
                    <p className="text-sm text-muted-foreground">
                      Cost: <span className="font-bold text-foreground">${dialogCost.toFixed(2)}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Profit: <span className="font-bold text-green-600">${dialogProfit.toFixed(2)}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Commission: <span className="font-bold text-foreground">{dialogCommission}%</span>
                    </p>
                  </div>
                  <div className="border-t mx-5" />
                  <div className="px-5 pt-3 pb-2">
                    <p className="text-sm text-muted-foreground mb-2">Rating (optional):</p>
                    <div className="flex justify-center gap-1">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button key={star} onClick={() => setUserRating(prev => prev === star ? 0 : star)} className="focus:outline-none">
                          <Star className={`h-7 w-7 transition-colors ${star <= userRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="px-5 pb-4">
                    <p className="text-sm text-muted-foreground mb-2">Review (optional):</p>
                    <Textarea value={userReview} onChange={e => setUserReview(e.target.value)} placeholder="Share your thoughts..." className="text-sm min-h-[60px]" />
                  </div>
                  <div className="px-5 pb-5">
                    <Button onClick={handleSubmitProduct} disabled={isSubmitting} className="w-full font-bold font-display text-sm py-3">
                      {isSubmitting ? 'Submitting...' : 'Submit Task'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
