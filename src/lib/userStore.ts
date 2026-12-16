import type { User, MembershipLevel } from '@/types/membership';
import { supabase } from '@/integrations/supabase/client';

// Super admin account — cannot be deleted
const DEFAULT_SUPER_ADMIN: User & { invitationCode: string } = {
  id: 'superadmin-001',
  name: 'Super Admin',
  username: 'Superadmin',
  email: 'admin@tecknick.org',
  role: 'admin',
  membership: 'diamond',
  joinedAt: '2024-01-01',
  invitationCode: 'SHADMIN01',
};

export const SUPER_ADMIN_LOGIN_EMAIL = DEFAULT_SUPER_ADMIN.email;

const STORAGE_KEY = 'dm_registered_users';
const SUPER_ADMIN_STORAGE_KEY = 'dm_super_admin';
const BONUS_SETTINGS_KEY = 'dm_registration_bonus';

// Demo-only credentials reset when the page is refreshed.
const demoCredentials = new Map<string, { password: string; transactionPassword: string }>();

export function getDemoCredentials(userId: string, transactionPassword = '000000') {
  const current = demoCredentials.get(userId) ?? { password: '000000', transactionPassword };
  demoCredentials.set(userId, current);
  return current;
}

export function setDemoCredentials(userId: string, updates: Partial<{ password: string; transactionPassword: string }>) {
  const current = getDemoCredentials(userId);
  const next = { ...current, ...updates };
  demoCredentials.set(userId, next);
  return next;
}

export interface SuperAdminData {
  name: string;
  username: string;
  email: string;
  invitationCode: string;
}

export interface RegistrationBonusSettings {
  enabled: boolean;
  amount: number;
}

// Get super admin data (with overrides from localStorage)
export function getSuperAdmin(): User & { invitationCode: string } {
  try {
    const saved = localStorage.getItem(SUPER_ADMIN_STORAGE_KEY);
    if (saved) {
      const overrides = JSON.parse(saved);
      return { ...DEFAULT_SUPER_ADMIN, ...overrides, email: SUPER_ADMIN_LOGIN_EMAIL };
    }
  } catch {}
  return { ...DEFAULT_SUPER_ADMIN };
}

// For backward compat
export const SUPER_ADMIN = getSuperAdmin();

