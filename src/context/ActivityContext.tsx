import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { loadPlatformSetting, savePlatformSetting, subscribePlatformSetting } from '@/lib/contentStore';

export interface CheckInMilestone {
  day: number;
  reward: string;
}

export interface MembershipRow {
  level: string;
  deposit: string;
  dailyTasks: number;
  commission: string;
}

export interface EmployeeLevel {
  level: string;
  perks: string[];
}

export interface ActivityData {
  checkInProgram: CheckInMilestone[];
  checkInTerms: string;
  membershipData: MembershipRow[];
  employeeLevels: EmployeeLevel[];
}

const defaultData: ActivityData = {
  checkInProgram: [
    { day: 3, reward: '$500' },
    { day: 5, reward: '$1,000' },
    { day: 15, reward: '$1,500' },
    { day: 30, reward: '$2,000' },
  ],
  checkInTerms: 'Every user is required to complete 2 sets a day to be entitled for this program. Withdrawable incentives are to be credited to your account consecutively 3, 5, 15 & 30 days.',
  membershipData: [
    { level: 'Normal', deposit: '$99', dailyTasks: 30, commission: '0.50%' },
    { level: 'Silver', deposit: '$399', dailyTasks: 35, commission: '0.75%' },
    { level: 'Gold', deposit: '$999', dailyTasks: 40, commission: '1.00%' },
    { level: 'Platinum', deposit: '$3,999', dailyTasks: 45, commission: '1.25%' },
    { level: 'Diamond', deposit: '$7,999', dailyTasks: 50, commission: '1.50%' },
  ],
  employeeLevels: [
    { level: 'Normal', perks: ['Normal users are assigned general usage access to data collection', 'Applicable to most data collection situations of light to medium level of usage involving the Products', 'Profits of 0.50% per Product - 30 products per set', 'No access to other premium features'] },
    { level: 'Silver', perks: ['Silver users are assigned general usage access to data collection', 'Applicable to most data collection situations of light to medium level of usage involving the Products', 'Profits of 0.75% per Product - 35 products per set', 'No access to other premium features'] },
    { level: 'Gold', perks: ['Gold users are assigned general usage access to data collection', 'Applicable to most data collection situations of light to medium level of usage involving the Products', 'Profits of 1.00% per Product - 40 products per set', 'No access to other premium features'] },
    { level: 'Platinum', perks: ['Platinum users are assigned general usage access to data collection', 'Applicable to most data collection situations of light to medium level of usage involving the Products', 'Profits of 1.25% per Product - 45 products per set', 'No access to other premium features'] },
    { level: 'Diamond', perks: ['Diamond users are assigned general usage access to data collection', 'Applicable to most data collection situations of light to medium level of usage involving the Products', 'Profits of 1.50% per Product - 50 products per set', 'No access to other premium features'] },
  ],
};

const STORAGE_KEY = 'activity-data-v6';
const ACTIVITY_SCHEMA_VERSION = 2;

function normalizeActivityData(value: unknown): ActivityData {
  const parsed = (typeof value === 'object' && value !== null ? value : {}) as Partial<ActivityData> & { schemaVersion?: number };
  const hasCurrentSchema = parsed.schemaVersion === ACTIVITY_SCHEMA_VERSION;

  return {
    checkInProgram: Array.isArray(parsed.checkInProgram) && parsed.checkInProgram.length ? parsed.checkInProgram : defaultData.checkInProgram,
    checkInTerms: typeof parsed.checkInTerms === 'string' && parsed.checkInTerms.trim() ? parsed.checkInTerms : defaultData.checkInTerms,
    membershipData: hasCurrentSchema && Array.isArray(parsed.membershipData) && parsed.membershipData.length ? parsed.membershipData : defaultData.membershipData,
    employeeLevels: hasCurrentSchema && Array.isArray(parsed.employeeLevels) && parsed.employeeLevels.length ? parsed.employeeLevels : defaultData.employeeLevels,
  };
}

interface ActivityContextType {
  data: ActivityData;
  updateData: (newData: ActivityData) => Promise<void>;
}

const ActivityContext = createContext<ActivityContextType | undefined>(undefined);

export function ActivityProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ActivityData>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? normalizeActivityData(JSON.parse(stored)) : defaultData;
    } catch {
      return defaultData;
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, schemaVersion: ACTIVITY_SCHEMA_VERSION }));
    window.dispatchEvent(new CustomEvent('activity-data-updated'));
  }, [data]);

  useEffect(() => {
    let active = true;
    loadPlatformSetting<unknown>('activity_data', null)
      .then((saved) => {
        if (active && saved) setData(normalizeActivityData(saved));
      })
      .catch((error) => console.error('Failed to load activity settings:', error));

    const unsubscribe = subscribePlatformSetting<unknown>('activity_data', (saved) => {
      if (active && saved) setData(normalizeActivityData(saved));
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handler = () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) setData(normalizeActivityData(JSON.parse(stored)));
      } catch {}
    };
    window.addEventListener('storage', handler);
    window.addEventListener('activity-data-updated', handler);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener('activity-data-updated', handler);
    };
  }, []);

  return (
    <ActivityContext.Provider value={{
      data,
      updateData: async (newData) => {
        await savePlatformSetting('activity_data', { ...newData, schemaVersion: ACTIVITY_SCHEMA_VERSION });
        setData(newData);
      },
    }}>
      {children}
    </ActivityContext.Provider>
  );
}

export function useActivity() {
  const ctx = useContext(ActivityContext);
  if (!ctx) throw new Error('useActivity must be used within ActivityProvider');
  return ctx;
}
