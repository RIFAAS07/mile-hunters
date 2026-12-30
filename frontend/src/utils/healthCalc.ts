import type { UserProfile } from '../types';

export interface BmiResult {
  bmi: number;
  category: 'Underweight' | 'Normal' | 'Overweight' | 'Obese';
  colorClass: string;
  bgClass: string;
  idealMinKg: number;
  idealMaxKg: number;
  idealMidKg: number;
  deltaToIdealKg: number; // positive = need to lose, negative = need to gain
  deltaToTargetKg: number;
}

export interface CalorieBudget {
  bmr: number;
  tdee: number; // maintenance calories
  exerciseBurned: number;
  totalDailyBurn: number; // tdee + exerciseBurned
  foodEaten: number;
  netBalance: number; // foodEaten - totalDailyBurn (negative = DEFICIT!)
  deficitOrSurplus: number; // abs value
  isDeficit: boolean;
  recommendedEatForLoss: number; // safe ~500 kcal deficit target
  estimatedWeeksToTarget: number | null;
}

export interface WaterGoalResult {
  baseMl: number;
  workoutBonusMl: number;
  totalGoalMl: number;
  consumedMl: number;
  remainingMl: number;
  progressPct: number;
}

export function calculateBmi(weightKg: number, heightCm: number, targetWeightKg?: number): BmiResult {
  const safeH = Math.max(100, heightCm || 170) / 100;
  const safeW = Math.max(25, weightKg || 70);
  const bmi = Math.round((safeW / (safeH * safeH)) * 10) / 10;

  let category: BmiResult['category'] = 'Normal';
  let colorClass = 'text-emerald-600 dark:text-emerald-400';
  let bgClass = 'bg-emerald-500';
  if (bmi < 18.5) {
    category = 'Underweight';
    colorClass = 'text-sky-600 dark:text-sky-400';
    bgClass = 'bg-sky-500';
  } else if (bmi >= 25 && bmi < 30) {
    category = 'Overweight';
    colorClass = 'text-amber-600 dark:text-amber-400';
    bgClass = 'bg-amber-500';
  } else if (bmi >= 30) {
    category = 'Obese';
    colorClass = 'text-rose-600 dark:text-rose-400';
    bgClass = 'bg-rose-500';
  }

  const idealMinKg = Math.round(18.5 * safeH * safeH * 10) / 10;
  const idealMaxKg = Math.round(24.9 * safeH * safeH * 10) / 10;
  const idealMidKg = Math.round(22.0 * safeH * safeH * 10) / 10;

  const deltaToIdealKg =
    safeW > idealMaxKg
      ? Math.round((safeW - idealMaxKg) * 10) / 10
      : safeW < idealMinKg
        ? Math.round((safeW - idealMinKg) * 10) / 10
        : 0;

  const target = targetWeightKg ?? idealMidKg;
  const deltaToTargetKg = Math.round((safeW - target) * 10) / 10;

  return { bmi, category, colorClass, bgClass, idealMinKg, idealMaxKg, idealMidKg, deltaToIdealKg, deltaToTargetKg };
}

/**
 * Calculates BMR (Mifflin-St Jeor), TDEE, and real-time Calorie Deficit.
 */
export function calculateCalorieBudget(
  user: UserProfile,
  exerciseBurnedToday: number,
  foodEatenToday: number
): CalorieBudget {
  const weight = user.weight_kg || 70;
  const height = user.height_cm || 170;
  const age = user.age || 26;
  const gender = user.gender || 'male';
  const activity = user.activity_level || 'moderate';

  // Mifflin-St Jeor BMR formula
  const base = 10 * weight + 6.25 * height - 5 * age;
  const bmr = Math.round(gender === 'female' ? base - 161 : base + 5);

  const mult =
    activity === 'sedentary' ? 1.2 : activity === 'light' ? 1.375 : activity === 'active' ? 1.725 : 1.55;
  const tdee = Math.round(bmr * mult);

  const totalDailyBurn = Math.round(tdee + Math.max(0, exerciseBurnedToday));
  const netBalance = Math.round(foodEatenToday - totalDailyBurn);
  const isDeficit = netBalance <= 0;
  const deficitOrSurplus = Math.abs(netBalance);

  // Safe target for steady ~0.45 kg/week fat loss
  const recommendedEatForLoss = Math.max(1200, totalDailyBurn - 500);

  const target = user.target_weight_kg ?? calculateBmi(weight, height).idealMidKg;
  const kgToLose = Math.max(0, weight - target);
  // 1 kg body fat ≈ 7700 kcal. Using current deficit (capped safely at min 300/day or 500 default)
  const effectiveDeficit = isDeficit && deficitOrSurplus >= 200 ? deficitOrSurplus : 500;
  const estimatedWeeksToTarget =
    kgToLose > 0.1 ? Math.ceil((kgToLose * 7700) / (effectiveDeficit * 7)) : 0;

  return {
    bmr,
    tdee,
    exerciseBurned: Math.round(exerciseBurnedToday),
    totalDailyBurn,
    foodEaten: Math.round(foodEatenToday),
    netBalance,
    deficitOrSurplus,
    isDeficit,
    recommendedEatForLoss,
    estimatedWeeksToTarget,
  };
}