// Registration bonus settings
export function getRegistrationBonus(): RegistrationBonusSettings {
  try {
    const saved = localStorage.getItem(BONUS_SETTINGS_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return { enabled: false, amount: 0 };
}

export function saveRegistrationBonus(settings: RegistrationBonusSettings): void {
  localStorage.setItem(BONUS_SETTINGS_KEY, JSON.stringify(settings));
}

export interface RegisteredUser extends User {
  password: string;
  transactionPassword: string;
  phone?: string;
  balance: number;
  creditScore: number;
  referredBy?: string;
  invitationCode: string;
  location?: string;
  status: 'active' | 'suspended';
}

function generateInvitationCode(): string {
  return 'SH' + Math.random().toString(36).slice(2, 8).toUpperCase();
}

// Get all registered users from localStorage
export function getRegisteredUsers(): RegisteredUser[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

// Save registered users to localStorage
export function saveRegisteredUsers(users: RegisteredUser[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

// Register a new user
export function registerUser(data: {
  name: string;
  username: string;
  email: string;
  password: string;
  transactionPassword: string;
  referralCode?: string;
}): RegisteredUser {
  const users = getRegisteredUsers();
  const bonus = getRegistrationBonus();
  const newUser: RegisteredUser = {
    id: Date.now().toString(),
    name: data.name,
    username: data.username,
    email: data.email,
    role: 'user',
    membership: 'normal',
    joinedAt: new Date().toISOString().split('T')[0],
    password: data.password,
    transactionPassword: data.transactionPassword,
    phone: '',
    balance: bonus.enabled ? bonus.amount : 0,
    creditScore: 0,
    referredBy: data.referralCode || '',
    invitationCode: generateInvitationCode(),
    location: '',
    status: 'active',
  };
  users.push(newUser);
  saveRegisteredUsers(users);
  return newUser;
}

// Update a registered user
export function updateRegisteredUser(userId: string, updates: Partial<RegisteredUser>): RegisteredUser | null {
  const users = getRegisteredUsers();
  const idx = users.findIndex(u => u.id === userId);
  if (idx === -1) return null;
  users[idx] = { ...users[idx], ...updates };
  saveRegisteredUsers(users);
  return users[idx];
}

// Delete a registered user (super admin cannot be deleted)
export function deleteRegisteredUser(userId: string): boolean {
  if (isSuperAdmin(userId)) return false;
  const users = getRegisteredUsers();
  const filtered = users.filter(u => u.id !== userId);
  if (filtered.length === users.length) return false;
  saveRegisteredUsers(filtered);
  return true;
}

// Check if a user ID is the super admin
export function isSuperAdmin(userId: string): boolean {
  return userId === getSuperAdmin().id;
}

// Get all users for admin views (registered users only, no super admin in user list)
export function getAllUsers(): RegisteredUser[] {
  return getRegisteredUsers();
}

// ─── Deposit Wallet Addresses ───
const WALLET_ADDRESSES_KEY = 'dm_wallet_addresses';

export interface DepositWalletAddresses {
  btc: string;
  eth: string;
  usdt_trc: string;
  usdt_erc: string;
  bnb: string;
}

const defaultWalletAddresses: DepositWalletAddresses = {
  btc: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
  eth: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  usdt_trc: 'TN2YqU6VPnMBKbp6GbZKpNcAqJx7ZwGh9A',
  usdt_erc: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  bnb: 'bnb1grpf0955h0ykzq3ar5nmum7y6gdfl6lxfn46h2',
};

export function getWalletAddresses(): DepositWalletAddresses {
  try {
    const data = localStorage.getItem(WALLET_ADDRESSES_KEY);
    return data ? JSON.parse(data) : defaultWalletAddresses;
  } catch { return defaultWalletAddresses; }
}

export function saveWalletAddresses(addresses: DepositWalletAddresses) {
  localStorage.setItem(WALLET_ADDRESSES_KEY, JSON.stringify(addresses));
}

// ─── WhatsApp Number ───
const WHATSAPP_KEY = 'dm_whatsapp_number';

export function getWhatsAppNumber(): string {
  return localStorage.getItem(WHATSAPP_KEY) || '';
}

export async function saveWhatsAppNumber(number: string) {
  localStorage.setItem(WHATSAPP_KEY, number);
  await supabase.from('platform_settings').upsert(
    { key: 'whatsapp_number', value: JSON.stringify(number), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
}

export async function loadWhatsAppNumber(): Promise<string> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'whatsapp_number').maybeSingle();
  const val = data?.value ? (typeof data.value === 'string' ? data.value : JSON.stringify(data.value)).replace(/^"|"$/g, '') : '';
  if (val) localStorage.setItem(WHATSAPP_KEY, val);
  return val;
}

const TELEGRAM_KEY = 'dm_telegram_username';

export function getTelegramUsername(): string {
  return localStorage.getItem(TELEGRAM_KEY) || '';
}

export async function saveTelegramUsername(username: string) {
  localStorage.setItem(TELEGRAM_KEY, username);
  await supabase.from('platform_settings').upsert(
    { key: 'telegram_username', value: JSON.stringify(username), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
}

export async function loadTelegramUsername(): Promise<string> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'telegram_username').maybeSingle();
  const val = data?.value ? (typeof data.value === 'string' ? data.value : JSON.stringify(data.value)).replace(/^"|"$/g, '') : '';
  if (val) localStorage.setItem(TELEGRAM_KEY, val);
  return val;
}

// ─── Trial Bonus (global, $250 promo for new signups) ───
const TRIAL_BONUS_KEY = 'dm_trial_bonus_enabled';
const TRIAL_BONUS_AMOUNT_KEY = 'dm_trial_bonus_amount';
export const DEFAULT_TRIAL_BONUS_AMOUNT = 300;
export const TRIAL_BONUS_AMOUNT = DEFAULT_TRIAL_BONUS_AMOUNT;

export function getTrialBonusEnabled(): boolean {
  const v = localStorage.getItem(TRIAL_BONUS_KEY);
  if (v === null) return true; // default ON
  return v === '1';
}

export async function saveTrialBonusEnabled(enabled: boolean) {
  localStorage.setItem(TRIAL_BONUS_KEY, enabled ? '1' : '0');
  await supabase.from('platform_settings').upsert(
    { key: 'trial_bonus_enabled', value: JSON.stringify(enabled), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
}

export async function loadTrialBonusEnabled(): Promise<boolean> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'trial_bonus_enabled').maybeSingle();
  const raw = data?.value;
  let enabled = true; // default ON
  if (raw !== undefined && raw !== null) {
    enabled = raw === true || raw === 'true' || (typeof raw === 'string' && raw.replace(/^"|"$/g, '') === 'true');
  }
  localStorage.setItem(TRIAL_BONUS_KEY, enabled ? '1' : '0');
  return enabled;
}

export function getTrialBonusAmount(): number {
  const v = Number(localStorage.getItem(TRIAL_BONUS_AMOUNT_KEY));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_TRIAL_BONUS_AMOUNT;
}

export async function saveTrialBonusAmount(amount: number) {
  localStorage.setItem(TRIAL_BONUS_AMOUNT_KEY, String(amount));
  await supabase.from('platform_settings').upsert(
    { key: 'trial_bonus_amount', value: JSON.stringify(amount), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
}

export async function loadTrialBonusAmount(): Promise<number> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'trial_bonus_amount').maybeSingle();
  const raw = data?.value;
  let amount = DEFAULT_TRIAL_BONUS_AMOUNT;
  if (typeof raw === 'number') amount = raw;
  else if (typeof raw === 'string') {
    const n = Number(raw.replace(/^"|"$/g, ''));
    if (Number.isFinite(n) && n > 0) amount = n;
  }
  localStorage.setItem(TRIAL_BONUS_AMOUNT_KEY, String(amount));
  return amount;
}

// ─── Training Accounts ───
const TRAINING_KEY = 'dm_training_accounts';

export interface TrainingAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  password: string;
  transactionPassword: string;
  role: 'user';
  membership: MembershipLevel;
  joinedAt: string;
  balance: number;
  isTraining: true;
  status: 'active' | 'suspended';
  invitationCode: string;
  referredBy?: string;
}

// Resolve a referral code to the account name (checks super admin, registered users, and training accounts)
export function resolveReferrer(code: string): string | null {
  if (!code) return null;
  const superAdmin = getSuperAdmin();
  if (superAdmin.invitationCode === code) return superAdmin.name;
  const users = getRegisteredUsers();
  const foundUser = users.find(u => u.invitationCode === code);
  if (foundUser) return foundUser.name;
  const training = getTrainingAccounts();
  const foundTraining = training.find(t => t.invitationCode === code);
  if (foundTraining) return foundTraining.name;
  return null;
}

// Credit referrer 20% of product profit
export function creditReferrer(referralCode: string, profitAmount: number): void {
  if (!referralCode || profitAmount <= 0) return;
  const commission = profitAmount * 0.2;
  // Check registered users
  const users = getRegisteredUsers();
  const userIdx = users.findIndex(u => u.invitationCode === referralCode);
  if (userIdx !== -1) {
    users[userIdx].balance += commission;
    saveRegisteredUsers(users);
    return;
  }
  // Check training accounts
  const accounts = getTrainingAccounts();
  const trainIdx = accounts.findIndex(t => t.invitationCode === referralCode);
  if (trainIdx !== -1) {
    accounts[trainIdx].balance += commission;
    saveTrainingAccounts(accounts);
  }
}

export function getTrainingAccounts(): TrainingAccount[] {
  try {
    const data = localStorage.getItem(TRAINING_KEY);
    return data ? JSON.parse(data) : [];
  } catch { return []; }
}

export function saveTrainingAccounts(accounts: TrainingAccount[]) {
  localStorage.setItem(TRAINING_KEY, JSON.stringify(accounts));
}
