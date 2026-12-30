import { useState } from 'react';
import { ArrowRight, KeyRound, User, UserPlus } from 'lucide-react';
import type { GoalType } from '../types';
import {
  listPublicAccounts,
  loginOfflineAccount,
  registerOfflineAccount,
  type StoredAccount,
} from '../utils/accountStore';
import { calculateAgeFromDob } from '../utils/dietPlan';

interface AuthScreenProps {
  onAuthenticated: (account: StoredAccount) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const existingUsers = listPublicAccounts();
  const [mode, setMode] = useState<'login' | 'signup'>(
    existingUsers.length > 0 ? 'login' : 'signup'
  );

  // Login fields
  const [loginUser, setLoginUser] = useState(existingUsers[0]?.username ?? '');
  const [loginPass, setLoginPass] = useState('');

  // Signup fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('1999-05-15');
  const [heightCm, setHeightCm] = useState('170');
  const [weightKg, setWeightKg] = useState('72');
  const [targetWeightKg, setTargetWeightKg] = useState('65');
  const [goalType, setGoalType] = useState<GoalType>('lose');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [activityLevel, setActivityLevel] = useState<'sedentary' | 'light' | 'moderate' | 'active'>(
    'moderate'
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calcAge = calculateAgeFromDob(dob);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const account = await loginOfflineAccount(loginUser, loginPass);
      onAuthenticated(account);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const account = await registerOfflineAccount({
        name,
        username,
        password,
        dob,
        height_cm: Number(heightCm) || 170,
        weight_kg: Number(weightKg) || 70,
        target_weight_kg: Number(targetWeightKg) || 65,
        goal_type: goalType,
        gender,
        activity_level: activityLevel,
      });
      onAuthenticated(account);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-gradient-to-br from-slate-950 via-[#0F172A] to-slate-900 text-white flex flex-col items-center justify-center p-4 safe-top safe-bottom">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <img
            src="/app-logo.jpg"
            alt="Mile Hunters"
            className="w-24 h-24 mx-auto rounded-3xl object-cover shadow-2xl border-2 border-amber-400/70"
          />
          <h1 className="text-2xl font-extrabold tracking-tight text-amber-300">
            Mile Hunters
          </h1>
          <p className="text-xs text-slate-400">
            Morning Walk &amp; Run • Personal ID, Diet &amp; BMI
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-[#131C31] border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-900/90 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                mode === 'login'
                  ? 'bg-orange-500 text-white shadow-glow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" /> Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                mode === 'signup'
                  ? 'bg-emerald-500 text-slate-950 shadow-glow-emerald'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> New Account
            </button>
          </div>

          {error && (
            <div className="text-xs font-medium text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              {existingUsers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400">
                    Saved Accounts (Tap to pick):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {existingUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setLoginUser(u.username)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                          loginUser === u.username
                            ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <User className="w-3 h-3" /> {u.name} (@{u.username})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  User ID (யூசர் ஐடி)
                </label>
                <input
                  type="text"
                  required
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="e.g. arun123"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Password (பாஸ்வேர்ட்)
                </label>
                <input
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy ? 'Opening…' : 'Login to My Profile'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* SIGNUP FORM */}
          {mode === 'signup' && (
            <form onSubmit={handleSignup} className="space-y-3 max-h-[65dvh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Full Name (பெயர்) *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Karthik"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    User ID (ஐடி) *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. karthik01"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Password (min 4 chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Date of Birth (பிறந்த தேதி) • Age: {calcAge}
                  </label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    max="250"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    min="25"
                    max="250"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">
                    Target (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    min="25"
                    max="250"
                    value={targetWeightKg}
                    onChange={(e) => setTargetWeightKg(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Goal Type */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                  Your Goal (உங்கள் இலக்கு)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'lose' as GoalType, label: '🔥 Lose Weight' },
                    { id: 'gain' as GoalType, label: '💪 Gain Weight' },
                    { id: 'maintain' as GoalType, label: '⚖️ Maintain' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGoalType(g.id)}
                      className={`py-2 px-1 rounded-xl border text-[10px] font-bold transition ${
                        goalType === g.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'other')}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-300 mb-1">Activity</label>
                  <select
                    value={activityLevel}
                    onChange={(e) =>
                      setActivityLevel(
                        e.target.value as 'sedentary' | 'light' | 'moderate' | 'active'
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs"
                  >
                    <option value="sedentary">Desk / Low</option>
                    <option value="light">Light Walk</option>
                    <option value="moderate">Moderate</option>
                    <option value="active">Very Active</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-extrabold text-sm shadow-glow-emerald disabled:opacity-60"
              >
                {busy ? 'Creating…' : 'Create My Personal Account'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-500">
          Every person gets separate workouts, alarms, food log, BMI &amp; custom diet plan!
        </p>
      </div>
    </div>
  );
}
