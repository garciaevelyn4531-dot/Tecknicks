import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { getSubmissions, loadSubmissions, loadUserSubmissions, deleteUserSubmissions, clearPendingProduct, clearHoldAmount, clearNegativeFlag } from '@/lib/submissionStore';
import { MEMBERSHIP_LABELS, MEMBERSHIP_LIMITS, type MembershipLevel } from '@/types/membership';
import { getPremiumProductsForLevel } from './ProductWarehouse';
import { setUpgradeTarget, getUpgradeTarget, clearUpgradeTarget, getNextLevels } from '@/lib/upgradeStore';
import { toast } from 'sonner';
import { ArrowLeft, Plus, Trash2, XCircle, FileX, User, ArrowUpCircle, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { clearNegativeBalance, fetchAllProfiles, adminUpdateProfile } from '@/lib/profileStore';
import { setTaskResetBlocked } from '@/lib/taskResetGateStore';
import { fetchAllTaskAssignments, getCachedTaskAssignments, upsertMultipleAssignments, deleteTaskAssignment, updateTaskAssignment, upsertTaskAssignment, type TaskAssignmentRecord } from '@/lib/taskAssignmentStore';
import { VALID_TASK_GROUPS, pickRandomTaskGroup, getAvailableTaskGroups } from '@/lib/taskGroups';
import { adminFetchSubmissionCounts, adminClearRecords } from '@/lib/adminTaskAssignmentApi';

const MEMBERSHIP_MIN_BALANCE: Record<MembershipLevel, number> = {
  normal: 50,
  silver: 50,
  gold: 50,
  platinum: 50,
  diamond: 50,
};

interface AssignedUser {
  userId: string;
  userName: string;
  membership: MembershipLevel;
  isTraining: boolean;
  balance: number;
  totalSubmitted: number;
  maxSubmissions: number;
  premiumTasks: number;
  group: string;
  assignmentType: 'manual' | 'auto';
  referralCode?: string;
  referredBy?: string;
  premiumProduct?: {
    name: string;
    name2?: string;
    image?: string;
    image2?: string;
    price1?: number;
    price2?: number;
    position: number;
    amount: number;
    commission: number;
  } | null;
  premiumProducts?: Array<NonNullable<AssignedUser['premiumProduct']>>;
}

function buildPremiumAssignmentProduct(
  selectedPremium: ReturnType<typeof getPremiumProductsForLevel>[number],
  positionValue: string,
  price1Value: string,
  price2Value: string,
  commissionValue: string,
) {
  const price1 = parseFloat(price1Value) || selectedPremium.price;
  // Premium products are single products now — never carry a second product.
  void price2Value;
  const price2 = 0;

  return {
    name: selectedPremium.name,
    name2: '',
    image: selectedPremium.image,
    image2: '',
    price1,
    price2,
    position: parseInt(positionValue, 10) || 1,
    amount: price1,
    commission: parseFloat(commissionValue) || selectedPremium.commission,
  };
}

// allUsers is fetched inside the component for fresh data

const levelGroups: Record<MembershipLevel, string[]> = {
  normal: [...VALID_TASK_GROUPS],
  silver: [...VALID_TASK_GROUPS],
  gold: [...VALID_TASK_GROUPS],
  platinum: [...VALID_TASK_GROUPS],
  diamond: [...VALID_TASK_GROUPS],
};


const membershipBadgeColor: Record<MembershipLevel, string> = {
  normal: 'bg-[hsl(210,50%,35%)] text-white',
  silver: 'bg-gray-400 text-white',
  gold: 'bg-orange-500 text-white',
  platinum: 'bg-green-600 text-white',
  diamond: 'bg-blue-600 text-white',
};

// Read profiles cache for isTraining fallback
function getCachedProfilesMap(): Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }> {
  const map = new Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }>();
  try {
    const raw = localStorage.getItem('dm_profiles_cache');
    if (raw) {
      const profiles = JSON.parse(raw);
      for (const p of profiles) {
        map.set(p.user_id, {
          isTraining: !!p.is_training || p.status === 'virtual',
          balance: Number(p.balance) || 0,
          referralCode: p.invitation_code || '',
          referredBy: p.referred_by || '',
        });
      }
    }
  } catch {}
  return map;
}

function buildAssignedUsers(
  assignments: TaskAssignmentRecord[],
  options: {
    existingUsers?: AssignedUser[];
    profilesById?: Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }>;
  } = {},
): AssignedUser[] {
  const existingUsersById = new Map((options.existingUsers ?? []).map((user) => [user.userId, user]));
  const profilesById = options.profilesById ?? new Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }>();
  const cachedProfiles = profilesById.size === 0 ? getCachedProfilesMap() : new Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }>();

  return assignments.map((assignment) => {
    const existingUser = existingUsersById.get(assignment.userId);
    const profile = profilesById.get(assignment.userId) || cachedProfiles.get(assignment.userId);

    return {
      userId: assignment.userId,
      userName: assignment.userName,
      membership: assignment.membership,
      isTraining: profile?.isTraining ?? existingUser?.isTraining ?? false,
      balance: profile?.balance ?? existingUser?.balance ?? 0,
      totalSubmitted: existingUser?.totalSubmitted ?? 0,
      maxSubmissions: assignment.maxSubmissions,
      premiumTasks: assignment.premiumTasks,
      group: assignment.group,
      assignmentType: (assignment as any).assignmentType || existingUser?.assignmentType || 'auto',
      referralCode: profile?.referralCode ?? existingUser?.referralCode ?? '',
      referredBy: profile?.referredBy ?? existingUser?.referredBy ?? '',
      premiumProduct: Array.isArray(assignment.premiumProduct) ? assignment.premiumProduct[0] ?? null : assignment.premiumProduct,
      premiumProducts: Array.isArray(assignment.premiumProduct)
        ? assignment.premiumProduct
        : assignment.premiumProduct ? [assignment.premiumProduct] : [],
    };
  });
}