/**
 * Water calculation tailored for runners & walkers:
 * - Base daily water: 35 ml per kg body weight
 * - Extra hydration after running: +12 ml / min of running
 * - Extra hydration after walking/workout: +7 ml / min
 */
export function calculateWaterGoal(
  weightKg: number,
  runMinutesToday: number,
  walkOrWorkoutMinutesToday: number,
  consumedMl: number
): WaterGoalResult {
  const baseMl = Math.round((weightKg || 70) * 35);
  const workoutBonusMl = Math.round(runMinutesToday * 12 + walkOrWorkoutMinutesToday * 7);
  const totalGoalMl = Math.max(1800, baseMl + workoutBonusMl);
  const remainingMl = Math.max(0, totalGoalMl - consumedMl);
  const progressPct = Math.min(100, Math.round((consumedMl / totalGoalMl) * 100));
  return { baseMl, workoutBonusMl, totalGoalMl, consumedMl, remainingMl, progressPct };
}

/** Haversine GPS distance in km between two lat/lng coordinates */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const TAMIL_FOOD_PRESETS = [
  { name: 'Idli (2 pcs) + Sambar', calories: 160, protein_g: 6, carbs_g: 30, fat_g: 2, slot: 'breakfast' as const },
  { name: 'Dosa (1) + Chutney', calories: 175, protein_g: 4, carbs_g: 28, fat_g: 5, slot: 'breakfast' as const },
  { name: 'Ven Pongal (1 bowl)', calories: 270, protein_g: 7, carbs_g: 38, fat_g: 10, slot: 'breakfast' as const },
  { name: 'Ragi Koozh (1 glass)', calories: 140, protein_g: 4, carbs_g: 27, fat_g: 1.5, slot: 'breakfast' as const },
  { name: 'Boiled Eggs (2)', calories: 155, protein_g: 13, carbs_g: 1, fat_g: 11, slot: 'breakfast' as const },
  { name: 'Oats + Banana Bowl', calories: 240, protein_g: 7, carbs_g: 44, fat_g: 4, slot: 'breakfast' as const },
  { name: 'Tea / Filter Coffee', calories: 75, protein_g: 2, carbs_g: 10, fat_g: 3, slot: 'snack' as const },
  { name: 'Sambar Rice (1 plate)', calories: 290, protein_g: 9, carbs_g: 52, fat_g: 5, slot: 'lunch' as const },
  { name: 'Curd Rice (1 bowl)', calories: 225, protein_g: 6, carbs_g: 38, fat_g: 5, slot: 'lunch' as const },
  { name: 'Full Meals (Rice + Veg)', calories: 480, protein_g: 13, carbs_g: 80, fat_g: 11, slot: 'lunch' as const },
  { name: 'Chicken Biryani (1 plate)', calories: 460, protein_g: 22, carbs_g: 56, fat_g: 16, slot: 'lunch' as const },
  { name: 'Dal + Rice + Poriyal', calories: 330, protein_g: 12, carbs_g: 56, fat_g: 6, slot: 'lunch' as const },
  { name: 'Chapati (2) + Kurma', calories: 260, protein_g: 8, carbs_g: 40, fat_g: 7, slot: 'dinner' as const },
  { name: 'Grilled Chicken (150g)', calories: 240, protein_g: 36, carbs_g: 0, fat_g: 8, slot: 'dinner' as const },
  { name: 'Wheat Dosa (2) + Chutney', calories: 210, protein_g: 6, carbs_g: 34, fat_g: 5, slot: 'dinner' as const },
  { name: 'Sprouts / Sundal Bowl', calories: 135, protein_g: 8, carbs_g: 22, fat_g: 2, slot: 'snack' as const },
  { name: 'Banana (1 medium)', calories: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4, slot: 'snack' as const },
  { name: 'Fresh Fruit Bowl', calories: 120, protein_g: 1.5, carbs_g: 28, fat_g: 0.5, slot: 'snack' as const },
];
