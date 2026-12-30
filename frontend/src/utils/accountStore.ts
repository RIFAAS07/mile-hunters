import type { GoalType, UserProfile } from '../types';
import { calculateAgeFromDob } from './dietPlan';

/**
 * Multi-user account registry for offline / standalone Android APK mode.
 * Each User ID gets its own password hash (salted SHA-256) and its own
 * isolated data namespace in localStorage so family members on one phone
 * each keep completely separate workouts, alarms, schedule, meals, water & BMI!
 */

const ACCOUNTS_KEY = 'morning_stride_accounts_v1';
const ACTIVE_SESSION_KEY = 'morning_stride_active_user_id_v1';

export interface StoredAccount {
  id: number;
  username: string;
  passwordHash: string;
  salt: string;
  profile: UserProfile;
}

export interface RegisterAccountInput {
  username: string;
  password: string;
  name: string;
  dob: string;
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  goal_type: GoalType;
  gender: 'male' | 'female' | 'other';
  activity_level: 'sedentary' | 'light' | 'moderate' | 'active';
}

function simpleHash(input: string): string {
  // Deterministic non-blocking hash fallback for HTTP WebView contexts where subtle crypto may differ
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  try {
    if (window.crypto?.subtle) {
      const enc = new TextEncoder().encode(`${salt}:${password}`);
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  return simpleHash(`${salt}:${password}`);
}

export function loadAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: StoredAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getActiveUserId(): string | null {
  return localStorage.getItem(ACTIVE_SESSION_KEY);
}

export function setActiveUserId(userId: string | null): void {
  if (userId) {
    localStorage.setItem(ACTIVE_SESSION_KEY, userId);
  } else {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  }
}

export function getActiveOfflineAccount(): StoredAccount | null {
  const idStr = getActiveUserId();
  if (!idStr) return null;
  const accounts = loadAccounts();
  return accounts.find((a) => String(a.id) === idStr) ?? null;
}

export function listPublicAccounts(): Array<{ id: number; username: string; name: string; goal_type: GoalType }> {
  return loadAccounts().map((a) => ({
    id: a.id,
    username: a.username,
    name: a.profile.name,
    goal_type: a.profile.goal_type ?? 'lose',
  }));
}

export async function registerOfflineAccount(input: RegisterAccountInput): Promise<StoredAccount> {
  const cleanUser = input.username.trim().toLowerCase();
  if (cleanUser.length < 3) throw new Error('User ID must be at least 3 characters.');
  if (input.password.length < 4) throw new Error('Password must be at least 4 characters.');

  const accounts = loadAccounts();
  if (accounts.some((a) => a.username === cleanUser)) {
    throw new Error('This User ID already exists. Please Login or pick another User ID.');
  }

  const nextId = Math.max(0, ...accounts.map((a) => a.id)) + 1;
  const salt = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const passwordHash = await hashPassword(input.password, salt);

  const account: StoredAccount = {
    id: nextId,
    username: cleanUser,
    passwordHash,
    salt,
    profile: {
      id: nextId,
      username: cleanUser,
      name: input.name.trim(),
      email: `${cleanUser}@morningstride.local`,
      preferred_unit: 'km',
      weight_kg: input.weight_kg,
      height_cm: input.height_cm,
      dob: input.dob,
      age: calculateAgeFromDob(input.dob),
      gender: input.gender,
      activity_level: input.activity_level,
      target_weight_kg: input.target_weight_kg,
      goal_type: input.goal_type,
    },
  };

  accounts.push(account);
  saveAccounts(accounts);
  setActiveUserId(String(account.id));
  return account;
}

export async function loginOfflineAccount(username: string, password: string): Promise<StoredAccount> {
  const cleanUser = username.trim().toLowerCase();
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.username === cleanUser);
  if (!found) throw new Error('User ID not found. Please Create Account first.');

  const candidateHash = await hashPassword(password, found.salt);
  if (candidateHash !== found.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }

  setActiveUserId(String(found.id));
  return found;
}

export function updateActiveAccountProfile(patch: Partial<UserProfile>): void {
  const idStr = getActiveUserId();
  if (!idStr) return;
  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => String(a.id) === idStr);
  if (idx === -1) return;
  const merged = { ...accounts[idx].profile, ...patch };
  if (patch.dob) merged.age = calculateAgeFromDob(patch.dob);
  accounts[idx].profile = merged;
  saveAccounts(accounts);
}

/**
 * Storage key helper so every user's workouts, alarms, meals, water & schedule
 * are completely isolated inside localStorage!
 */
export function getUserStorageKey(): string {
  const id = getActiveUserId();
  return id ? `morning_stride_user_${id}_db_v1` : 'morning_stride_offline_db_v1';
}