export default function TaskAssignment() {
  const { user: authUser } = useAuth();
  const loadRequestRef = useRef(0);
  const initialCachedAssignmentsRef = useRef<TaskAssignmentRecord[]>(getCachedTaskAssignments());
  const [cloudFunds, setCloudFunds] = useState<Record<string, { balance: number; onHold: number }>>({});
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [assignedUsers, setAssignedUsers] = useState<AssignedUser[]>(() => buildAssignedUsers(initialCachedAssignmentsRef.current));
  const [assignmentsReady, setAssignmentsReady] = useState(initialCachedAssignmentsRef.current.length > 0);
  const [storageVersion, setStorageVersion] = useState(0);
  // DB-backed total submission counts: { [userId]: totalSubmitted }
  const [submissionCounts, setSubmissionCounts] = useState<Record<string, number>>({});
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [userPickerSearch, setUserPickerSearch] = useState('');
  const [selectedTaskUser, setSelectedTaskUser] = useState<AssignedUser | null>(null);
  const [taskSearch, setTaskSearch] = useState('');

  // Step 1: user selection
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  // Step 2: group selection
  const [selectedGroup, setSelectedGroup] = useState('');
  // Step 3: premium product (optional)
  const [premiumEnabled, setPremiumEnabled] = useState(false);
  const [premiumProductIds, setPremiumProductIds] = useState<string[]>([]);
  const [premiumProductId, setPremiumProductId] = useState('');
  const [premiumPosition, setPremiumPosition] = useState('1');
  const [premiumPrice1, setPremiumPrice1] = useState('');
  const [premiumPrice2, setPremiumPrice2] = useState('');
  const [premiumCommission, setPremiumCommission] = useState('');

  // Add premium dialog
  const [addPremiumOpen, setAddPremiumOpen] = useState(false);
  const [addPremiumUserId, setAddPremiumUserId] = useState('');
  const [addPremiumProductId, setAddPremiumProductId] = useState('');
  const [addPremiumPosition, setAddPremiumPosition] = useState('');
  const [addPremiumPrice1, setAddPremiumPrice1] = useState('');
  const [addPremiumPrice2, setAddPremiumPrice2] = useState('');
  const [addPremiumCommission, setAddPremiumCommission] = useState('');

  // Upgrade target dialog
  const [upgradeTargetOpen, setUpgradeTargetOpen] = useState(false);
  const [upgradeTargetUserId, setUpgradeTargetUserId] = useState('');
  const [upgradeTargetLevel, setUpgradeTargetLevel] = useState('');

  // Direct upgrade dialog
  const [upgradeDirectOpen, setUpgradeDirectOpen] = useState(false);
  const [upgradeDirectUserId, setUpgradeDirectUserId] = useState('');
  const [upgradeDirectLevel, setUpgradeDirectLevel] = useState('');

  // Load cloud balances, users, and task assignments
  // Load total submission counts through the privileged backend so admin sees every user correctly
  const loadSubmissionCounts = useCallback(async (userIds?: string[]) => {
    try {
      const normalizedUserIds = userIds?.map((value) => String(value ?? '').trim()).filter(Boolean);
      const records = await adminFetchSubmissionCounts(normalizedUserIds && normalizedUserIds.length > 0 ? normalizedUserIds : undefined);

      if (records === undefined) return;

      const counts = records.reduce<Record<string, number>>((acc, record) => {
        acc[record.userId] = Number(record.totalSubmitted ?? 0);
        return acc;
      }, {});

      if (normalizedUserIds && normalizedUserIds.length > 0) {
        setSubmissionCounts((prev) => {
          const next = { ...prev };
          normalizedUserIds.forEach((id) => {
            next[id] = counts[id] ?? 0;
          });
          return next;
        });
      } else {
        setSubmissionCounts(counts);
      }
    } catch (e) { console.error('loadSubmissionCounts error:', e); }
  }, []);

  const loadCloudData = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    const cachedAssignments = getCachedTaskAssignments();

    if (cachedAssignments.length > 0) {
      setAssignedUsers((current) => buildAssignedUsers(cachedAssignments, { existingUsers: current }));
      setAssignmentsReady(true);
    }

    const profilesPromise = fetchAllProfiles();
    const assignmentsPromise = fetchAllTaskAssignments({ useAdminFallback: true });

    // Load submission counts from DB instead of in-memory cache
    void loadSubmissionCounts().then(() => {
      if (requestId !== loadRequestRef.current) return;
      setStorageVersion((v) => v + 1);
    });

    const fetchedAssignments = await assignmentsPromise;

    if (requestId !== loadRequestRef.current) return;

    const dbAssignments = fetchedAssignments.length > 0 ? fetchedAssignments : cachedAssignments;
    setAssignedUsers((current) => buildAssignedUsers(dbAssignments, { existingUsers: current }));
    setAssignmentsReady(true);

    const profiles = await profilesPromise;

    if (requestId !== loadRequestRef.current) return;

    const fundsMap: Record<string, { balance: number; onHold: number }> = {};
    const profilesById = new Map<string, { isTraining: boolean; balance: number; referralCode?: string; referredBy?: string }>();
    const users: any[] = [];
    profiles.forEach(p => {
      const balance = Number(p.balance);
      fundsMap[p.user_id] = {
        balance,
        onHold: p.on_hold_balance,
      };
      profilesById.set(p.user_id, {
        isTraining: !!p.is_training || String(p.status) === 'virtual',
        balance,
        referralCode: p.invitation_code || '',
        referredBy: p.referred_by || '',
      });
      users.push({
        id: p.user_id,
        name: p.name,
        username: p.username,
        referralCode: p.invitation_code,
        referredBy: p.referred_by || '',
        email: p.email,
        membership: p.membership as MembershipLevel,
        status: p.status,
        isTraining: !!p.is_training || String(p.status) === 'virtual',
        balance,
      });
    });
    setCloudFunds(fundsMap);
    if (users.length > 0) setAllUsers(users);

    setAssignedUsers((current) => buildAssignedUsers(dbAssignments, {
      existingUsers: current,
      profilesById,
    }));
  }, [loadSubmissionCounts]);

  const applyRealtimeProfileUpdate = useCallback((payload: any) => {
    const isDelete = payload?.eventType === 'DELETE';
    const row = isDelete ? payload?.old : payload?.new;
    const userId = row?.user_id;

    if (!userId) return;

    if (isDelete) {
      setAllUsers((current) => current.filter((item) => item.id !== userId));
      setAssignedUsers((current) => current.filter((item) => item.userId !== userId));
      setCloudFunds((current) => {
        const next = { ...current };
        delete next[userId];
        return next;
      });
      return;
    }

    const membership = (row.membership || 'normal') as MembershipLevel;
    const balance = Number(row.balance ?? 0);
    const onHold = Number(row.on_hold_balance ?? 0);
    const isTraining = !!row.is_training || String(row.status) === 'virtual';
    const nextUser = {
      id: userId,
      name: row.name ?? '',
      username: row.username ?? '',
      referralCode: row.invitation_code ?? '',
      referredBy: row.referred_by ?? '',
      email: row.email ?? '',
      membership,
      status: row.status ?? 'active',
      isTraining,
      balance,
    };

    setCloudFunds((current) => ({
      ...current,
      [userId]: { balance, onHold },
    }));

    setAllUsers((current) => {
      const index = current.findIndex((item) => item.id === userId);
      if (index === -1) return [...current, nextUser];

      const updated = [...current];
      updated[index] = { ...updated[index], ...nextUser };
      return updated;
    });

    setAssignedUsers((current) => current.map((item) => {
      if (item.userId !== userId) return item;

      return {
        ...item,
        userName: row.name ?? item.userName,
        membership,
        isTraining,
        balance,
        referralCode: row.invitation_code ?? item.referralCode ?? '',
        referredBy: row.referred_by ?? item.referredBy ?? '',
        maxSubmissions: item.maxSubmissions > 0
          ? Math.min(item.maxSubmissions, MEMBERSHIP_LIMITS[membership])
          : MEMBERSHIP_LIMITS[membership],
      };
    }));
  }, []);

  // Debounced reload for profile changes (less urgent)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedReload = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      loadCloudData();
    }, 1500);
  }, [loadCloudData]);

  // Fast reload for submissions (user-visible counts) - query DB directly
  const fastReload = useCallback(async (userId?: string) => {
    await loadSubmissionCounts(userId ? [userId] : undefined);
    setStorageVersion(v => v + 1);
  }, [loadSubmissionCounts]);

  useEffect(() => {
    if (!authUser || assignedUsers.length === 0) return;

    const userIds = assignedUsers.map((item) => item.userId);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadSubmissionCounts(userIds);
    }, 2000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [authUser, assignedUsers, loadSubmissionCounts]);

  useEffect(() => {
    if (!authUser) return;
    loadCloudData();
    const channel = supabase
      .channel('admin-task-balance')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload: any) => {
        applyRealtimeProfileUpdate(payload);
        if (payload?.eventType !== 'UPDATE') {
          debouncedReload();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignments' }, () => {
        // Instant reload for assignment changes
        void loadCloudData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, (payload: any) => {
        // Instant reload for submission changes
        const changedUserId = payload?.new?.user_id ?? payload?.old?.user_id;
        void fastReload(changedUserId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pending_products' }, () => {
        setStorageVersion(v => v + 1);
      })
      .subscribe();
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [authUser, applyRealtimeProfileUpdate, loadCloudData, debouncedReload, fastReload]);

  // Get live balance for a user from cloud
  const getLiveBalance = useCallback((userId: string): number => {
    return cloudFunds[userId]?.balance ?? 0;
  }, [cloudFunds]);

  const getLiveOnHold = useCallback((userId: string): number => {
    return cloudFunds[userId]?.onHold ?? 0;
  }, [cloudFunds]);

  // Get live submission count for a user — persists until admin clears records or deletes the task
  const getLiveSubmitted = useCallback((userId: string): number => {
    return submissionCounts[userId] ?? 0;
  }, [submissionCounts]);

  const saveAssignmentsToDb = async (users: AssignedUser[]) => {
    setAssignedUsers(users);
    const records = users.map(u => ({
      userId: u.userId,
      userName: u.userName,
      membership: u.membership,
      maxSubmissions: u.maxSubmissions,
      premiumTasks: u.premiumTasks,
      group: u.group,
      premiumProduct: u.premiumProduct || null,
    }));
    const success = await upsertMultipleAssignments(records, { useAdminFallback: true });
    if (!success) {
      toast.error('Failed to save task assignment.');
      await loadCloudData();
      return;
    }
    setStorageVersion(v => v + 1);
  };

  const openWizard = () => {
    setStep(1);
    setUserPickerSearch('');
    setSelectedUserIds([]);
    setSelectedGroup('');
    setPremiumEnabled(false);
    setPremiumProductId('');
    setPremiumPosition('1');
    setPremiumPrice1('');
    setPremiumPrice2('');
    setPremiumCommission('');
    setWizardOpen(true);
  };

  const toggleUser = (id: string) => {
    setSelectedUserIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  // Get the membership level of selected users (all must be same level for group assignment)
  const selectedUsersData = allUsers.filter(u => selectedUserIds.includes(u.id));
  const filteredWizardUsers = allUsers.filter((u) => {
    const query = userPickerSearch.trim().toLowerCase();
    if (!query) return true;

    return [u.name, u.username, u.referralCode]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
  const selectedLevel = selectedUsersData.length > 0 ? selectedUsersData[0].membership : null;
  const allSameLevel = selectedUsersData.every(u => u.membership === selectedLevel);

  const availableGroups = selectedLevel && allSameLevel ? levelGroups[selectedLevel] : [];
  const levelPremiumProducts = selectedLevel ? getPremiumProductsForLevel(selectedLevel) : [];
  const selectedUsersWithBalance = selectedUsersData.map((user) => ({
    ...user,
    liveBalance: getLiveBalance(user.id),
  }));

  const renderSelectedUsersBalanceSummary = () => {
    if (selectedUsersWithBalance.length === 0) return null;

    return (
      <div className="rounded-lg border bg-muted/30 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Selected user balance</p>
          <span className="text-xs text-muted-foreground">{selectedUsersWithBalance.length} selected</span>
        </div>
        <div className="space-y-2">
          {selectedUsersWithBalance.map((user) => (
            <div key={user.id} className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{user.name}</span>
                  <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                    {user.isTraining ? 'VIRTUAL' : 'REAL'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">@{user.username || user.referralCode}</p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-foreground">
                ${Number(user.liveBalance).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const handleAssign = async () => {
    if (selectedUserIds.length === 0) { toast.error('No users selected'); return; }
    if (!selectedGroup) { toast.error('No group selected'); return; }
    if (premiumEnabled && premiumProductIds.length === 0) {
      toast.error('Select at least one exclusive product or turn the option off');
      return;
    }

    // Check if selected users have existing uncleared records
    const today = new Date().toISOString().split('T')[0];
    const allSubs = getSubmissions();
    const usersWithRecords = selectedUsersData.filter(u => {
      const userSubs = allSubs.filter(s => s.userId === u.id && s.submittedAt?.startsWith(today));
      return userSubs.length > 0;
    });

    if (usersWithRecords.length > 0) {
      const names = usersWithRecords.map(u => u.name).join(', ');
      toast.error(`Cannot create new task. Clear existing records first for: ${names}`, { duration: 5000 });
      return;
    }

    const selectedPremiums = levelPremiumProducts.filter((product) => premiumProductIds.includes(product.id));
    const premiumProducts = premiumEnabled
      ? selectedPremiums.map((product) => buildPremiumAssignmentProduct(
          product,
          premiumPosition,
          premiumPrice1 || product.price.toString(),
          premiumPrice2,
          premiumCommission || product.commission.toString(),
        ))
      : [];
    const premiumProduct = premiumProducts[0];

    const newAssignments: AssignedUser[] = selectedUsersData.map(u => ({
      userId: u.id,
      userName: u.name,
      membership: u.membership,
      isTraining: !!u.isTraining,
      balance: getLiveBalance(u.id),
      totalSubmitted: 0,
      maxSubmissions: MEMBERSHIP_LIMITS[u.membership],
      premiumTasks: premiumProducts.length,
      group: selectedGroup,
      assignmentType: 'manual' as const,
      premiumProduct,
      premiumProducts,
    }));

    const updated = [...assignedUsers.filter(a => !selectedUserIds.includes(a.userId)), ...newAssignments];
    setAssignedUsers(updated);

    // Only upsert the NEW assignments, not all existing ones
    const newRecords = newAssignments.map(u => ({
      userId: u.userId,
      userName: u.userName,
      membership: u.membership,
      maxSubmissions: u.maxSubmissions,
      premiumTasks: u.premiumTasks,
      group: u.group,
      premiumProduct: u.premiumProducts?.length ? u.premiumProducts : (u.premiumProduct || null),
    }));
    const success = await upsertMultipleAssignments(newRecords, { useAdminFallback: true });
    if (!success) {
      toast.error('Failed to save task assignment.');
      await loadCloudData();
      return;
    }
    setStorageVersion(v => v + 1);
    toast.success(`Manually assigned ${selectedUserIds.length} user(s) to ${selectedGroup}`);
    setWizardOpen(false);
  };

  const handleAddPremium = async () => {
    if (!addPremiumProductId) {
      toast.error('Select an exclusive product');
      return;
    }

    const targetUser = assignedUsers.find((assignment) => assignment.userId === addPremiumUserId);
    if (!targetUser) return;

    const products = getPremiumProductsForLevel(targetUser.membership);
    const selectedPremium = products.find((product) => product.id === addPremiumProductId);
    if (!selectedPremium) return;

    const positionValue = parseInt(addPremiumPosition);
    if (!addPremiumPosition.trim() || isNaN(positionValue) || positionValue < 1) {
      toast.error('Please set the Position before tapping Add Exclusive.');
      return;
    }

    const productCost = parseFloat(addPremiumPrice1) || selectedPremium.price;
    const currentBalance = getLiveBalance(addPremiumUserId);
    if (currentBalance >= productCost) {
      toast.error(`User balance ($${currentBalance.toFixed(2)}) is higher than the product cost ($${productCost.toFixed(2)}). Please increase the amount.`);
      return;
    }

    const previousUsers = assignedUsers;
    const updatedUsers = assignedUsers.map((assignment) => {
      if (assignment.userId !== addPremiumUserId) return assignment;

      return {
        ...assignment,
        premiumTasks: assignment.premiumTasks + 1,
        premiumProduct: {
          name: selectedPremium.name,
          name2: '',
          image: selectedPremium.image,
          image2: '',
          price1: parseFloat(addPremiumPrice1) || selectedPremium.price,
          price2: 0,
          position: Math.min(parseInt(addPremiumPosition) || (getLiveSubmitted(assignment.userId) + 1), MEMBERSHIP_LIMITS[assignment.membership]),
          amount: parseFloat(addPremiumPrice1) || selectedPremium.price,
          commission: parseFloat(addPremiumCommission) || selectedPremium.commission,
        },
      };
    });

    const changedUser = updatedUsers.find((assignment) => assignment.userId === addPremiumUserId);
    if (!changedUser) return;

    setAssignedUsers(updatedUsers);

    const saved = await updateTaskAssignment(changedUser.userId, {
      premiumTasks: changedUser.premiumTasks,
      premiumProduct: changedUser.premiumProduct,
    }, { useAdminFallback: true });

    if (!saved) {
      setAssignedUsers(previousUsers);
      await loadCloudData();
      toast.error('Failed to save premium assignment.');
      return;
    }

    setStorageVersion((value) => value + 1);
    setAddPremiumOpen(false);
    toast.success('Premium task added successfully');
  };

   const handleDelete = async (userId: string) => {
    if (!confirm('⚠️ DELETE TASK: This will permanently remove the task assignment and all submission records for this user. This action is IRREVERSIBLE. Continue?')) return;
    const deletedUser = assignedUsers.find(a => a.userId === userId);
    setAssignedUsers(prev => prev.filter(a => a.userId !== userId));
    const deleted = await deleteTaskAssignment(userId, { useAdminFallback: true });
    if (!deleted) {
      toast.error('Failed to delete task assignment.');
      await loadCloudData();
      return;
    }
    await deleteUserSubmissions(userId);
    clearPendingProduct(userId);
    clearHoldAmount(userId);
    clearNegativeFlag(userId);
    await adminUpdateProfile(userId, { on_hold_balance: 0 });
    await setTaskResetBlocked(userId, false);
    setCloudFunds(prev => ({ ...prev, [userId]: { balance: prev[userId]?.balance ?? 0, onHold: 0 } }));

    // Auto-assign new task ONLY if the deleted task was NOT manual
    if (deletedUser && deletedUser.assignmentType !== 'manual') {
      const userBalance = cloudFunds[userId]?.balance ?? deletedUser.balance;
      const minBal = MEMBERSHIP_MIN_BALANCE[deletedUser.membership];
      if (userBalance >= minBal) {
        const randomGroup = pickRandomTaskGroup(getAvailableTaskGroups(null));
        if (randomGroup) {
          const newAssignment = await upsertTaskAssignment({
            userId: deletedUser.userId,
            userName: deletedUser.userName,
            membership: deletedUser.membership,
            maxSubmissions: MEMBERSHIP_LIMITS[deletedUser.membership],
            premiumTasks: 0,
            group: randomGroup,
            premiumProduct: null,
          }, { useAdminFallback: true });
          if (newAssignment) {
            setAssignedUsers(prev => [...prev, {
              ...deletedUser,
              totalSubmitted: 0,
              premiumTasks: 0,
              group: randomGroup,
              premiumProduct: null,
              maxSubmissions: MEMBERSHIP_LIMITS[deletedUser.membership],
              assignmentType: 'auto' as const,
            }]);
            toast.success(`Task deleted & new task auto-assigned (${randomGroup}) — balance $${userBalance.toFixed(2)} meets $${minBal} minimum.`);
            await loadCloudData();
            return;
          }
        }
      }
    } else if (deletedUser?.assignmentType === 'manual') {
      toast.info('Manual assignment cleared. Auto-assign will resume on next clear/delete of non-manual tasks.');
    }

    await loadCloudData();
    setSelectedTaskUser(null);
    toast.success('Task deleted permanently. User has no active task until a new one is created.');
  };

  const handleClearNegative = async (userId: string) => {
    const bal = cloudFunds[userId]?.balance ?? 0;
    if (bal >= 0) {
      toast.info('This user has no negative balance to clear.');
      return;
    }
    if (!confirm('⚠️ CLEAR NEGATIVE: This will permanently reset the negative balance to $0.00. This action is IRREVERSIBLE. Continue?')) return;

    const success = await clearNegativeBalance(userId);
    if (!success) {
      toast.error('Failed to clear the negative balance.');
      return;
    }

    clearPendingProduct(userId);
    clearHoldAmount(userId);
    clearNegativeFlag(userId);

    const onHold = cloudFunds[userId]?.onHold ?? 0;
    setCloudFunds(prev => ({ ...prev, [userId]: { balance: onHold, onHold: 0 } }));
    await loadCloudData();
    setStorageVersion(v => v + 1);
    toast.success('Negative balance cleared instantly.');
  };

  const handleClearRecord = async (userId: string) => {
    if (!confirm('⚠️ CLEAR RECORD: This will permanently reset the submission counter to 0, delete ALL submission records, and clear the on-hold balance. This action is IRREVERSIBLE. Continue?')) return;
    const clearedUser = assignedUsers.find(a => a.userId === userId);
    setAssignedUsers(prev => prev.filter(a => a.userId !== userId));

    // Use privileged edge function to clear everything server-side
    const cleared = await adminClearRecords(userId);
    if (!cleared) {
      toast.error('Failed to clear records.');
      await loadCloudData();
      return;
    }

    // Clear local caches
    clearHoldAmount(userId);
    clearNegativeFlag(userId);
    localStorage.removeItem('dm_pending_product');
    await setTaskResetBlocked(userId, false);
    setCloudFunds(prev => ({ ...prev, [userId]: { balance: prev[userId]?.balance ?? 0, onHold: 0 } }));

    // Auto-assign new task ONLY if the cleared task was NOT manual
    if (clearedUser && clearedUser.assignmentType !== 'manual') {
      const userBalance = cloudFunds[userId]?.balance ?? clearedUser.balance;
      const minBal = MEMBERSHIP_MIN_BALANCE[clearedUser.membership];
      if (userBalance >= minBal) {
        const randomGroup = pickRandomTaskGroup(getAvailableTaskGroups(null));
        if (randomGroup) {
          const newAssignment = await upsertTaskAssignment({
            userId: clearedUser.userId,
            userName: clearedUser.userName,
            membership: clearedUser.membership,
            maxSubmissions: MEMBERSHIP_LIMITS[clearedUser.membership],
            premiumTasks: 0,
            group: randomGroup,
            premiumProduct: null,
          }, { useAdminFallback: true });
          if (newAssignment) {
            setAssignedUsers(prev => [...prev, {
              ...clearedUser,
              totalSubmitted: 0,
              premiumTasks: 0,
              group: randomGroup,
              premiumProduct: null,
              maxSubmissions: MEMBERSHIP_LIMITS[clearedUser.membership],
              assignmentType: 'auto' as const,
            }]);
            toast.success(`Records cleared & new task auto-assigned (${randomGroup}) — balance $${userBalance.toFixed(2)} meets $${minBal} minimum.`);
            await loadCloudData();
            setStorageVersion(v => v + 1);
            setSelectedTaskUser(null);
            return;
          }
        }
      }
    } else if (clearedUser?.assignmentType === 'manual') {
      toast.info('Manual assignment cleared. Auto-assign will resume on next clear/delete.');
    }

    await loadCloudData();
    setStorageVersion(v => v + 1);
    toast.success('Records cleared permanently. Submissions reset to 0 and on-hold funds removed. Auto reset is now allowed.');
  };

  const filteredAssigned = assignedUsers.filter(u =>
    u.userName.toLowerCase().includes(taskSearch.toLowerCase())
  );

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-display text-2xl font-bold">Product Tasks</h1>
        </div>
        <Button onClick={openWizard} className="bg-[hsl(190,80%,50%)] hover:bg-[hsl(190,80%,45%)] text-white rounded-full px-6">
          <Plus className="h-4 w-4 mr-1" /> Create
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search assigned users..." value={taskSearch} onChange={e => setTaskSearch(e.target.value)} className="pl-10" />
      </div>

      {/* Assigned Users List */}
      {!assignmentsReady && filteredAssigned.length === 0 && (
        <div className="rounded-xl border bg-card p-4">
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-lg border border-border/60 px-4 py-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {assignmentsReady && filteredAssigned.length === 0 && (
        <div className="text-center py-20 text-muted-foreground">
          <User className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p className="text-lg font-medium">No task assignments yet</p>
          <p className="text-sm">Tap "Create" to assign product tasks to users</p>
        </div>
      )}

      {filteredAssigned.length > 0 && (() => {
        const realAccounts = filteredAssigned.filter(u => !u.isTraining);
        const virtualAccounts = filteredAssigned.filter(u => u.isTraining);

        // Build pairing exactly like AdminUsers: match virtual.referredBy === real.referralCode
        const realByInvCode = new Map<string, AssignedUser>();
        realAccounts.forEach(u => {
          if (u.referralCode) realByInvCode.set(u.referralCode, u);
        });

        const virtualByReferredBy = new Map<string, AssignedUser>();
        virtualAccounts.forEach(u => {
          if (u.referredBy && !virtualByReferredBy.has(u.referredBy)) {
            virtualByReferredBy.set(u.referredBy, u);
          }
        });

        // Also check allUsers for unassigned referrers
        const allProfilesByInvCode = new Map<string, { name: string; username: string; membership: string; invCode: string }>();
        allUsers.forEach(u => {
          if (u.referralCode) {
            allProfilesByInvCode.set(u.referralCode, {
              name: u.name,
              username: u.username,
              membership: u.membership,
              invCode: u.referralCode,
            });
          }
        });

        type DisplayRow =
          | { type: 'pair'; real: AssignedUser; virtual: AssignedUser; invitationCode: string }
          | { type: 'pair-info'; real: null; virtual: AssignedUser; referrerInfo: { name: string; username: string; membership: string; invCode: string }; invitationCode: string }
          | { type: 'single'; user: AssignedUser };

        const handled = new Set<string>();
        const rows: DisplayRow[] = [];

        // Walk all assigned users, pair them
        filteredAssigned.forEach(u => {
          if (handled.has(u.userId)) return;

          if (u.isTraining && u.referredBy) {
            // Virtual account: find its real referrer among assigned
            const realReferrer = realByInvCode.get(u.referredBy);
            if (realReferrer) {
              rows.push({ type: 'pair', real: realReferrer, virtual: u, invitationCode: u.referredBy });
              handled.add(realReferrer.userId);
              handled.add(u.userId);
              return;
            }
            // Referrer not assigned but exists in profiles
            const profileRef = allProfilesByInvCode.get(u.referredBy);
            if (profileRef) {
              rows.push({ type: 'pair-info', real: null, virtual: u, referrerInfo: profileRef, invitationCode: u.referredBy });
              handled.add(u.userId);
              return;
            }
          } else if (!u.isTraining && u.referralCode) {
            // Real account: find virtual that was referred by this code
            const virtualRef = virtualByReferredBy.get(u.referralCode);
            if (virtualRef && !handled.has(virtualRef.userId)) {
              rows.push({ type: 'pair', real: u, virtual: virtualRef, invitationCode: u.referralCode });
              handled.add(u.userId);
              handled.add(virtualRef.userId);
              return;
            }
          }

          // No pair found
          rows.push({ type: 'single', user: u });
          handled.add(u.userId);
        });

        const renderUserCard = (user: AssignedUser) => {
          const cardSubmitted = getLiveSubmitted(user.userId);
          const cardMax = Math.min(user.maxSubmissions, MEMBERSHIP_LIMITS[user.membership]);
          return (
            <button
              key={user.userId}
              onClick={() => setSelectedTaskUser(user)}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border bg-card hover:bg-muted/50 transition-colors text-left"
            >
              <div className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-xs ${user.isTraining ? 'bg-accent' : 'bg-primary'}`}>
                {user.userName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-sm text-foreground truncate">{user.userName}</p>
                  <Badge variant="secondary" className={`text-[10px] px-1.5 py-0 ${user.isTraining ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'}`}>
                    {user.isTraining ? 'VIRTUAL' : 'REAL'}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge 
                    variant="secondary" 
                    className={`text-[10px] px-1.5 py-0 ${user.assignmentType === 'manual' ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'}`}
                  >
                    {user.assignmentType === 'manual' ? 'MANUAL' : 'AUTO'}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">{user.group}</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <Badge className={`text-[10px] px-2 py-0.5 ${membershipBadgeColor[user.membership]}`}>
                  {MEMBERSHIP_LABELS[user.membership].toUpperCase()}
                </Badge>
                <span className={`text-[11px] font-bold ${cardSubmitted >= cardMax ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {cardSubmitted}/{cardMax}
                </span>
              </div>
            </button>
          );
        };

        const renderReferrerInfoCard = (info: { name: string; username: string; membership: string; invCode: string }) => (
          <div className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 text-left">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0 text-white font-bold text-xs">
              {info.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-sm text-foreground truncate">{info.name}</p>
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">REAL</Badge>
              </div>
              <p className="text-xs text-muted-foreground">@{info.username} · <span className="italic">Not assigned</span></p>
            </div>
            <Badge className={`text-[10px] px-2 py-0.5 shrink-0 ${membershipBadgeColor[(info.membership as MembershipLevel) || 'normal']}`}>
              {MEMBERSHIP_LABELS[(info.membership as MembershipLevel) || 'normal'].toUpperCase()}
            </Badge>
          </div>
        );

        return (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-3">
              <div className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <h3 className="font-semibold text-sm text-foreground">Real Accounts</h3>
                <span className="text-xs text-muted-foreground">({realAccounts.length})</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <h3 className="font-semibold text-sm text-foreground">Virtual Accounts</h3>
                <span className="text-xs text-muted-foreground">({virtualAccounts.length})</span>
              </div>
            </div>
            <div className="rounded-xl border bg-card divide-y">
              {rows.map((row, idx) => {
                if (row.type === 'pair') {
                  return (
                    <div key={`pair-${idx}`} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground mb-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px] px-2 py-0.5">INVITATION PAIR</Badge>
                          <span>Tap to choose real or virtual account</span>
                        </div>
                        <span className="font-mono">Code used: {row.invitationCode}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>{renderUserCard(row.real)}</div>
                        <div>{renderUserCard(row.virtual)}</div>
                      </div>
                    </div>
                  );
                }
                if (row.type === 'pair-info') {
                  return (
                    <div key={`pair-info-${idx}`} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground mb-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px] px-2 py-0.5">INVITATION PAIR</Badge>
                          <span>Referrer not assigned</span>
                        </div>
                        <span className="font-mono">Code used: {row.invitationCode}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>{renderReferrerInfoCard(row.referrerInfo)}</div>
                        <div>{renderUserCard(row.virtual)}</div>
                      </div>
                    </div>
                  );
                }
                // single
                const u = row.user;
                return (
                  <div key={`single-${idx}`} className="px-4 py-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {!u.isTraining ? (
                        <>{renderUserCard(u)}<div /></>
                      ) : (
                        <><div />{renderUserCard(u)}</>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {realAccounts.length === 0 && virtualAccounts.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No accounts assigned</p>
            )}
          </div>
        );
      })()}

      {/* Task Detail Dialog */}
      <Dialog open={!!selectedTaskUser} onOpenChange={() => setSelectedTaskUser(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          {selectedTaskUser && (() => {
            const user = assignedUsers.find(u => u.userId === selectedTaskUser.userId) || selectedTaskUser;
            const liveBalance = getLiveBalance(user.userId);
            const liveOnHold = getLiveOnHold(user.userId);
            const liveSubmitted = getLiveSubmitted(user.userId);
            const hasNegative = liveBalance < 0;
            const target = getUpgradeTarget(user.userId);
            return (
              <div className="space-y-4">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <User className="h-5 w-5" />
                    {user.userName}
                    <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                      {user.isTraining ? 'Virtual/Training' : 'Real Account'}
                    </Badge>
                    <Badge className={`text-[10px] px-2 py-0.5 ${membershipBadgeColor[user.membership]}`}>
                      VIP Level {['normal','silver','gold','platinum','diamond'].indexOf(user.membership) + 1}
                    </Badge>
                  </DialogTitle>
                </DialogHeader>

                {/* Stats */}
                <div className="grid grid-cols-2 gap-3">
                  <div className={`rounded-lg p-3 text-center ${hasNegative ? 'bg-red-50 dark:bg-red-950/30' : 'bg-blue-50 dark:bg-blue-950/30'}`}>
                    <p className={`text-xs font-medium ${hasNegative ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'}`}>Balance</p>
                    <p className={`text-lg font-bold ${hasNegative ? 'text-red-700 dark:text-red-300' : 'text-blue-700 dark:text-blue-300'}`}>
                      {hasNegative ? '-' : ''}${Math.abs(liveBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-3 text-center">
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">On Hold</p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-300">${liveOnHold.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                  </div>
                  <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-3 text-center">
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Total Submitted</p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{liveSubmitted} / {Math.min(user.maxSubmissions, MEMBERSHIP_LIMITS[user.membership])}</p>
                  </div>
                  <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-3 text-center">
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Exclusive Tasks</p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{user.premiumTasks}</p>
                  </div>
                </div>

                {/* Upgrade target */}
                {target && (
                  <div className="px-3 py-2 rounded-lg bg-purple-50 dark:bg-purple-950/30 flex items-center justify-between">
                    <p className="text-xs font-medium text-purple-700 dark:text-purple-300">
                      ⬆ Upgrade required to <span className="font-bold">{MEMBERSHIP_LABELS[target.targetLevel]}</span>
                    </p>
                    <Button size="sm" variant="ghost" className="h-6 text-xs text-purple-600 hover:text-purple-800 px-2" onClick={() => { clearUpgradeTarget(user.userId); setStorageVersion(v => v + 1); toast.success('Upgrade target removed'); }}>
                      Remove
                    </Button>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" className="h-8 bg-green-600 hover:bg-green-700 text-white text-xs px-3 gap-1" onClick={() => {
                    setAddPremiumUserId(user.userId);
                    setAddPremiumProductId('');
                    setAddPremiumPosition('');
                    setAddPremiumPrice1('');
                    setAddPremiumPrice2('');
                    setAddPremiumCommission('');
                    setAddPremiumOpen(true);
                  }}>
                    <Plus className="h-3.5 w-3.5" /> Add Exclusive
                  </Button>
                  <Button size="sm" className="h-8 bg-amber-500 hover:bg-amber-600 text-white text-xs px-3 gap-1" onClick={() => handleClearNegative(user.userId)}>
                    <XCircle className="h-3.5 w-3.5" /> Clear Negative
                  </Button>
                  <Button size="sm" className="h-8 bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 gap-1" onClick={() => handleClearRecord(user.userId)}>
                    <FileX className="h-3.5 w-3.5" /> Clear Record
                  </Button>
                  <Button size="sm" variant="destructive" className="h-8 text-xs px-3 gap-1" onClick={() => handleDelete(user.userId)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                  <Button size="sm" className="h-8 bg-purple-600 hover:bg-purple-700 text-white text-xs px-3 gap-1" onClick={() => {
                    setUpgradeTargetUserId(user.userId);
                    setUpgradeTargetLevel('');
                    setUpgradeTargetOpen(true);
                  }}>
                    <ArrowUpCircle className="h-3.5 w-3.5" /> Set Upgrade
                  </Button>
                  <Button size="sm" className="h-8 bg-cyan-600 hover:bg-cyan-700 text-white text-xs px-3 gap-1" onClick={() => {
                    setUpgradeDirectUserId(user.userId);
                    setUpgradeDirectLevel('');
                    setUpgradeDirectOpen(true);
                  }}>
                    <ArrowUpCircle className="h-3.5 w-3.5" /> Upgrade
                  </Button>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="sm:max-w-md">
          {/* Step 1: Select Users */}
          {step === 1 && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-bold">Step 1: Select Users</DialogTitle>
              </DialogHeader>
              <div className="space-y-2 mt-2">
                {renderSelectedUsersBalanceSummary()}
                <Label className="font-semibold text-sm">Select Users</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={userPickerSearch}
                    onChange={(e) => setUserPickerSearch(e.target.value)}
                    placeholder="Search by username or referral code"
                    className="pl-10"
                  />
                </div>
                <div className="max-h-[300px] overflow-y-auto space-y-1 border rounded-lg p-2">
                  {filteredWizardUsers.map(u => (
                    <label key={u.id} className="flex items-center justify-between p-2 hover:bg-muted/50 rounded cursor-pointer">
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={selectedUserIds.includes(u.id)}
                          onCheckedChange={() => toggleUser(u.id)}
                        />
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{u.name}</span>
                            <Badge variant="secondary" className="text-[10px] px-2 py-0.5">
                              {u.isTraining ? 'VIRTUAL' : 'REAL'}
                            </Badge>
                          </div>
                          <span className="text-[11px] text-muted-foreground">Balance: ${Number(u.balance).toFixed(2)}</span>
                        </div>
                      </div>
                      <Badge className={`text-[10px] px-2 py-0.5 ${membershipBadgeColor[u.membership]}`}>
                        VIP {['normal','silver','gold','platinum','diamond'].indexOf(u.membership) + 1}
                      </Badge>
                    </label>
                  ))}
                  {filteredWizardUsers.length === 0 && (
                    <div className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                      No users found for that username or referral code.
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{selectedUserIds.length} user(s) selected</p>
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setWizardOpen(false)} className="flex-1">Cancel</Button>
                <Button
                  onClick={() => {
                    if (selectedUserIds.length === 0) { toast.error('Select at least one user'); return; }
                    if (!allSameLevel) { toast.error('All selected users must be the same membership level'); return; }
                    setStep(2);
                  }}
                  className="flex-1 bg-[hsl(190,80%,50%)] hover:bg-[hsl(190,80%,45%)] text-white"
                >
                  Next
                </Button>
              </DialogFooter>
            </>
          )}

          {/* Step 2: Select Group */}
          {step === 2 && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-bold">Step 2: Select Group</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 mt-2">
                {renderSelectedUsersBalanceSummary()}
                <div className="bg-blue-50 dark:bg-blue-950/30 rounded-lg p-2.5 text-sm text-blue-700 dark:text-blue-300">
                  {selectedUserIds.length} user(s) selected — {selectedLevel ? MEMBERSHIP_LABELS[selectedLevel] : ''} Level
                </div>
                <div className="space-y-1.5">
                  <Label className="font-semibold text-sm">Select Group</Label>
                  <Select value={selectedGroup} onValueChange={setSelectedGroup}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a group" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableGroups.map(g => (
                        <SelectItem key={g} value={g}>{g}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setStep(1)} className="flex-1">Back</Button>
                <Button
                  onClick={() => {
                    if (!selectedGroup) { toast.error('Select a group'); return; }
                    setStep(3);
                  }}
                  className="flex-1 bg-[hsl(190,80%,50%)] hover:bg-[hsl(190,80%,45%)] text-white"
                >
                  Next
                </Button>
              </DialogFooter>
            </>
          )}

          {/* Step 3: Exclusive Product (Optional) */}
          {step === 3 && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-bold">Step 3: Exclusive Product (Optional)</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 mt-2">
                {renderSelectedUsersBalanceSummary()}
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={premiumEnabled}
                    onCheckedChange={(c) => setPremiumEnabled(!!c)}
                    id="premium-toggle"
                  />
                  <Label htmlFor="premium-toggle" className="text-sm cursor-pointer">Add an exclusive product</Label>
                </div>

                {premiumEnabled && (
                  <div className="space-y-3 border rounded-lg p-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">Exclusive Product ({selectedLevel ? MEMBERSHIP_LABELS[selectedLevel] : ''} level)</Label>
                      <div className="space-y-2 rounded-md border p-2">
                        {levelPremiumProducts.map((product) => (
                          <label key={product.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
                            <Checkbox
                              checked={premiumProductIds.includes(product.id)}
                              onCheckedChange={(checked) => {
                                setPremiumProductIds((current) => checked
                                  ? [...current, product.id]
                                  : current.filter((id) => id !== product.id));
                                if (checked && !premiumProductId) {
                                  setPremiumProductId(product.id);
                                  setPremiumPrice1(product.price.toString());
                                  setPremiumPrice2((product.price2 || 0).toString());
                                  setPremiumCommission(product.commission.toString());
                                }
                              }}
                            />
                            <span className="text-sm">{product.name}</span>
                          </label>
                        ))}
                      </div>
                      {levelPremiumProducts.length === 0 && (
                        <p className="text-xs text-destructive">No exclusive products for this level. Add them in the Product Warehouse.</p>
                      )}
                    </div>

                    {/* Combo preview */}
                    {(() => {
                      const selP = levelPremiumProducts.find(p => p.id === premiumProductId);
                      if (!selP) return null;
                      const p1 = parseFloat(premiumPrice1) || 0;
                      const totalAmount = p1;
                      const comm = parseFloat(premiumCommission) || 0;
                      const profit = totalAmount * comm / 100;
                      return (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800 p-3 space-y-2">
                          <Badge className="bg-amber-500 text-white text-[10px]">EXCLUSIVE</Badge>
                          <div className="flex items-center gap-3">
                            <img src={selP.image} alt={selP.name} className="w-12 h-12 rounded object-cover bg-muted" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold truncate">{selP.name}</p>
                              <Input type="number" min="0" step="0.01" value={premiumPrice1} onChange={e => setPremiumPrice1(e.target.value)} className="h-7 text-xs w-28 mt-1" />
                            </div>
                          </div>
                          <div className="border-t border-amber-200 dark:border-amber-800 pt-2 space-y-1">
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <Label className="text-xs font-medium">Position</Label>
                                <Input type="number" min="1" max="55" value={premiumPosition} onChange={e => setPremiumPosition(e.target.value)} className="h-8 text-sm" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs font-medium">Commission (%)</Label>
                                <Input type="number" min="0" step="0.1" value={premiumCommission} onChange={e => setPremiumCommission(e.target.value)} className="h-8 text-sm" />
                              </div>
                            </div>
                            <p className="text-xs font-bold text-green-600">
                              Cost: ${totalAmount.toFixed(2)} · Profit: ${profit.toFixed(2)}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setStep(2)} className="flex-1">Back</Button>
                <Button
                  onClick={handleAssign}
                  className="flex-1 bg-[hsl(190,80%,50%)] hover:bg-[hsl(190,80%,45%)] text-white"
                >
                  Assign
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Exclusive Task Dialog */}
      <Dialog open={addPremiumOpen} onOpenChange={setAddPremiumOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Add Exclusive Task</DialogTitle>
          </DialogHeader>
          {(() => {
            const targetUser = assignedUsers.find(a => a.userId === addPremiumUserId);
            const userLevel = targetUser?.membership || 'normal';
            const products = getPremiumProductsForLevel(userLevel);
            const selectedP = products.find(p => p.id === addPremiumProductId);
            const currentBalance = getLiveBalance(addPremiumUserId);
            return (
              <div className="space-y-3 mt-2">
                <p className="text-sm text-muted-foreground">
                  Adding exclusive task for <span className="font-bold text-foreground">{targetUser?.userName}</span>
                </p>
                <div className="rounded-md border border-border bg-muted/40 px-3 py-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Current Balance</span>
                  <span className={`text-sm font-bold ${currentBalance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    ${currentBalance.toFixed(2)}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Exclusive Product ({MEMBERSHIP_LABELS[userLevel]})</Label>
                  <Select value={addPremiumProductId} onValueChange={(id) => {
                    setAddPremiumProductId(id);
                    const p = products.find(pp => pp.id === id);
                    if (p) {
                      setAddPremiumPrice1(p.price.toString());
                      setAddPremiumPrice2((p.price2 || 0).toString());
                      setAddPremiumCommission(p.commission.toString());
                    }
                  }}>
                    <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                    <SelectContent>
                      {products.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Combo preview */}
                {selectedP && (() => {
                  const p1 = parseFloat(addPremiumPrice1) || 0;
                  const totalAmount = p1;
                  const comm = parseFloat(addPremiumCommission) || 0;
                  const profit = totalAmount * comm / 100;
                  return (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800 p-3 space-y-2">
                      <Badge className="bg-amber-500 text-white text-[10px]">EXCLUSIVE</Badge>
                      <div className="flex items-center gap-3">
                        <img src={selectedP.image} alt={selectedP.name} className="w-12 h-12 rounded object-cover bg-muted" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{selectedP.name}</p>
                          <Input type="number" min="0" step="0.01" value={addPremiumPrice1} onChange={e => setAddPremiumPrice1(e.target.value)} className="h-7 text-xs w-28 mt-1" />
                        </div>
                      </div>
                      <div className="border-t border-amber-200 dark:border-amber-800 pt-2 space-y-1">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-xs font-medium">Position</Label>
                            <Input type="number" min="1" value={addPremiumPosition} onChange={e => setAddPremiumPosition(e.target.value)} placeholder="e.g. next" className="h-8 text-sm" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-medium">Commission (%)</Label>
                            <Input type="number" value={addPremiumCommission} onChange={e => setAddPremiumCommission(e.target.value)} className="h-8 text-sm" />
                          </div>
                        </div>
                        <p className="text-xs font-bold text-green-600">
                          Cost: ${totalAmount.toFixed(2)} · Profit: ${profit.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setAddPremiumOpen(false)} className="flex-1">Cancel</Button>
            <Button className="flex-1 bg-green-600 hover:bg-green-700 text-white" onClick={handleAddPremium}>
              Add Exclusive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Set Upgrade Target Dialog */}
      <Dialog open={upgradeTargetOpen} onOpenChange={setUpgradeTargetOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Set Upgrade Target</DialogTitle>
          </DialogHeader>
          {(() => {
            const targetUser = assignedUsers.find(a => a.userId === upgradeTargetUserId);
            const userLevel = targetUser?.membership || 'normal';
            const nextLevels = getNextLevels(userLevel);
            return (
              <div className="space-y-3 mt-2">
                <p className="text-sm text-muted-foreground">
                  Set a required upgrade for <span className="font-bold text-foreground">{targetUser?.userName}</span> (currently {MEMBERSHIP_LABELS[userLevel]}).
                  The user will not be able to submit tasks until they upgrade.
                </p>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Target Level</Label>
                  <Select value={upgradeTargetLevel} onValueChange={setUpgradeTargetLevel}>
                    <SelectTrigger><SelectValue placeholder="Select target level" /></SelectTrigger>
                    <SelectContent>
                      {nextLevels.map(level => (
                        <SelectItem key={level} value={level}>{MEMBERSHIP_LABELS[level]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {nextLevels.length === 0 && (
                  <p className="text-xs text-muted-foreground">This user is already at the highest level.</p>
                )}
              </div>
            );
          })()}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setUpgradeTargetOpen(false)} className="flex-1">Cancel</Button>
            <Button className="flex-1 bg-purple-600 hover:bg-purple-700 text-white" onClick={() => {
              if (!upgradeTargetLevel) { toast.error('Select a target level'); return; }
              setUpgradeTarget(upgradeTargetUserId, upgradeTargetLevel as MembershipLevel);
              setUpgradeTargetOpen(false);
              setStorageVersion(v => v + 1);
              toast.success(`Upgrade target set. User must upgrade to ${MEMBERSHIP_LABELS[upgradeTargetLevel as MembershipLevel]} before submitting tasks.`);
            }}>
              Set Target
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Direct Upgrade Dialog */}
      <Dialog open={upgradeDirectOpen} onOpenChange={setUpgradeDirectOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Upgrade Membership</DialogTitle>
          </DialogHeader>
          {(() => {
            const targetUser = assignedUsers.find(a => a.userId === upgradeDirectUserId);
            const userLevel = targetUser?.membership || 'normal';
            const allLevels: MembershipLevel[] = ['normal', 'silver', 'gold', 'platinum', 'diamond'];
            return (
              <div className="space-y-3 mt-2">
                <p className="text-sm text-muted-foreground">
                  Instantly upgrade <span className="font-bold text-foreground">{targetUser?.userName}</span> (currently {MEMBERSHIP_LABELS[userLevel]}).
                </p>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">New Level</Label>
                  <Select value={upgradeDirectLevel} onValueChange={setUpgradeDirectLevel}>
                    <SelectTrigger><SelectValue placeholder="Select level" /></SelectTrigger>
                    <SelectContent>
                      {allLevels.filter(l => l !== userLevel).map(level => (
                        <SelectItem key={level} value={level}>{MEMBERSHIP_LABELS[level]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          })()}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setUpgradeDirectOpen(false)} className="flex-1">Cancel</Button>
            <Button className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white" onClick={async () => {
              if (!upgradeDirectLevel) { toast.error('Select a level'); return; }
              const { data, error } = await supabase.functions.invoke('admin-update-profile', {
                body: {
                  userId: upgradeDirectUserId,
                  updates: { membership: upgradeDirectLevel },
                },
              });
              if (data?.success) {
                // Update local state
                setAssignedUsers(prev => prev.map(a => a.userId === upgradeDirectUserId ? { ...a, membership: upgradeDirectLevel as MembershipLevel, maxSubmissions: MEMBERSHIP_LIMITS[upgradeDirectLevel as MembershipLevel] } : a));
                await loadCloudData();
                setUpgradeDirectOpen(false);
                toast.success(`User upgraded to ${MEMBERSHIP_LABELS[upgradeDirectLevel as MembershipLevel]}!`);
              } else {
                toast.error('Failed to upgrade user');
              }
            }}>
              Upgrade Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
