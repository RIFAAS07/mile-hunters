import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Droplets,
  Flame,
  Minus,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { GoalType, MealInput, MealSlot, NutritionDayData, UserProfile } from '../types';
import { buildPersonalDietPlan, calculateAgeFromDob } from '../utils/dietPlan';
import {
  calculateBmi,
  calculateCalorieBudget,
  calculateWaterGoal,
  TAMIL_FOOD_PRESETS,
} from '../utils/healthCalc';
import { todayIso } from '../utils/format';

interface HealthSuiteViewProps {
  user: UserProfile;
  nutrition: NutritionDayData;
  exerciseBurnedToday: number;
  runMinutesToday: number;
  walkOrWorkoutMinutesToday: number;
  onAddMeal: (input: MealInput) => Promise<void>;
  onDeleteMeal: (id: number) => Promise<void>;
  onAddWater: (amountMl: number) => Promise<void>;
  onUndoWater: () => Promise<void>;
  onSaveBodyProfile: (patch: {
    weight_kg: number;
    height_cm: number;
    age: number;
    dob?: string;
    gender: 'male' | 'female' | 'other';
    activity_level: 'sedentary' | 'light' | 'moderate' | 'active';
    target_weight_kg: number;
    goal_type: GoalType;
  }) => Promise<void>;
}

const SLOT_META: Record<MealSlot, { label: string; tamil: string; emoji: string }> = {
  breakfast: { label: 'Breakfast', tamil: 'காலை', emoji: '🌅' },
  lunch: { label: 'Lunch', tamil: 'மதியம்', emoji: '☀️' },
  dinner: { label: 'Dinner', tamil: 'இரவு', emoji: '🌙' },
  snack: { label: 'Snacks / Tea', tamil: 'சிற்றுண்டி', emoji: '🍌' },
};

