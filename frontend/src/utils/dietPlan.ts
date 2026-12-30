import type { GoalType, UserProfile } from '../types';
import { calculateBmi } from './healthCalc';

export interface DietPlan {
  goalType: GoalType;
  headline: string;
  tamilHeadline: string;
  weightActionText: string;
  dailyCalorieHint: string;
  eatList: Array<{ meal: string; items: string }>;
  avoidList: string[];
  tips: string[];
}

export function calculateAgeFromDob(dob?: string): number {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return 26;
  const [y, m, d] = dob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  const diffM = now.getMonth() + 1 - m;
  if (diffM < 0 || (diffM === 0 && now.getDate() < d)) age -= 1;
  return Math.max(10, Math.min(120, age));
}

export function resolveGoalType(user: UserProfile): GoalType {
  if (user.goal_type === 'lose' || user.goal_type === 'gain' || user.goal_type === 'maintain') {
    return user.goal_type;
  }
  const target = user.target_weight_kg ?? user.weight_kg;
  if (user.weight_kg - target > 0.5) return 'lose';
  if (target - user.weight_kg > 0.5) return 'gain';
  return 'maintain';
}

export function buildPersonalDietPlan(user: UserProfile, tdee: number): DietPlan {
  const goalType = resolveGoalType(user);
  const bmi = calculateBmi(user.weight_kg, user.height_cm ?? 170, user.target_weight_kg);
  const target = user.target_weight_kg ?? bmi.idealMidKg;
  const diffKg = Math.round(Math.abs(user.weight_kg - target) * 10) / 10;

  if (goalType === 'lose') {
    const eatCal = Math.max(1200, tdee - 500);
    return {
      goalType,
      headline: 'Fat Loss & Lean Morning Plan',
      tamilHeadline: 'எடை குறைப்பதற்கான உணவுத் திட்டம்',
      weightActionText: `${diffKg > 0 ? diffKg : Math.max(0, bmi.deltaToIdealKg)} kg குறைக்க வேண்டும் (Target: ${target} kg)`,
      dailyCalorieHint: `~${eatCal} kcal/day (500 kcal Calorie Deficit)`,
      eatList: [
        { meal: 'Morning (காலை)', items: 'Ragi Koozh, 2 Idli + Sambar, Oats + Chia, or 2 Boiled Eggs + Black Coffee/Green Tea' },
        { meal: 'Lunch (மதியம்)', items: 'Small portion rice/millets + lots of Poriyal, Dal/Sambar, Curd, or Grilled Fish/Chicken' },
        { meal: 'Snacks (மாலை)', items: 'Boiled Sundal / Sprouts, Cucumber/Fruit bowl, Roasted Chana, Buttermilk (Neer Mor)' },
        { meal: 'Dinner (இரவு — Light!)', items: '2 Chapati / Wheat Dosa + Veg Kurma, Vegetable Soup + Egg Whites (finish before 8:30 PM)' },
      ],
      avoidList: [
        'Sugary Tea/Coffee, Cool Drinks & Packed Fruit Juices',
        'Deep-fried snacks: Bajji, Bonda, Vada, Samosa, Parotta',
        'Bakery items: White bread, puffs, cakes, biscuits',
        'Heavy white rice or biryani late at night (after 9 PM)',
        'Extra oil, mayonnaise, and salty instant noodles',
      ],
      tips: [
        'Drink 500 ml water 20 minutes before lunch & dinner.',
        'Aim for 35–45 mins morning brisk walk or jogging daily.',
        'Keep dinner light so your body burns fat overnight!',
      ],
    };
  }

  if (goalType === 'gain') {
    const eatCal = Math.round(tdee + 400);
    return {
      goalType,
      headline: 'Healthy Muscle & Weight Gain Plan',
      tamilHeadline: 'ஆரோக்கியமாக எடை கூட்டுவதற்கான உணவுத் திட்டம்',
      weightActionText: `${diffKg > 0 ? diffKg : Math.abs(bmi.deltaToIdealKg)} kg கூட்ட வேண்டும் (Target: ${target} kg)`,
      dailyCalorieHint: `~${eatCal} kcal/day (+400 kcal Calorie Surplus)`,
      eatList: [
        { meal: 'Morning (காலை)', items: 'Ven Pongal with ghee, 3–4 Idli/Dosa + chutney, 2–3 Eggs + Banana Milkshake / Oats with Peanut Butter' },
        { meal: 'Lunch (மதியம்)', items: 'Full Meals (Rice + Dal + Ghee + Veg), Chicken/Fish/Paneer curry + Curd' },
        { meal: 'Snacks (மாலை)', items: 'Handful of Badam/Cashews/Peanuts, Boiled Sweet Potato, Banana, Dates & Milk' },
        { meal: 'Dinner (இரவு)', items: '3 Chapati / Dosa + Paneer/Egg/Chicken gravy + warm glass of milk before bed' },
      ],
      avoidList: [
        'Skipping breakfast or long gaps (>4 hours) between meals',
        'Drinking excessive water right before eating (reduces appetite)',
        'Empty junk/deep-fried chips & sodas that only add belly fat',
        'Overdoing long cardio without eating enough protein',
      ],
      tips: [
        'Add strength workouts (push-ups, squats, weights) 3–4 days/week.',
        'Include protein (eggs, dal, chicken, paneer, milk) in EVERY meal.',
        'Sleep 7.5–8 hours daily for healthy muscle recovery!',
      ],
    };
  }

  return {
    goalType: 'maintain',
    headline: 'Balanced Fit & Maintain Plan',
    tamilHeadline: 'ஆரோக்கியமான எடை பராமரிப்பு திட்டம்',
    weightActionText: `Healthy zone! Maintain around ${target} kg`,
    dailyCalorieHint: `~${tdee} kcal/day (Balanced Maintenance)`,
    eatList: [
      { meal: 'Morning (காலை)', items: 'Idli/Dosa + Sambar, Poha/Upma, or Eggs + fresh seasonal fruit' },
      { meal: 'Lunch (மதியம்)', items: 'Balanced plate: 50% vegetables, 25% rice/chapati, 25% dal/fish/chicken' },
      { meal: 'Snacks (மாலை)', items: 'Sundal, roasted nuts, fresh fruit, or buttermilk / light tea' },
      { meal: 'Dinner (இரவு)', items: '2 Chapati / Wheat Dosa + light curry or soup' },
    ],
    avoidList: [
      'Excess refined sugar and late-night junk food',
      'Skipping water after morning walk/run sessions',
      'Long sedentary sitting without evening stretching',
    ],
    tips: [
      'Stay consistent with 4–5 morning walks/runs each week.',
      'Check your weight once a week at the same morning time.',
    ],
  };
}
