import { execute, queryOne, runTransaction } from './index';
import { calculateCalories, calculatePace, formatISODate } from '../utils/metrics';

interface SeedTemplate {
  daysAgo: number;
  type: 'walk' | 'run';
  distanceKm: number;
  durationMins: number;
  mood: number;
  route: string;
  weather: string;
  startHour: string;
}

const ROUTES_WALK = [
  'Lakefront loop — flat shaded path',
  'Neighborhood park inner trail',
  'Marina promenade morning breeze',
  'Riverbank boardwalk out-and-back',
  'Botanical garden perimeter walk',
];

const ROUTES_RUN = [
  'Stadium track tempo intervals',
  'Coastal highway straightaway',
  'Park 5K loop — rolling incline',
  'Greenway bike path negative split',
  'Hillside trail steady climb',
];

const WEATHERS = [
  'Cool 22°C, clear sunrise',
  'Mild 24°C, light breeze',
  'Fresh 21°C, partly cloudy',
  'Warm 26°C, humid morning',
  'Crisp 20°C, golden hour haze',
  'Overcast 23°C, calm air',
];

function buildRealisticHistory(): SeedTemplate[] {
  const items: SeedTemplate[] = [
    // Older weeks (progressing upward slightly so predictions show authentic trend)
    { daysAgo: 28, type: 'walk', distanceKm: 3.2, durationMins: 38, mood: 3, route: ROUTES_WALK[0], weather: WEATHERS[2], startHour: '06:15' },
    { daysAgo: 27, type: 'run', distanceKm: 4.0, durationMins: 26.8, mood: 4, route: ROUTES_RUN[1], weather: WEATHERS[0], startHour: '06:05' },
    { daysAgo: 26, type: 'walk', distanceKm: 3.5, durationMins: 40, mood: 4, route: ROUTES_WALK[1], weather: WEATHERS[1], startHour: '06:20' },
    { daysAgo: 24, type: 'run', distanceKm: 4.4, durationMins: 28.6, mood: 4, route: ROUTES_RUN[2], weather: WEATHERS[4], startHour: '06:00' },
    { daysAgo: 23, type: 'walk', distanceKm: 3.6, durationMins: 41, mood: 3, route: ROUTES_WALK[2], weather: WEATHERS[3], startHour: '06:25' },
    { daysAgo: 22, type: 'run', distanceKm: 4.2, durationMins: 27.3, mood: 4, route: ROUTES_RUN[0], weather: WEATHERS[5], startHour: '06:10' },
    { daysAgo: 20, type: 'walk', distanceKm: 4.0, durationMins: 45, mood: 4, route: ROUTES_WALK[3], weather: WEATHERS[0], startHour: '06:12' },
    { daysAgo: 19, type: 'run', distanceKm: 4.8, durationMins: 30.7, mood: 5, route: ROUTES_RUN[3], weather: WEATHERS[4], startHour: '05:55' },
    { daysAgo: 18, type: 'walk', distanceKm: 3.8, durationMins: 43, mood: 4, route: ROUTES_WALK[4], weather: WEATHERS[1], startHour: '06:18' },
    { daysAgo: 16, type: 'run', distanceKm: 5.0, durationMins: 31.8, mood: 5, route: ROUTES_RUN[2], weather: WEATHERS[2], startHour: '06:00' },
    { daysAgo: 15, type: 'walk', distanceKm: 3.9, durationMins: 44, mood: 4, route: ROUTES_WALK[0], weather: WEATHERS[0], startHour: '06:15' },
    { daysAgo: 13, type: 'run', distanceKm: 5.2, durationMins: 32.5, mood: 5, route: ROUTES_RUN[1], weather: WEATHERS[4], startHour: '05:58' },
    { daysAgo: 12, type: 'walk', distanceKm: 4.1, durationMins: 46, mood: 4, route: ROUTES_WALK[2], weather: WEATHERS[5], startHour: '06:10' },
    { daysAgo: 11, type: 'run', distanceKm: 4.9, durationMins: 30.8, mood: 4, route: ROUTES_RUN[0], weather: WEATHERS[1], startHour: '06:02' },
    { daysAgo: 9, type: 'walk', distanceKm: 4.3, durationMins: 47.5, mood: 4, route: ROUTES_WALK[3], weather: WEATHERS[0], startHour: '06:14' },
    { daysAgo: 8, type: 'run', distanceKm: 5.5, durationMins: 34.1, mood: 5, route: ROUTES_RUN[3], weather: WEATHERS[2], startHour: '05:56' },
    { daysAgo: 7, type: 'walk', distanceKm: 4.0, durationMins: 44.5, mood: 4, route: ROUTES_WALK[1], weather: WEATHERS[1], startHour: '06:20' },
    // Recent active 5-day streak for lively dashboard
    { daysAgo: 5, type: 'run', distanceKm: 5.4, durationMins: 33.2, mood: 5, route: ROUTES_RUN[2], weather: WEATHERS[4], startHour: '06:00' },
    { daysAgo: 4, type: 'walk', distanceKm: 4.4, durationMins: 48, mood: 4, route: ROUTES_WALK[4], weather: WEATHERS[0], startHour: '06:12' },
    { daysAgo: 3, type: 'run', distanceKm: 5.7, durationMins: 34.8, mood: 5, route: ROUTES_RUN[1], weather: WEATHERS[2], startHour: '05:54' },
    { daysAgo: 2, type: 'walk', distanceKm: 4.5, durationMins: 48.5, mood: 4, route: ROUTES_WALK[0], weather: WEATHERS[1], startHour: '06:08' },
    { daysAgo: 1, type: 'run', distanceKm: 6.0, durationMins: 36.2, mood: 4, route: ROUTES_RUN[3], weather: WEATHERS[0], startHour: '05:52' },
  ];

  return items;
}

export function seedDemoWorkoutsIfEmpty(force = false): number {
  const countRow = queryOne<{ total: number }>('SELECT COUNT(*) AS total FROM workouts');
  if (!force && countRow && countRow.total > 0) {
    return 0;
  }

  const user = queryOne<{ weight_kg: number }>('SELECT weight_kg FROM users WHERE id = 1');
  const weightKg = user?.weight_kg ?? 70;
  const templates = buildRealisticHistory();
  const today = new Date();

  return runTransaction(() => {
    let inserted = 0;
    for (const item of templates) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - item.daysAgo);
      const dateStr = formatISODate(d);
      const startedAt = `${dateStr}T${item.startHour}:00`;
      const pace = calculatePace(item.durationMins, item.distanceKm);
      const calories = calculateCalories(item.type, item.distanceKm, item.durationMins, weightKg);

      execute(
        `INSERT INTO workouts (
          user_id, type, date, started_at, duration_mins, distance_km,
          calories, avg_pace, energy_mood, route_notes, weather_notes
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.type,
          dateStr,
          startedAt,
          item.durationMins,
          item.distanceKm,
          calories,
          pace,
          item.mood,
          item.route,
          item.weather,
        ]
      );
      inserted += 1;
    }
    return inserted;
  });
}
