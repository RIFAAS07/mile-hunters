import type { UserProfile } from '../types';

export interface BodyPrescription {
  bmi: number;
  bmiCategory: 'Underweight' | 'Normal' | 'Overweight' | 'Obese';
  idealMinKg: number;
  idealMaxKg: number;
  deltaKg: number; // positive = lose, negative = gain
  goalLabel: string;
  dailyStepTarget: number;
  recommendedWalkMins: number;
  recommendedWalkKm: number;
  recommendedRunMins: number;
  recommendedRunKm: number;
  dailyCalorieBurnTarget: number;
  estimatedWeeks: number;
  activityPlanTitle: string;
  activityPlanNote: string;
  walkRatioPct: number;
  runRatioPct: number;
  strideWalkM: number;
  strideRunM: number;
}

export interface TempWaterPlan {
  baseMl: number;
  activityBonusMl: number;
  tempBonusMl: number;
  bodyFeverBonusMl: number;
  totalGoalMl: number;
  glassCount: number;
  tempLabel: string;
  reminderMessage: string;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  ts: number;
}

/**
 * Haversine distance in km between two GPS points
 */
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

/**
 * Stride length estimation from height (standard biomechanics ratios)
 */
export function getStrideMeters(heightCm: number, isRunning: boolean): number {
  const h = Math.max(120, Math.min(220, heightCm || 170)) / 100;
  return Math.round(h * (isRunning ? 0.56 : 0.415) * 100) / 100;
}

export function stepsFromDistance(distanceKm: number, heightCm: number, isRunning: boolean): number {
  const strideM = getStrideMeters(heightCm, isRunning);
  if (distanceKm <= 0 || strideM <= 0) return 0;
  return Math.round((distanceKm * 1000) / strideM);
}

export function distanceFromSteps(steps: number, heightCm: number, isRunning: boolean): number {
  const strideM = getStrideMeters(heightCm, isRunning);
  return Math.round(((steps * strideM) / 1000) * 100) / 100;
}

/**
 * Automatic calories analysis from steps, mode (walk vs run), duration, and weight
 */
export function analyzeCalories(params: {
  weightKg: number;
  distanceKm: number;
  durationMins: number;
  steps: number;
  isRunning: boolean;
}): number {
  const w = Math.max(30, params.weightKg || 70);
  if (params.distanceKm > 0.05) {
    const kcalPerKmPerKg = params.isRunning ? 1.04 : 0.72;
    return Math.max(5, Math.round(params.distanceKm * w * kcalPerKmPerKg));
  }
  if (params.steps > 0) {
    const kcalPerStep = params.isRunning ? 0.058 * (w / 70) : 0.04 * (w / 70);
    return Math.max(5, Math.round(params.steps * kcalPerStep));
  }
  const met = params.isRunning ? 8.8 : 3.6;
  return Math.max(5, Math.round(((met * 3.5 * w) / 200) * Math.max(1, params.durationMins)));
}

/**
 * Complete Body-Adapted Walk/Run/Step Prescription Engine
 * Analyzes Name, Height, Weight, Target Weight, Age, and Goal like top fitness apps
 * (Samsung Health / Strava / Google Fit).
 */
