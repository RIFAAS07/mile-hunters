import type { DailyGoalsRow, PredictionReport, WorkoutRow, WorkoutType } from '../types';
import {
  addDays,
  calculateCalories,
  diffDays,
  formatISODate,
  getShortDateLabel,
  parseISODate,
  round,
} from './metrics';

interface RegressionResult {
  slope: number;
  intercept: number;
}

/**
 * Simple Ordinary Least Squares linear regression on index-ordered values.
 */
function linearRegression(points: Array<{ x: number; y: number }>): RegressionResult {
  if (points.length < 2) {
    return { slope: 0, intercept: points[0]?.y ?? 0 };
  }
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) {
    return { slope: 0, intercept: sumY / n };
  }
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function weightedAverage(values: number[]): number {
  if (values.length === 0) return 0;
  let weightSum = 0;
  let total = 0;
  values.forEach((v, idx) => {
    const w = idx + 1; // more recent workouts carry higher weight
    total += v * w;
    weightSum += w;
  });
  return total / weightSum;
}

function predictForType(
  workouts: WorkoutRow[],
  type: WorkoutType,
  weightKg: number,
  windowStartIso: string
) {
  const subset = workouts
    .filter((w) => w.type === type && w.distance_km > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const defaults =
    type === 'run'
      ? { distance: 4.5, pace: 6.4 }
      : { distance: 3.5, pace: 11.2 };

  if (subset.length === 0) {
    const dur = round(defaults.distance * defaults.pace, 1);
    return {
      expected_distance_km: defaults.distance,
      expected_pace_min_per_km: defaults.pace,
      expected_duration_mins: dur,
      expected_calories: calculateCalories(type, defaults.distance, dur, weightKg),
      distance_trend: 'steady' as const,
      pace_trend: 'steady' as const,
      slope_distance_per_day: 0,
      slope_pace_per_day: 0,
    };
  }

  const distPoints = subset.map((w) => ({
    x: diffDays(windowStartIso, w.date),
    y: w.distance_km,
  }));
  const pacePoints = subset
    .filter((w) => w.avg_pace > 0)
    .map((w) => ({
      x: diffDays(windowStartIso, w.date),
      y: w.avg_pace,
    }));

  const distReg = linearRegression(distPoints);
  const paceReg = linearRegression(pacePoints);

  const lastX = distPoints[distPoints.length - 1].x;
  const recentDistAvg = weightedAverage(subset.slice(-5).map((w) => w.distance_km));
  const recentPaceAvg = weightedAverage(
    subset
      .slice(-5)
      .filter((w) => w.avg_pace > 0)
      .map((w) => w.avg_pace)
  );

  // Blend weighted average (65%) with linear trend projection (35%), capped realistically
  const regDist = distReg.intercept + distReg.slope * (lastX + 1);
  const clampedRegDist = clamp(regDist, recentDistAvg * 0.8, recentDistAvg * 1.2);
  const expectedDistance = round(
    clamp(recentDistAvg * 0.65 + clampedRegDist * 0.35, 1.0, type === 'run' ? 25 : 15),
    2
  );

  const basePace = recentPaceAvg > 0 ? recentPaceAvg : defaults.pace;
  const regPace =
    pacePoints.length >= 2 ? paceReg.intercept + paceReg.slope * (lastX + 1) : basePace;
  const clampedRegPace = clamp(regPace, basePace * 0.9, basePace * 1.1);
  const expectedPace = round(
    clamp(
      basePace * 0.65 + clampedRegPace * 0.35,
      type === 'run' ? 3.5 : 7.5,
      type === 'run' ? 10.5 : 17.0
    ),
    2
  );

  const expectedDuration = round(expectedDistance * expectedPace, 1);
  const expectedCalories = calculateCalories(type, expectedDistance, expectedDuration, weightKg);

  const distanceTrend: 'up' | 'steady' | 'down' =
    distReg.slope > 0.025 ? 'up' : distReg.slope < -0.025 ? 'down' : 'steady';

  // For pace, lower min/km means faster!
  const paceTrend: 'faster' | 'steady' | 'slower' =
    paceReg.slope < -0.015 ? 'faster' : paceReg.slope > 0.015 ? 'slower' : 'steady';

  return {
    expected_distance_km: expectedDistance,
    expected_pace_min_per_km: expectedPace,
    expected_duration_mins: expectedDuration,
    expected_calories: expectedCalories,
    distance_trend: distanceTrend,
    pace_trend: paceTrend,
    slope_distance_per_day: clamp(distReg.slope, -0.08, 0.12),
    slope_pace_per_day: clamp(paceReg.slope, -0.05, 0.05),
  };
}

export function buildPredictionReport(params: {
  allWorkouts: WorkoutRow[];
  goals: DailyGoalsRow;
  weightKg: number;
  windowDays: number;
  todayIso?: string;
}): PredictionReport {
  const { allWorkouts, goals, weightKg, windowDays } = params;
  const todayIso = params.todayIso ?? formatISODate(new Date());
  const tomorrowIso = addDays(todayIso, 1);
  const windowStartIso = addDays(todayIso, -(windowDays - 1));

  const windowWorkouts = allWorkouts
    .filter((w) => w.date >= windowStartIso && w.date <= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date));

  const walkPred = predictForType(windowWorkouts, 'walk', weightKg, windowStartIso);
  const runPred = predictForType(windowWorkouts, 'run', weightKg, windowStartIso);

  // Determine confidence from sample density
  const confidence: 'low' | 'medium' | 'high' =
    windowWorkouts.length >= 12 ? 'high' : windowWorkouts.length >= 5 ? 'medium' : 'low';

  // Recent 7-day fatigue & streak analysis for the Routine Suggestion Engine
  const uniqueDates = Array.from(new Set(allWorkouts.map((w) => w.date))).sort();
  const lastWorkoutDate = uniqueDates.length > 0 ? uniqueDates[uniqueDates.length - 1] : null;
  const daysSinceLast = lastWorkoutDate ? Math.max(0, diffDays(lastWorkoutDate, todayIso)) : 99;

  // Count consecutive active days ending today or yesterday
  const dateSet = new Set(uniqueDates);
  let consecutiveActive = 0;
  let cursor = dateSet.has(todayIso) ? todayIso : addDays(todayIso, -1);
  while (dateSet.has(cursor)) {
    consecutiveActive += 1;
    cursor = addDays(cursor, -1);
  }

  const last7Start = addDays(todayIso, -6);
  const last7Workouts = allWorkouts.filter((w) => w.date >= last7Start && w.date <= todayIso);
  const lastWorkout =
    allWorkouts.length > 0
      ? [...allWorkouts].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0]
      : null;

  const recentRunCount = last7Workouts.filter((w) => w.type === 'run').length;
  const recentAvgMood =
    last7Workouts.length > 0
      ? last7Workouts.reduce((acc, w) => acc + w.energy_mood, 0) / last7Workouts.length
      : 3.5;

  // Fatigue score (0..100) weighted by recent run frequency, distance, mood, consecutive days
  const loadDistance = last7Workouts.reduce(
    (sum, w) => sum + w.distance_km * (w.type === 'run' ? 1.45 : 0.75),
    0
  );
  const moodPenalty = (4 - recentAvgMood) * 10;
  const streakPenalty = Math.min(28, consecutiveActive * 4.5);
  const restRelief = Math.min(35, daysSinceLast * 14);
  const fatigueScore = Math.round(clamp(loadDistance * 1.4 + moodPenalty + streakPenalty - restRelief, 8, 96));

  let routineCategory: PredictionReport['routine_suggestion']['category'];
  let routineTitle: string;
  let routineType: WorkoutType;
  let targetDistance: number;
  let targetPace: number;
  let intensityLabel: string;
  const reasons: string[] = [];

  if (allWorkouts.length === 0) {
    routineCategory = 'light_recovery_walk';
    routineTitle = 'Starter Morning Walk';
    routineType = 'walk';
    targetDistance = 3.0;
    targetPace = 11.5;
    intensityLabel = 'Easy';
    reasons.push('No workouts logged yet — start with an enjoyable 3 km morning walk.');
    reasons.push('After 3–5 sessions, predictions adapt automatically to your real pace.');
  } else if (fatigueScore >= 72 || consecutiveActive >= 6 || (lastWorkout?.type === 'run' && recentRunCount >= 4)) {
    routineCategory = 'light_recovery_walk';
    routineTitle = 'Light Recovery Walk';
    routineType = 'walk';
    targetDistance = round(clamp(walkPred.expected_distance_km * 0.85, 2.5, 5.0), 1);
    targetPace = round(walkPred.expected_pace_min_per_km + 0.5, 2);
    intensityLabel = 'Low Intensity';
    if (consecutiveActive >= 5) {
      reasons.push(`You're on a ${consecutiveActive}-day active streak — an active recovery walk protects your joints.`);
    }
    if (recentRunCount >= 3) {
      reasons.push(`You've already logged ${recentRunCount} runs in the last 7 days.`);
    }
    if (lastWorkout?.type === 'run') {
      reasons.push(`Yesterday's session was a ${lastWorkout.distance_km.toFixed(1)} km run — ease off today.`);
    }
  } else if (daysSinceLast >= 2 || (fatigueScore <= 46 && lastWorkout?.type === 'walk' && recentAvgMood >= 3.8)) {
    routineCategory = 'fast_run';
    routineTitle = 'Tempo Fast Run';
    routineType = 'run';
    targetDistance = round(clamp(runPred.expected_distance_km * 1.04, 3.0, 14.0), 1);
    targetPace = round(Math.max(4.0, runPred.expected_pace_min_per_km - 0.18), 2);
    intensityLabel = 'High Intensity';
    if (daysSinceLast >= 2) {
      reasons.push(`Fresh legs after ${daysSinceLast} rest days — ideal window for a stronger run.`);
    } else {
      reasons.push('Low fatigue and strong mood rating after your last recovery walk.');
    }
    reasons.push(`Aim near ${targetPace.toFixed(2)} min/km to build aerobic speed safely.`);
  } else if (lastWorkout?.type === 'run') {
    routineCategory = 'light_recovery_walk';
    routineTitle = 'Brisk Morning Walk';
    routineType = 'walk';
    targetDistance = round(walkPred.expected_distance_km, 1);
    targetPace = round(walkPred.expected_pace_min_per_km, 2);
    intensityLabel = 'Moderate Recovery';
    reasons.push(`Alternating a brisk walk after your ${lastWorkout.distance_km.toFixed(1)} km run boosts consistency.`);
    reasons.push(`Recent energy/mood averages ${recentAvgMood.toFixed(1)}/5.`);
  } else {
    routineCategory = 'steady_jog';
    routineTitle = 'Steady Aerobic Jog';
    routineType = 'run';
    targetDistance = round(runPred.expected_distance_km, 1);
    targetPace = round(runPred.expected_pace_min_per_km, 2);
    intensityLabel = 'Moderate Intensity';
    reasons.push('Balanced fatigue score makes tomorrow great for a conversational-pace jog.');
    reasons.push(`Targets your rolling ${windowDays}-day trend without overtraining.`);
  }

  const targetDuration = round(targetDistance * targetPace, 1);

  // Monthly goal ETA projections
  const currentMonth = todayIso.slice(0, 7);
  const monthWorkouts = allWorkouts.filter((w) => w.date.startsWith(currentMonth));
  const completedMonthDist = round(
    monthWorkouts.reduce((sum, w) => sum + w.distance_km, 0),
    2
  );
  const completedMonthCals = monthWorkouts.reduce((sum, w) => sum + w.calories, 0);

  const avgDailyDist = round(
    windowWorkouts.reduce((sum, w) => sum + w.distance_km, 0) / Math.max(1, Math.min(windowDays, Math.max(7, uniqueDates.length ? diffDays(windowWorkouts[0]?.date ?? todayIso, todayIso) + 1 : 7))),
    2
  );
  const avgDailyCals = Math.round(
    windowWorkouts.reduce((sum, w) => sum + w.calories, 0) / Math.max(1, Math.min(windowDays, Math.max(7, uniqueDates.length ? diffDays(windowWorkouts[0]?.date ?? todayIso, todayIso) + 1 : 7)))
  );

  const todayDate = parseISODate(todayIso);
  const daysInMonth = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(0, daysInMonth - todayDate.getDate());

  const remDist = Math.max(0, round(goals.monthly_distance_km - completedMonthDist, 2));
  const daysToDist = remDist === 0 ? 0 : avgDailyDist > 0 ? Math.ceil(remDist / avgDailyDist) : null;
  const estDistDate = daysToDist === null ? null : addDays(todayIso, daysToDist);

  const remCals = Math.max(0, goals.monthly_calories - completedMonthCals);
  const daysToCals = remCals === 0 ? 0 : avgDailyCals > 0 ? Math.ceil(remCals / avgDailyCals) : null;
  const estCalsDate = daysToCals === null ? null : addDays(todayIso, daysToCals);

  // Build visual chart: last 10 days actual + next 14 days predicted
  const forecastChart: PredictionReport['forecast_14_days'] = [];

  for (let i = -9; i <= 0; i++) {
    const d = addDays(todayIso, i);
    const dayItems = allWorkouts.filter((w) => w.date === d);
    if (dayItems.length > 0) {
      const totalDist = round(dayItems.reduce((s, w) => s + w.distance_km, 0), 2);
      const totalDur = dayItems.reduce((s, w) => s + w.duration_mins, 0);
      const weightedPace = totalDist > 0 ? round(totalDur / totalDist, 2) : null;
      const dominantType: WorkoutType = dayItems.some((w) => w.type === 'run') ? 'run' : 'walk';
      forecastChart.push({
        date: d,
        label: getShortDateLabel(d),
        is_future: false,
        actual_distance_km: totalDist,
        predicted_distance_km: i === 0 ? totalDist : null, // smooth anchor line
        actual_pace: weightedPace,
        predicted_pace: i === 0 ? weightedPace : null,
        type: dominantType,
      });
    } else {
      forecastChart.push({
        date: d,
        label: getShortDateLabel(d),
        is_future: false,
        actual_distance_km: 0,
        predicted_distance_km: null,
        actual_pace: null,
        predicted_pace: null,
        type: 'walk',
      });
    }
  }

  // Alternate predicted walk/run rhythm naturally across next 14 days
  let nextType: WorkoutType = routineType;
  for (let i = 1; i <= 14; i++) {
    const d = addDays(todayIso, i);
    const isRun = nextType === 'run';
    const base = isRun ? runPred : walkPred;
    const growth = clamp(base.slope_distance_per_day * i * 0.45, -0.4, 1.1);
    const paceShift = clamp(base.slope_pace_per_day * i * 0.4, -0.45, 0.35);

    const predDist = round(clamp(base.expected_distance_km + growth, 1.5, isRun ? 20 : 12), 2);
    const predPace = round(
      clamp(base.expected_pace_min_per_km + paceShift, isRun ? 3.8 : 7.8, isRun ? 9.5 : 15.5),
      2
    );

    forecastChart.push({
      date: d,
      label: getShortDateLabel(d),
      is_future: true,
      actual_distance_km: null,
      predicted_distance_km: predDist,
      actual_pace: null,
      predicted_pace: predPace,
      type: nextType,
    });

    // Simple sustainable alternation pattern
    nextType = i % 2 === 0 ? routineType : routineType === 'run' ? 'walk' : 'run';
  }

  // Natural-language insights
  const insights: string[] = [];
  if (runPred.pace_trend === 'faster') {
    insights.push('Your running pace is trending faster over the selected window — nice consistency!');
  } else if (runPred.pace_trend === 'slower') {
    insights.push('Your running pace has slowed slightly — prioritize sleep, hydration, and recovery walks.');
  }
  if (walkPred.distance_trend === 'up' || runPred.distance_trend === 'up') {
    insights.push('Weekly morning distance is climbing steadily toward stronger aerobic endurance.');
  }
  if (daysToDist !== null && remDist > 0) {
    insights.push(
      daysToDist <= daysLeftInMonth
        ? `At ${avgDailyDist} km/day, you're on track to hit ${goals.monthly_distance_km} km about ${daysLeftInMonth - daysToDist} day(s) early.`
        : `To reach ${goals.monthly_distance_km} km this month, aim for ~${round(remDist / Math.max(1, daysLeftInMonth), 1)} km/day.`
    );
  }
  if (insights.length === 0) {
    insights.push('Log 3–4 more morning sessions to unlock sharper distance and pace trend lines.');
  }

  return {
    generated_at: new Date().toISOString(),
    window_days: windowDays,
    data_points: windowWorkouts.length,
    confidence,
    tomorrow: {
      date: tomorrowIso,
      recommended_type: routineType,
      walk_prediction: {
        expected_distance_km: walkPred.expected_distance_km,
        expected_pace_min_per_km: walkPred.expected_pace_min_per_km,
        expected_duration_mins: walkPred.expected_duration_mins,
        expected_calories: walkPred.expected_calories,
        distance_trend: walkPred.distance_trend,
        pace_trend: walkPred.pace_trend,
      },
      run_prediction: {
        expected_distance_km: runPred.expected_distance_km,
        expected_pace_min_per_km: runPred.expected_pace_min_per_km,
        expected_duration_mins: runPred.expected_duration_mins,
        expected_calories: runPred.expected_calories,
        distance_trend: runPred.distance_trend,
        pace_trend: runPred.pace_trend,
      },
    },
    routine_suggestion: {
      category: routineCategory,
      title: routineTitle,
      type: routineType,
      target_distance_km: targetDistance,
      target_pace_min_per_km: targetPace,
      target_duration_mins: targetDuration,
      intensity_label: intensityLabel,
      reasons,
      fatigue_score: fatigueScore,
      consecutive_active_days: consecutiveActive,
      days_since_last_workout: daysSinceLast,
    },
    goal_eta: {
      monthly_distance_goal_km: goals.monthly_distance_km,
      monthly_distance_completed_km: completedMonthDist,
      monthly_distance_remaining_km: remDist,
      avg_daily_distance_km: avgDailyDist,
      estimated_distance_completion_date: estDistDate,
      days_to_distance_goal: daysToDist,
      monthly_distance_on_track: daysToDist !== null && daysToDist <= daysLeftInMonth,
      monthly_calories_goal: goals.monthly_calories,
      monthly_calories_completed: completedMonthCals,
      monthly_calories_remaining: remCals,
      avg_daily_calories: avgDailyCals,
      estimated_calories_completion_date: estCalsDate,
      days_to_calories_goal: daysToCals,
      monthly_calories_on_track: daysToCals !== null && daysToCals <= daysLeftInMonth,
    },
    forecast_14_days: forecastChart,
    insights,
  };
}