export function HealthSuiteView({
  user,
  nutrition,
  exerciseBurnedToday,
  runMinutesToday,
  walkOrWorkoutMinutesToday,
  onAddMeal,
  onDeleteMeal,
  onAddWater,
  onUndoWater,
  onSaveBodyProfile,
}: HealthSuiteViewProps) {
  const [subTab, setSubTab] = useState<'food' | 'diet' | 'water' | 'bmi'>('food');
  const [activeSlot, setActiveSlot] = useState<MealSlot>('breakfast');
  const [foodName, setFoodName] = useState('');
  const [foodCalories, setFoodCalories] = useState('');
  const [addingFood, setAddingFood] = useState(false);

  // Body profile state for BMI calculator
  const [heightCm, setHeightCm] = useState(String(user.height_cm ?? 170));
  const [weightKg, setWeightKg] = useState(String(user.weight_kg ?? 72));
  const [dob, setDob] = useState(user.dob ?? '2000-01-01');
  const [age, setAge] = useState(String(user.age ?? calculateAgeFromDob(user.dob)));
  const [gender, setGender] = useState<'male' | 'female' | 'other'>(user.gender ?? 'male');
  const [activityLevel, setActivityLevel] = useState<'sedentary' | 'light' | 'moderate' | 'active'>(
    user.activity_level ?? 'moderate'
  );
  const [targetWeightKg, setTargetWeightKg] = useState(String(user.target_weight_kg ?? 65));
  const [goalType, setGoalType] = useState<GoalType>(user.goal_type ?? 'lose');
  const [savingBody, setSavingBody] = useState(false);

  const budget = calculateCalorieBudget(user, exerciseBurnedToday, nutrition.total_calories_eaten);
  const dietPlan = buildPersonalDietPlan(user, budget.tdee);
  const bmi = calculateBmi(
    Number(weightKg) || user.weight_kg,
    Number(heightCm) || user.height_cm || 170,
    Number(targetWeightKg) || user.target_weight_kg
  );
  const water = calculateWaterGoal(
    user.weight_kg,
    runMinutesToday,
    walkOrWorkoutMinutesToday,
    nutrition.water_total_ml
  );

  const handleAddCustomMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim() || !Number(foodCalories)) return;
    setAddingFood(true);
    try {
      await onAddMeal({
        date: todayIso(),
        meal_slot: activeSlot,
        food_name: foodName.trim(),
        calories: Math.round(Number(foodCalories)),
      });
      setFoodName('');
      setFoodCalories('');
    } finally {
      setAddingFood(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBody(true);
    try {
      await onSaveBodyProfile({
        height_cm: Number(heightCm) || 170,
        weight_kg: Number(weightKg) || 70,
        dob,
        age: calculateAgeFromDob(dob) || Math.round(Number(age) || 26),
        gender,
        activity_level: activityLevel,
        target_weight_kg: Number(targetWeightKg) || 65,
        goal_type: goalType,
      });
    } finally {
      setSavingBody(false);
    }
  };

  // BMI visual bar marker position (15..38 range)
  const bmiPercent = Math.max(2, Math.min(98, ((bmi.bmi - 15) / 23) * 100));

  return (
    <div className="space-y-4">
      {/* Sub-navigation Pill Switcher */}
      <div className="card-surface p-1.5 grid grid-cols-4 gap-1">
        {[
          { id: 'food' as const, label: '3-Meal', icon: Utensils },
          { id: 'diet' as const, label: 'Diet Plan', icon: Sparkles },
          { id: 'water' as const, label: 'Water', icon: Droplets },
          { id: 'bmi' as const, label: 'BMI', icon: Scale },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition ${
              subTab === id
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-glow'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ================== TAB 1: 3-MEAL FOOD & CALORIE DEFICIT ================== */}
      {subTab === 'food' && (
        <div className="space-y-4">
          {/* Live Calorie Deficit Hero Card */}
          <section
            className={`rounded-3xl p-5 text-white shadow-xl ${
              budget.isDeficit
                ? 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700'
                : 'bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                  Today's Calorie Balance
                </div>
                <div className="text-3xl font-extrabold tabular-nums mt-1">
                  {budget.isDeficit
                    ? `-${budget.deficitOrSurplus.toLocaleString()} kcal`
                    : `+${budget.deficitOrSurplus.toLocaleString()} kcal`}
                </div>
                <div className="text-xs font-semibold mt-1 text-white/90">
                  {budget.isDeficit
                    ? '🔥 Calorie Deficit — Weight Loss On Track!'
                    : '⚠️ Calorie Surplus — Over Daily Maintenance'}
                </div>
              </div>
              <Flame className="w-8 h-8 text-white/80 shrink-0" />
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4">
              <div className="rounded-2xl bg-white/15 p-2.5 text-center">
                <div className="text-[10px] uppercase font-semibold text-white/80">Eaten</div>
                <div className="text-base font-extrabold tabular-nums">
                  {budget.foodEaten.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/15 p-2.5 text-center">
                <div className="text-[10px] uppercase font-semibold text-white/80">Total Burn</div>
                <div className="text-base font-extrabold tabular-nums">
                  {budget.totalDailyBurn.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/15 p-2.5 text-center">
                <div className="text-[10px] uppercase font-semibold text-white/80">Loss Target</div>
                <div className="text-base font-extrabold tabular-nums">
                  {budget.recommendedEatForLoss.toLocaleString()}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-white/85 mt-3">
              BMR: {budget.bmr} • Daily Activity Burn: {budget.tdee} + Workout Burn:{' '}
              {budget.exerciseBurned} kcal
            </p>
          </section>

          {/* Add Food Form */}
          <section className="card-surface p-4 space-y-3">
            <div className="grid grid-cols-4 gap-1">
              {(Object.keys(SLOT_META) as MealSlot[]).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`py-2 px-1 rounded-xl border text-center transition ${
                    activeSlot === slot
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="text-sm">{SLOT_META[slot].emoji}</div>
                  <div className="text-[10px] font-bold text-slate-700 dark:text-slate-200">
                    {SLOT_META[slot].tamil}
                  </div>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddCustomMeal} className="flex gap-2">
              <input
                type="text"
                required
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder={`Add ${SLOT_META[activeSlot].label} food...`}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <input
                type="number"
                required
                min="1"
                value={foodCalories}
                onChange={(e) => setFoodCalories(e.target.value)}
                placeholder="kcal"
                className="w-20 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
              />
              <button
                type="submit"
                disabled={addingFood}
                className="px-3.5 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Tamil / South Indian Food Presets */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                One-Tap Tamil Food Presets (adds to {SLOT_META[activeSlot].label})
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {TAMIL_FOOD_PRESETS.filter(
                  (p) => p.slot === activeSlot || activeSlot === 'snack'
                ).map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      onAddMeal({
                        date: todayIso(),
                        meal_slot: activeSlot,
                        food_name: preset.name,
                        calories: preset.calories,
                        protein_g: preset.protein_g,
                        carbs_g: preset.carbs_g,
                        fat_g: preset.fat_g,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-orange-500/20 text-[11px] font-semibold whitespace-nowrap shrink-0 transition"
                  >
                    {preset.name} • <strong>{preset.calories}</strong>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Today's 3-Meal Sections */}
          <div className="space-y-2.5">
            {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((slot) => {
              const slotMeals = nutrition.meals.filter((m) => m.meal_slot === slot);
              const slotCals = slotMeals.reduce((s, m) => s + m.calories, 0);
              return (
                <section key={slot} className="card-surface p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {SLOT_META[slot].emoji} {SLOT_META[slot].label}{' '}
                      <span className="text-xs font-medium text-slate-400">
                        ({SLOT_META[slot].tamil})
                      </span>
                    </h3>
                    <span className="text-xs font-extrabold tabular-nums text-orange-600 dark:text-orange-400">
                      {slotCals} kcal
                    </span>
                  </div>

                  {slotMeals.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Nothing logged yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {slotMeals.map((m) => (
                        <div key={m.id} className="py-1.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                            {m.food_name}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-bold tabular-nums text-slate-500">
                              {m.calories} kcal
                            </span>
                            <button
                              onClick={() => onDeleteMeal(m.id)}
                              className="p-1 text-slate-400 hover:text-rose-500"
                              aria-label="Delete food"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ================== TAB 1.5: PERSONALIZED EAT / AVOID DIET PLAN ================== */}
      {subTab === 'diet' && (
        <div className="space-y-4">
          <section className="rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-slate-900 text-white p-5 space-y-2 shadow-xl">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              {user.name}'s Personal Plan {user.username ? `(@${user.username})` : ''}
            </div>
            <h2 className="text-xl font-extrabold">{dietPlan.headline}</h2>
            <p className="text-xs text-emerald-100">{dietPlan.tamilHeadline}</p>
            <div className="flex flex-wrap gap-2 pt-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-full bg-white/15">
                {dietPlan.weightActionText}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-400/25 text-amber-200">
                {dietPlan.dailyCalorieHint}
              </span>
            </div>
            <p className="text-[11px] text-white/80 pt-1">
              Age: {user.age ?? calculateAgeFromDob(user.dob)} yrs • DOB: {user.dob ?? '—'} • Height:{' '}
              {user.height_cm ?? 170} cm • Weight: {user.weight_kg} kg
            </p>
          </section>

          {/* What TO EAT */}
          <section className="card-surface p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> What to Eat (சாப்பிட வேண்டியவை)
            </h3>
            <div className="space-y-2">
              {dietPlan.eatList.map((row) => (
                <div
                  key={row.meal}
                  className="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 p-3"
                >
                  <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    {row.meal}
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed">
                    {row.items}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* What NOT TO EAT */}
          <section className="card-surface p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <Ban className="w-4 h-4" /> What NOT to Eat (தவிர்க்க வேண்டியவை)
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {dietPlan.avoidList.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-xl bg-rose-50/70 dark:bg-rose-500/10 px-3 py-2"
                >
                  <span className="text-rose-500 font-bold">✕</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Personal Tips */}
          <section className="card-surface p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Daily Tips</h3>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {dietPlan.tips.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ================== TAB 2: SMART POST-RUN WATER TRACKER ================== */}
      {subTab === 'water' && (
        <div className="space-y-4">
          <section className="rounded-3xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white p-6 text-center shadow-xl relative overflow-hidden">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
              Daily + Post-Run Water Goal
            </div>
            <div className="text-5xl font-extrabold tabular-nums mt-2">
              {(water.consumedMl / 1000).toFixed(2)}
              <span className="text-xl font-bold text-sky-200 ml-1">
                / {(water.totalGoalMl / 1000).toFixed(2)} L
              </span>
            </div>
            <p className="text-xs text-sky-100 mt-2">
              {water.remainingMl === 0
                ? '🎉 Hydration Goal Reached Today!'
                : `${(water.remainingMl / 1000).toFixed(2)} L remaining (${Math.ceil(water.remainingMl / 250)} glasses)`}
            </p>

            <div className="w-full h-3.5 rounded-full bg-white/20 overflow-hidden mt-5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-white transition-all duration-500"
                style={{ width: `${water.progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-4 text-left">
              <div className="rounded-2xl bg-white/15 p-3">
                <div className="text-[10px] uppercase text-sky-100">Base ({user.weight_kg}kg × 35ml)</div>
                <div className="text-base font-extrabold tabular-nums">
                  {(water.baseMl / 1000).toFixed(2)} L
                </div>
              </div>
              <div className="rounded-2xl bg-white/15 p-3">
                <div className="text-[10px] uppercase text-sky-100">Run/Walk Bonus</div>
                <div className="text-base font-extrabold tabular-nums">
                  +{water.workoutBonusMl} ml
                </div>
              </div>
            </div>
          </section>

          <section className="card-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white text-center">
              Quick Add Water
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={() => onAddWater(250)}
                className="py-3.5 rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 font-bold text-xs active:scale-95 transition"
              >
                🥤 +250 ml<br />
                <span className="text-[10px] font-normal">1 Glass</span>
              </button>
              <button
                onClick={() => onAddWater(500)}
                className="py-3.5 rounded-2xl bg-sky-500 text-white font-bold text-xs shadow-md active:scale-95 transition"
              >
                🍼 +500 ml<br />
                <span className="text-[10px] font-normal">1 Bottle</span>
              </button>
              <button
                onClick={onUndoWater}
                className="py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs active:scale-95 transition flex flex-col items-center justify-center"
              >
                <Minus className="w-4 h-4 mb-0.5" />
                <span className="text-[10px]">Undo Last</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 text-center">
              After running, drink <strong>500 ml within 30 mins</strong> to replace sweat lost!
            </p>
          </section>
        </div>
      )}

      {/* ================== TAB 3: BMI & WEIGHT-LOSS CALCULATOR ================== */}
      {subTab === 'bmi' && (
        <div className="space-y-4">
          <section className="card-surface p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your BMI Score
                </div>
                <div className={`text-4xl font-extrabold tabular-nums mt-0.5 ${bmi.colorClass}`}>
                  {bmi.bmi}
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold text-white ${bmi.bgClass}`}>
                {bmi.category}
              </span>
            </div>

            {/* Visual BMI Gauge */}
            <div className="space-y-1.5">
              <div className="relative h-3 rounded-full overflow-hidden flex">
                <div className="flex-1 bg-sky-400" />
                <div className="flex-[1.5] bg-emerald-500" />
                <div className="flex-1 bg-amber-400" />
                <div className="flex-1 bg-rose-500" />
                <span
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-[3px] border-slate-900 shadow"
                  style={{ left: `${bmiPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                <span>Under &lt;18.5</span>
                <span>Normal 18.5–24.9</span>
                <span>Over 25–29.9</span>
                <span>Obese 30+</span>
              </div>
            </div>

            {/* Ideal Weight & Weight-Loss Plan */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  Healthy Weight Range
                </div>
                <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {bmi.idealMinKg} – {bmi.idealMaxKg} kg
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  {bmi.deltaToTargetKg > 0
                    ? 'Need to Lose'
                    : bmi.deltaToTargetKg < 0
                      ? 'Need to Gain'
                      : 'Target Reached'}
                </div>
                <div className="text-sm font-extrabold tabular-nums text-orange-600 dark:text-orange-400 mt-0.5">
                  {Math.abs(bmi.deltaToTargetKg)} kg
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
              {bmi.deltaToTargetKg > 0.2 ? (
                <>
                  To reach your target weight of <strong>{targetWeightKg} kg</strong>, eat around{' '}
                  <strong>{budget.recommendedEatForLoss} kcal/day</strong> (500 kcal deficit). Estimated time:{' '}
                  <strong>~{budget.estimatedWeeksToTarget} weeks</strong>!
                </>
              ) : (
                <>
                  Awesome! You are right in your target weight zone. Maintain around{' '}
                  <strong>{budget.totalDailyBurn} kcal/day</strong>.
                </>
              )}
            </div>
          </section>

          {/* Body Metrics Editor */}
          <form onSubmit={handleSaveProfile} className="card-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Update Height, Weight &amp; Goal
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Height (cm)
                </label>
                <input
                  type="number"
                  min="100"
                  max="250"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Current Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="25"
                  max="250"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Target Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="25"
                  max="250"
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Date of Birth (Age: {calculateAgeFromDob(dob)})
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    setAge(String(calculateAgeFromDob(e.target.value)));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Goal (Lose / Gain / Maintain)
                </label>
                <select
                  value={goalType}
                  onChange={(e) => setGoalType(e.target.value as GoalType)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="lose">🔥 Lose Weight</option>
                  <option value="gain">💪 Gain Weight</option>
                  <option value="maintain">⚖️ Maintain</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'other')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Daily Activity
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) =>
                    setActivityLevel(e.target.value as 'sedentary' | 'light' | 'moderate' | 'active')
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="sedentary">Low / Desk</option>
                  <option value="light">Light Walk</option>
                  <option value="moderate">Moderate</option>
                  <option value="active">Very Active</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingBody}
              className="w-full inline-flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingBody ? 'Saving…' : 'Save & Recalculate BMI / Deficit'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