export function buildBodyPrescription(user: UserProfile): BodyPrescription {
  const hCm = Math.max(110, user.height_cm || 170);
  const hM = hCm / 100;
  const wKg = Math.max(25, user.weight_kg || 70);
  const bmi = Math.round((wKg / (hM * hM)) * 10) / 10;

  let bmiCategory: BodyPrescription['bmiCategory'] = 'Normal';
  if (bmi < 18.5) bmiCategory = 'Underweight';
  else if (bmi >= 25 && bmi < 30) bmiCategory = 'Overweight';
  else if (bmi >= 30) bmiCategory = 'Obese';

  const idealMinKg = Math.round(18.5 * hM * hM * 10) / 10;
  const idealMaxKg = Math.round(24.9 * hM * hM * 10) / 10;
  const idealMidKg = Math.round(22 * hM * hM * 10) / 10;
  const target = user.target_weight_kg || idealMidKg;
  const deltaKg = Math.round((wKg - target) * 10) / 10;

  const goalType =
    user.goal_type || (deltaKg > 0.5 ? 'lose' : deltaKg < -0.5 ? 'gain' : 'maintain');

  const strideWalkM = getStrideMeters(hCm, false);
  const strideRunM = getStrideMeters(hCm, true);

  let dailyStepTarget = 8500;
  let recommendedWalkMins = 35;
  let recommendedRunMins = 15;
  let walkRatioPct = 65;
  let runRatioPct = 35;
  let activityPlanTitle = 'Balanced Walk & Run Mix';
  let activityPlanNote =
    'Your BMI is in the healthy zone! Mix steady runs with recovery morning walks for stamina.';

  if (bmiCategory === 'Obese' || (goalType === 'lose' && deltaKg >= 10)) {
    dailyStepTarget = 9000;
    recommendedWalkMins = 50;
    recommendedRunMins = 8;
    walkRatioPct = 85;
    runRatioPct = 15;
    activityPlanTitle = 'Joint-Safe Fat Burn Walk Plan';
    activityPlanNote =
      'Focus on brisk morning walks first to burn fat safely while protecting your knees. Add short gentle jog intervals gradually.';
  } else if (bmiCategory === 'Overweight' || (goalType === 'lose' && deltaKg > 1)) {
    dailyStepTarget = 11000;
    recommendedWalkMins = 40;
    recommendedRunMins = 20;
    walkRatioPct = 65;
    runRatioPct = 35;
    activityPlanTitle = 'Fat-Loss Walk + Jog Combo';
    activityPlanNote =
      'Best fat-burning mix: brisk walking builds daily step volume, and 20 mins of steady running boosts calorie burn.';
  } else if (bmiCategory === 'Underweight' || goalType === 'gain') {
    dailyStepTarget = 6500;
    recommendedWalkMins = 25;
    recommendedRunMins = 5;
    walkRatioPct = 85;
    runRatioPct = 15;
    activityPlanTitle = 'Light Mobility & Energy Walk';
    activityPlanNote =
      'Keep cardio light so you do not lose healthy weight. Prefer easy morning walks for digestion and mood.';
  } else if (goalType === 'maintain') {
    dailyStepTarget = 8500;
    recommendedWalkMins = 30;
    recommendedRunMins = 20;
    walkRatioPct = 60;
    runRatioPct = 40;
  }

  const recommendedWalkKm = Math.round((recommendedWalkMins / 11.2) * 10) / 10;
  const recommendedRunKm = Math.round((recommendedRunMins / 6.6) * 10) / 10;

  const dailyCalorieBurnTarget =
    analyzeCalories({
      weightKg: wKg,
      distanceKm: recommendedWalkKm,
      durationMins: recommendedWalkMins,
      steps: 0,
      isRunning: false,
    }) +
    analyzeCalories({
      weightKg: wKg,
      distanceKm: recommendedRunKm,
      durationMins: recommendedRunMins,
      steps: 0,
      isRunning: true,
    });

  // Safe estimated weeks (~0.5 kg/week loss/gain rate)
  const absDelta = Math.abs(deltaKg);
  const estimatedWeeks =
    absDelta <= 0.3
      ? 0
      : Math.max(2, Math.ceil((absDelta * 7700) / Math.max(250 * 7, dailyCalorieBurnTarget * 7)));

  const goalLabel =
    deltaKg > 0.3
      ? `Lose ${deltaKg} kg (Target: ${target} kg)`
      : deltaKg < -0.3
        ? `Gain ${Math.abs(deltaKg)} kg (Target: ${target} kg)`
        : `Maintain ${wKg} kg (Healthy Zone)`;

  return {
    bmi,
    bmiCategory,
    idealMinKg,
    idealMaxKg,
    deltaKg,
    goalLabel,
    dailyStepTarget,
    recommendedWalkMins,
    recommendedWalkKm,
    recommendedRunMins,
    recommendedRunKm,
    dailyCalorieBurnTarget,
    estimatedWeeks,
    activityPlanTitle,
    activityPlanNote,
    walkRatioPct,
    runRatioPct,
    strideWalkM,
    strideRunM,
  };
}

/**
 * Weather / Body-Temperature-Aware Water Calculator
 * (matches sports hydration guidelines!)
 */
export function calculateTempWaterPlan(params: {
  weightKg: number;
  walkMinsToday: number;
  runMinsToday: number;
  ambientTempC: number;
  bodyFeverHigh: boolean;
}): TempWaterPlan {
  const baseMl = Math.round((params.weightKg || 70) * 35);
  const activityBonusMl = Math.round(params.runMinsToday * 12 + params.walkMinsToday * 7);

  let tempBonusMl = 0;
  let tempLabel = 'Mild / Cool';
  if (params.ambientTempC >= 38) {
    tempBonusMl = 1000;
    tempLabel = 'Very Hot (38°C+)';
  } else if (params.ambientTempC >= 34) {
    tempBonusMl = 700;
    tempLabel = 'Hot Weather (34–37°C)';
  } else if (params.ambientTempC >= 28) {
    tempBonusMl = 350;
    tempLabel = 'Warm (28–33°C)';
  }

  const bodyFeverBonusMl = params.bodyFeverHigh ? 500 : 0;
  const totalGoalMl = Math.max(2000, baseMl + activityBonusMl + tempBonusMl + bodyFeverBonusMl);
  const glassCount = Math.ceil(totalGoalMl / 250);

  const reminderMessage = params.ambientTempC >= 33
    ? `💧 Hot ${params.ambientTempC}°C! Drink 250 ml water now — stay cool & hydrated!`
    : params.bodyFeverHigh
      ? `💧 High body temp! Sip 250 ml warm water / ORS right now.`
      : `💧 Mile Hunters Water Time! Drink 1 glass (250 ml) for your daily goal.`;

  return {
    baseMl,
    activityBonusMl,
    tempBonusMl,
    bodyFeverBonusMl,
    totalGoalMl,
    glassCount,
    tempLabel,
    reminderMessage,
  };
}

/**
 * Reverse-geocode lat/lng using free OpenStreetMap Nominatim API (no API key needed)
 */
export async function reverseGeocodePlace(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`,
      { headers: { 'Accept-Language': 'en' } }
    );
    if (!res.ok) throw new Error('geocode failed');
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        suburb?: string;
        neighbourhood?: string;
        road?: string;
        city?: string;
        town?: string;
        village?: string;
      };
    };
    const a = data.address;
    if (a) {
      const parts = [a.road || a.neighbourhood || a.suburb, a.city || a.town || a.village].filter(Boolean);
      if (parts.length > 0) return parts.join(', ');
    }
    return data.display_name?.split(',').slice(0, 2).join(', ') || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
}

/**
 * Fetch current local temperature (°C) using free Open-Meteo API (no API key needed!)
 */
export async function fetchLocalTemperatureC(lat: number, lng: number): Promise<number | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { current?: { temperature_2m?: number } };
    const t = data.current?.temperature_2m;
    return typeof t === 'number' ? Math.round(t) : null;
  } catch {
    return null;
  }
}
