
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AppView, MenuItem, CartItem, UserProfile, NutritionGoal, HungerLevel } from './types';
import { MENU_ITEMS, CATEGORIES } from './constants';
import * as apiService from './services/apiService';
import { getUserId, setUserId, getRestroId, setRestroId, setCartId, getCartId, resetSession, setTableNumber, getTableNumber, setFloorName, getFloorName, getRegenerate, setRegenerate, getJoinedGroup, setJoinedGroup, API_CONFIG } from './config';
import SetGoalScreen from './components/SetGoalScreen';

/**
 * --- UTILS & SAFETY ---
 */

// Safety for sandboxed environments
if (typeof window !== 'undefined') {
  (window as any).process = (window as any).process || { env: {} };
  // Clear session on every reload/fresh visit
  resetSession();
}

const parseVal = (val: any) => {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') {
    const rounded = Math.round(val);
    return isNaN(rounded) ? 0 : rounded;
  }
  if (typeof val === 'string') return parseInt(val.replace(/\D/g, '')) || 0;
  return 0;
};

const safeNumber = (val: any, defaultValue: number = 0) => {
  if (val === undefined || val === null) return defaultValue;
  const num = typeof val === 'number' ? val : parseFloat(val);
  return (isNaN(num) || !isFinite(num)) ? defaultValue : Math.round(num);
};

const calculateAge = (dob: string | undefined): number | null => {
  if (!dob || dob === 'DD/MM/YYYY' || dob.includes('DD')) return null;
  const parts = dob.split('/');
  if (parts.length < 3) return null;
  const day = parseInt(parts[0]);
  const month = parseInt(parts[1]) - 1;
  const year = parseInt(parts[2]);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  const birthDate = new Date(year, month, day);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
};

const parseHeightToCm = (h: any): number | null => {
  if (!h || h === "Set your height..." || String(h).includes('Set')) return null;
  const hStr = String(h);
  if (hStr.includes("'")) {
    const match = hStr.match(/(\d+)'\s*(\d+)"/);
    if (!match) return null;
    const feet = parseInt(match[1]);
    const inches = parseInt(match[2]);
    return Math.round((feet * 12 + inches) * 2.54);
  }
  return parseInt(hStr.replace(/\D/g, '')) || null;
};

const parseWeightToKg = (w: any): number | null => {
  if (!w || w === "Set your weight..." || String(w).includes('Set')) return null;
  const wStr = String(w);
  const val = parseFloat(wStr.replace(/[^\d.]/g, ''));
  if (isNaN(val)) return null;
  if (wStr.toLowerCase().includes('lbs')) {
    return Math.round(val / 2.20462);
  }
  return Math.round(val);
};

const getUserComputationData = (user: UserProfile) => {
  const realGender = user.gender;
  const realAge = user.dob ? ((): number | null => {
    const parts = user.dob.split(/[/-]/);
    if (parts.length === 3) {
      let d, m, y;
      if (parts[0].length === 4) { [y, m, d] = parts; }
      else { [d, m, y] = parts; }
      const birthDate = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      if (today.getMonth() < birthDate.getMonth() || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())) {
        age--;
      }
      return age;
    }
    return null;
  })() : null;

  const realHeight = user.height ? ((): number | null => {
    const h = user.height;
    if (h.includes('cm')) return parseFloat(h);
    if (h.includes("'")) {
      const parts = h.split("'");
      const feet = parseInt(parts[0]);
      const inches = parseInt(parts[1]?.replace('"', '') || '0');
      return (feet * 12 + inches) * 2.54;
    }
    return parseFloat(h) || null;
  })() : null;

  const realWeight = user.weight ? ((): number | null => {
    const w = user.weight;
    if (w.toLowerCase().includes('lb')) return parseFloat(w) / 2.20462;
    return parseFloat(w) || null;
  })() : null;

  // Case 1: Defaults (Applied when 0 data is given by User)
  let gender = realGender || "Male";
  let age = realAge !== null ? realAge : 18;
  let height = realHeight !== null ? realHeight : (gender === "Female" ? 158 : 170);
  let weight = realWeight !== null ? realWeight : (gender === "Female" ? 55 : 64);
  let lifeRoutine = user.activity || "Moderate";
  let goal = user.goal || "Healthy Eating";
  let macroType = user.macroType || "balanced";

  // Case 2: Only Gender is given
  if (realGender && realAge === null && realHeight === null && realWeight === null) {
    if (realGender === "Male") {
      height = 170; weight = 64;
    } else if (realGender === "Female") {
      height = 158; weight = 55;
    }
  }

  // Case 3: Only Age is given
  if (realAge !== null && !realGender && realHeight === null && realWeight === null) {
    if (realAge >= 18) {
      height = 170; weight = 64;
    } else {
      height = Math.round(75 + 5.7 * realAge);
      weight = Math.round(3.3 * realAge + 7);
    }
  }

  // Case 4: Age and Gender are given
  if (realAge !== null && realGender && realHeight === null && realWeight === null) {
    if (realAge >= 18) {
      if (realGender === "Male") {
        height = 170; weight = 64;
      } else {
        height = 158; weight = 55;
      }
    } else {
      if (realGender === "Male") {
        height = Math.round(75 + 5.7 * realAge);
        weight = Math.round(3.3 * realAge + 7);
      } else {
        height = Math.round(74 + 5.0 * realAge);
        weight = Math.round(3.0 * realAge + 6);
      }
    }
  }

  return { gender, age, height, weight, lifeRoutine, goal, macroType };
};

const calculateSuggestedGoal = (user: UserProfile): NutritionGoal => {
  const data = getUserComputationData(user);
  const KCAL_VALS = { protein: 4.1, carb: 3.75, fat: 8.8 };

  const numAge = data.age;
  const numWeight = data.weight;
  const numHeight = data.height;
  const gender = (data.gender || 'Male').toLowerCase();

  // BMR (Mifflin-St Jeor)
  const bmr = gender === 'male'
    ? 10 * numWeight + 6.25 * numHeight - 5 * numAge + 5
    : 10 * numWeight + 6.25 * numHeight - 5 * numAge - 161;

  // Activity multipliers from macro.jsx
  const activityMultipliers: Record<string, number> = {
    'Sedentary': 1.2,
    'Light': 1.375,
    'Moderate': 1.465,
    'Active': 1.55,
    'Very active': 1.725,
    'Super active': 1.9,
    'Extra active': 1.9
  };
  const multiplier = activityMultipliers[data.lifeRoutine] || 1.2;
  const tdee = bmr * multiplier;

  // Goal Factor
  let goalAdjustment = 0;
  const g = (data.goal || '').toLowerCase();
  if (g.includes('loss') || g.includes('lean')) {
    goalAdjustment = -500;
  } else if (g.includes('gain') || g.includes('strength') || g.includes('muscle')) {
    goalAdjustment = 500;
  }

  const calorieGoal = tdee + goalAdjustment;
  const perMealKcal = Math.round(calorieGoal / 3);

  // Macros Ranges logic from macro.jsx (adapted for calorieGoal)
  const proteinMin = Math.max(60, numWeight * 0.83);
  const proteinMax = (0.35 * calorieGoal) / KCAL_VALS.protein;
  const fatMin = (0.2 * calorieGoal) / KCAL_VALS.fat;
  const fatMax = (0.35 * calorieGoal) / KCAL_VALS.fat;
  const carbMin = (0.4 * calorieGoal) / KCAL_VALS.carb;
  const carbMax = (calorieGoal - proteinMin * KCAL_VALS.protein - fatMin * KCAL_VALS.fat) / KCAL_VALS.carb;

  // Suggested Macros
  const presets: Record<string, any> = {
    balanced: { protein: 0.25, carbs: 0.5, fat: 0.25 },
    lowFat: { protein: 0.275, carbs: 0.525, fat: 0.2 },
    lowCarb: { protein: 0.3, carbs: 0.4, fat: 0.3 },
    highProtein: { protein: 0.35, carbs: 0.425, fat: 0.225 },
  };

  const p = presets[data.macroType || 'balanced'] || presets.balanced;

  const protein = Math.min(Math.max((p.protein * calorieGoal) / KCAL_VALS.protein, proteinMin), proteinMax);
  const carb = Math.min(Math.max((p.carbs * calorieGoal) / KCAL_VALS.carb, carbMin), carbMax);
  const fat = Math.min(Math.max((p.fat * calorieGoal) / KCAL_VALS.fat, fatMin), fatMax);

  return {
    kcal: perMealKcal,
    protein: Math.round(protein / 3),
    carb: Math.round(carb / 3),
    fat: Math.round(fat / 3),
    fiber: 18
  };
};

/**
 * Get current meal time based on current hour
 * meal_times = {
 *   "Breakfast": (3, 11),   # 3:00 AM - 10:59 AM
 *   "Lunch": (11, 16),      # 11:00 AM - 3:59 PM
 *   "Snacks": (16, 17),     # 4:00 PM - 4:59 PM
 *   "Dinner": (17, 3),      # 5:00 PM - 02:59 AM (wraps around midnight)
 * }
 */
const getCurrentMealTime = (): string => {
  const now = new Date();
  const currentHour = now.getHours();

  // Breakfast: 3:00 AM - 10:59 AM (hours 3-10)
  if (currentHour >= 3 && currentHour < 11) {
    return 'Breakfast';
  }

  // Lunch: 11:00 AM - 3:59 PM (hours 11-15)
  if (currentHour >= 11 && currentHour < 16) {
    return 'Lunch';
  }

  // Snacks: 4:00 PM - 4:59 PM (hours 16-16)
  if (currentHour >= 16 && currentHour < 17) {
    return 'Snacks';
  }

  // Dinner: 5:00 PM - 2:59 AM (hours 17-23 or 0-2, wraps around midnight)
  // This covers hours 17, 18, 19, 20, 21, 22, 23, 0, 1, 2
  return 'Dinner';
};

/**
 * Get the goal label text based on current meal time
 */
const getMealGoalLabel = (): string => {
  const mealTime = getCurrentMealTime();
  return `Your ${mealTime} Goal`;
};

/**
 * --- UI PRIMITIVES ---
 */

function BatteryIcon({ level }: { level: string }) {
  const type = level === 'High' ? 'High' : (level === 'Moderate' || level === 'Medium') ? 'Medium' : 'Low';

  const config = {
    High: { color: '#ff3b30', segments: 4 },
    Medium: { color: '#ff9500', segments: 2 },
    Low: { color: '#ffcc00', segments: 1 }
  };

  const { color, segments } = config[type];

  return (
    <div className="w-4 h-6 relative flex items-center justify-center shrink-0">
      <div className="absolute inset-0 border border-white/15 bg-white/5 rounded-[3.5px] backdrop-blur-[1px] shadow-[inset_0_0_6px_rgba(255,255,255,0.05)] overflow-hidden flex flex-col-reverse p-[1px] space-y-reverse space-y-[1px]">
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="flex-1 rounded-[1px] transition-all duration-700"
            style={{
              background: i < segments
                ? `linear-gradient(180deg, ${color}cc 0%, ${color} 100%)`
                : 'rgba(255,255,255,0.03)',
              boxShadow: i < segments ? `0 1px 2px rgba(0,0,0,0.3)` : 'none',
              border: i < segments ? '0.5px solid rgba(255,255,255,0.1)' : 'none'
            }}
          />
        ))}
      </div>
      <div className="absolute -top-[2px] left-1/2 -translate-x-1/2 w-2 h-[2.5px] bg-[#3a3a3c] rounded-t-[1.5px] border-x border-t border-white/10" />
    </div>
  );
}

function BrandLogo({ size = 'large' }: { size?: 'small' | 'large' }) {
  const isLarge = size === 'large';
  return (
    <div className="flex flex-col items-center w-[104px] mx-auto">
      <div className="flex items-baseline">
        <div className="h-[18px] w-[89px]">
          <svg width="89" height="18" viewBox="0 0 89 18" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 17.7995H3.25514V11.0694H8.32322V8.25966H3.25514V4.47044H9.75262V1.66066H0V17.7995Z" fill="#00C600" />
            <path d="M14.6007 4.84828H11.343V17.7995H14.6007V4.84828Z" fill="white" />
            <path d="M12.9923 0C12.4374 0 11.9618 0.1928 11.5834 0.575835C11.2049 0.958869 11.0106 1.43445 11.0106 1.99229C11.0106 2.55014 11.2024 3.02829 11.5834 3.40875C11.9618 3.78922 12.4374 3.98201 12.9923 3.98201C13.5318 3.98201 13.9998 3.78921 14.3782 3.40618C14.7567 3.02572 14.951 2.54756 14.951 1.98972C14.951 1.43188 14.7592 0.953733 14.3782 0.573269C13.9972 0.192805 13.5344 0 12.9923 0Z" fill="white" />
            <path d="M20.8322 1.81491H17.554V4.84834H16.1221V7.65812H17.554V14.036C17.554 15.3394 17.9018 16.306 18.5845 16.9075C19.2545 17.4988 20.2108 17.797 21.4305 17.797H23.7856V14.9435H21.8703C21.4689 14.9435 21.1722 14.8741 21.0342 14.7455C20.868 14.5913 20.8347 14.2725 20.8347 14.036V7.65812H23.7856V4.84834H20.8347V1.81491H20.8322Z" fill="white" />
            <path d="M32.8195 10.7146C32.2391 10.4653 31.4924 10.2159 30.6077 9.97941C29.9582 9.79175 29.4647 9.63494 29.1348 9.51154C28.8459 9.40357 28.6004 9.25447 28.4009 9.06938C28.2398 8.91771 28.1657 8.74547 28.1657 8.52439C28.1657 8.23391 28.2833 8.01539 28.5365 7.83287C28.8228 7.62979 29.2627 7.52439 29.8406 7.52439C30.4236 7.52439 30.8864 7.66064 31.2137 7.92799C31.5308 8.18763 31.7021 8.52954 31.7379 8.97427L31.766 9.31874H35.0135L34.9956 8.92542C34.9317 7.61179 34.4305 6.55524 33.5048 5.7866C32.5945 5.03081 31.3927 4.65034 29.9301 4.65034C28.9584 4.65034 28.0813 4.81744 27.327 5.14649C26.5547 5.48325 25.9513 5.95369 25.5294 6.54495C25.1023 7.1465 24.8875 7.82002 24.8875 8.54496C24.8875 9.42928 25.1305 10.1619 25.6061 10.7172C26.0612 11.2468 26.6084 11.6478 27.2324 11.9049C27.8154 12.1465 28.5799 12.3959 29.4979 12.6504C30.4082 12.9074 31.0782 13.1439 31.4899 13.3547C31.7993 13.5116 31.9348 13.7223 31.9348 14.0385C31.9348 14.3419 31.7993 14.5784 31.5103 14.7841C31.1881 15.0103 30.7074 15.126 30.0835 15.126C29.4877 15.126 29.0095 14.982 28.626 14.6838C28.2603 14.401 28.066 14.0643 28.0327 13.6529L28.0046 13.311H24.6753L24.6906 13.7018C24.7239 14.5116 24.9847 15.2571 25.468 15.9126C25.9436 16.5604 26.5982 17.0771 27.4088 17.4473C28.2117 17.8149 29.1271 18 30.1295 18C31.1165 18 31.9936 17.8329 32.7351 17.5039C33.492 17.1671 34.0878 16.6915 34.5072 16.0925C34.9317 15.4859 35.149 14.7866 35.149 14.0103C35.1337 13.1414 34.8882 12.4267 34.4177 11.8869C33.9728 11.3753 33.4332 10.9794 32.8195 10.7146Z" fill="white" />
            <path d="M46.4178 5.29308C45.6405 4.86634 44.7455 4.6504 43.761 4.6504C42.9377 4.6504 42.1654 4.80207 41.4674 5.10027C41.0633 5.27508 40.6951 5.49359 40.3678 5.75323V0.663239H37.1101V17.7995H40.3678V10.6041C40.3678 9.617 40.6108 8.85864 41.0915 8.34964C41.5722 7.84065 42.2166 7.59128 43.0579 7.59128C43.8966 7.59128 44.5358 7.83807 45.0114 8.34707C45.4845 8.85607 45.7249 9.61443 45.7249 10.6041V17.7995H48.9595V10.2288C48.9595 9.0643 48.7345 8.05144 48.287 7.21596C47.837 6.37277 47.208 5.72752 46.4178 5.29308Z" fill="white" />
            <path d="M53.0583 0C52.5034 0 52.0278 0.1928 51.6493 0.575835C51.2709 0.958869 51.0766 1.43445 51.0766 1.99229C51.0766 2.55014 51.2683 3.02829 51.6493 3.40875C52.0303 3.78922 52.5034 3.98201 53.0583 3.98201C53.5978 3.98201 54.0658 3.78921 54.4442 3.40618C54.8226 3.02572 55.017 2.54756 55.017 1.98972C55.017 1.43188 54.8252 0.953733 54.4442 0.573269C54.0658 0.192805 53.5978 0 53.0583 0Z" fill="white" />
            <path d="M54.6641 4.84828H51.4064V17.7995H54.6641V4.84828Z" fill="white" />
            <path d="M66.0583 5.44983C65.1097 4.91769 64.0204 4.65034 62.816 4.65034C61.5681 4.65034 60.443 4.92798 59.4714 5.47297C58.4946 6.0231 57.7274 6.81487 57.1879 7.82773C56.6535 8.8303 56.385 10.0025 56.385 11.3136C56.385 12.6272 56.6637 13.802 57.2135 14.8046C57.7658 15.8149 58.5406 16.6092 59.5148 17.1645C60.484 17.7172 61.5963 18 62.816 18C64.3144 18 65.5929 17.6144 66.6183 16.8535C67.6386 16.0925 68.3546 15.1028 68.7432 13.9126L68.9043 13.4216H65.4472L65.3449 13.6298C64.8514 14.6349 64.0229 15.126 62.816 15.126C61.9645 15.126 61.269 14.8689 60.6885 14.3367C60.2001 13.892 59.9035 13.3342 59.7808 12.6427H68.9504L69.0015 12.3265C69.0629 11.9383 69.0936 11.5013 69.0936 11.0283C69.0936 9.78918 68.8251 8.67349 68.2983 7.71205C67.7639 6.74547 67.0096 5.98454 66.0583 5.44983ZM60.7294 8.26218C61.2792 7.7686 61.9261 7.52696 62.706 7.52696C63.5754 7.52696 64.2812 7.77117 64.8616 8.2776C65.3398 8.69148 65.6134 9.21077 65.6978 9.85602H59.8217C59.97 9.19535 60.2692 8.67349 60.7294 8.26218Z" fill="white" />
            <path d="M74.0694 0.663239H70.8117V17.7995H74.0694V0.663239Z" fill="white" />
            <path d="M85.7219 0.66325V6.01288C85.3434 5.69668 84.9036 5.4242 84.4075 5.20055C83.5918 4.83294 82.7505 4.64784 81.9093 4.64784C80.7739 4.64784 79.7281 4.93062 78.7999 5.48589C77.8717 6.04116 77.1301 6.83294 76.5932 7.83294C76.0587 8.83037 75.7902 9.98462 75.7902 11.2648C75.7902 12.545 76.0613 13.7096 76.5932 14.7276C77.1276 15.7507 77.8717 16.5579 78.7973 17.1312C79.7255 17.7044 80.7663 17.9949 81.8888 17.9949C82.8861 17.9949 83.7836 17.7867 84.5609 17.3754C84.9982 17.144 85.3869 16.8741 85.7219 16.5682V17.7944H89V0.658112H85.7219V0.66325ZM85.7219 11.3137C85.7219 12.0875 85.5633 12.7661 85.2513 13.3368C84.9419 13.9024 84.5328 14.3342 84.0367 14.6222C83.0548 15.1954 81.8351 15.2134 80.8097 14.6119C80.306 14.3163 79.8943 13.8767 79.5824 13.306C79.2704 12.7301 79.1119 12.0463 79.1119 11.27C79.1119 10.4988 79.2704 9.82524 79.5798 9.27254C79.8892 8.72241 80.2983 8.30081 80.7944 8.01803C81.293 7.73526 81.8377 7.5913 82.4181 7.5913C82.996 7.5913 83.5407 7.73783 84.0367 8.02832C84.5328 8.31881 84.9419 8.74811 85.2539 9.30338C85.5633 9.86637 85.7219 10.5425 85.7219 11.3137Z" fill="white" />
          </svg>

        </div>
      </div>
      <span className={`${isLarge ? 'text-[10px]' : 'text-[8px]'} text-[#ccc] font-medium capitalize mt-1`}>Your Food Intelligence</span>
    </div>
  );
}

function VegIcon({ isVeg, food_category, size = 'sm' }: { isVeg: boolean; food_category?: string; size?: 'sm' | 'md' }) {
  const dimensions = size === 'sm' ? 'w-[20px] h-[12px]' : 'w-[26px] h-[16px]';
  const circleDimensions = size === 'sm' ? 'w-[10px] h-[10px]' : 'w-[14px] h-[14px]';
  // Check food_category first, then fallback to isVeg
  const isNonVeg = food_category === 'Non-Vegetarian';
  const isVegItem = food_category === 'Vegetarian' || (isVeg && !isNonVeg);
  const bgColor = isVegItem ? '#22c55e' : '#ef4444';

  // For non-veg, show the new image instead of the colored circle
  if (isNonVeg) {
    return (
      <img
        src="/assets/non_veg_indicator_fs2025.png"
        className={size === 'sm' ? 'w-[20px] h-[12px] object-contain' : 'w-[26px] h-[16px] object-contain'}
        alt="Non-Veg"
      />
    );
  }

  return (
    <div
      className={`${dimensions} rounded-full relative flex items-center border-2`}
      style={{ backgroundColor: bgColor, borderColor: bgColor }}
    >
      <div
        className={`${circleDimensions} rounded-full absolute right-[1px] border-2`}
        style={{ backgroundColor: 'white', borderColor: bgColor }}
      />
    </div>
  );
}

function WheelPicker({ options, value, onChange, className = "", infinite = false, suffix = "" }: { options: (string | number)[]; value: string | number; onChange: (val: string | number) => void; className?: string; infinite?: boolean; suffix?: string;[key: string]: any }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const itemHeight = 44;

  const displayOptions = useMemo(() => {
    if (!infinite) return options;
    // Repeat options enough to simulate infinity (5x)
    return [...options, ...options, ...options, ...options, ...options];
  }, [options, infinite]);

  const midOffset = infinite ? options.length * 2 : 0;

  useEffect(() => {
    const originalIndex = options.indexOf(value);
    if (originalIndex !== -1 && scrollRef.current) {
      const targetIndex = infinite ? midOffset + originalIndex : originalIndex;

      // Use a small timeout to ensure DOM is ready and handle browser snapping
      const timer = setTimeout(() => {
        if (scrollRef.current) {
          scrollRef.current.style.scrollBehavior = 'auto';
          scrollRef.current.scrollTop = targetIndex * itemHeight;

          // Re-enable smooth scroll after a short delay
          setTimeout(() => {
            if (scrollRef.current) scrollRef.current.style.scrollBehavior = 'smooth';
          }, 50);
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [value, options, infinite]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const scrollTop = scrollRef.current.scrollTop;
    const index = Math.round(scrollTop / itemHeight);

    if (infinite) {
      // Logic for infinite loop: if too low or too high, jump to middle set
      if (index < options.length) {
        scrollRef.current.style.scrollBehavior = 'auto';
        scrollRef.current.scrollTop = (index + options.length * 2) * itemHeight;
        scrollRef.current.style.scrollBehavior = 'smooth';
        return;
      } else if (index >= options.length * 4) {
        scrollRef.current.style.scrollBehavior = 'auto';
        scrollRef.current.scrollTop = (index - options.length * 2) * itemHeight;
        scrollRef.current.style.scrollBehavior = 'smooth';
        return;
      }
    }

    const actualIndex = infinite ? index % options.length : index;
    if (actualIndex >= 0 && actualIndex < options.length) {
      const newVal = options[actualIndex];
      if (newVal !== value) {
        onChange(newVal);
      }
    }
  };

  return (
    <div className={`relative h-[220px] overflow-hidden ${className}`}>
      {/* Selection highlight bar */}
      <div className="absolute top-[88px] left-0 right-0 h-[44px] border-y border-white/10 pointer-events-none z-10" />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto no-scrollbar snap-y snap-mandatory py-[88px]"
        style={{ scrollBehavior: 'smooth' }}
      >
        {displayOptions.map((opt, i) => (
          <div
            key={i}
            className={`h-[44px] flex items-center justify-center snap-center transition-all duration-200 ${(infinite ? (i % options.length === options.indexOf(value)) : opt === value)
              ? 'text-white text-xl font-bold'
              : 'text-zinc-500 text-base font-medium opacity-30'
              }`}
          >
            <div className="relative">
              <span>{opt}</span>
              {suffix && <span className="absolute -top-1.5 -right-2.5 text-[14px] opacity-70 font-normal">{suffix}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * --- NAVIGATION VIEWS ---
 */

function ViewHunger({ onSelect }: { onSelect: (level: HungerLevel) => void }) {
  return (
    <div className="min-h-screen bg-black px-4 flex flex-col justify-start pt-20 animate-fade-in relative overflow-hidden">
      <h1 className="text-[24px] font-bold mb-10 text-white tracking-tight leading-tight relative z-10">Hunger level</h1>
      <div className="space-y-4 relative z-10">
        {[
          { level: 'High', label: 'High' },
          { level: 'Moderate', label: 'Medium' },
          { level: 'Low', label: 'Low' }
        ].map((item) => (
          <button
            key={item.level}
            onClick={() => onSelect(item.level as any)}
            className="w-full h-[46px] flex items-center px-[12px] space-x-3 transition-all duration-300 bg-[#222328] hover:bg-[#0C180C] border border-transparent hover:border-[#8FFC86]/60 active:scale-[0.98]"
            style={{ borderRadius: '12px' }}
          >
            <div className="w-8 flex justify-center">
              <BatteryIcon level={item.label} />
            </div>
            <span className="text-[17px] font-medium text-white/90">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ViewSmartReady({ onComplete, isLoaded }: { onComplete: () => void; isLoaded: boolean }) {
  useEffect(() => {
    if (isLoaded) {
      const t = setTimeout(onComplete, 1000);
      return () => clearTimeout(t);
    }
  }, [onComplete, isLoaded]);

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center animate-fade-in relative">
      <h2 className="text-[28px] font-semibold text-white tracking-normal leading-none whitespace-nowrap relative z-10">
        “Smart Menu Ready<span className="loading-dot">.</span><span className="loading-dot">.</span><span className="loading-dot">.</span>”
      </h2>
    </div>
  );
}

function ViewUnderstandingNeeds({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 1000);
    return () => clearTimeout(t);
  }, [onComplete]);

  return (
    <div className="min-h-screen bg-black flex flex-col flex-wrap items-center justify-center p-8 text-center animate-fade-in relative">
      <h2 className="text-[22px] text-center mx-auto font-black text-white tracking-tight leading-tight relative z-10">
        "Understanding <br /> your needs<span className="loading-dot">.</span><span className="loading-dot">.</span><span className="loading-dot">.</span>"
      </h2>
    </div>
  );
}

function ViewPersonalizedSuccess({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 2000);
    return () => clearTimeout(t);
  }, [onComplete]);

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center animate-fade-in relative">
      <h2 className="text-[22px] font-black text-center text-white tracking-tight leading-tight whitespace-nowrap relative z-10">
        "Your menu is <br />now personalized<span className="loading-dot">.</span><span className="loading-dot">.</span><span className="loading-dot">.</span>"
      </h2>
    </div>
  );
}

function ViewMatchingMenu({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 1000);
    return () => clearTimeout(t);
  }, [onComplete]);

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center animate-fade-in relative">
      <h2 className="text-[22px] text-center mx-auto font-black text-white tracking-tight leading-tight relative z-10">
        "Matching with <br /> Menu<span className="loading-dot">.</span><span className="loading-dot">.</span><span className="loading-dot">.</span>"
      </h2>
    </div>
  );
}

function ViewWelcomeBack({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 1500);
    return () => clearTimeout(t);
  }, [onComplete]);

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center animate-fade-in relative">
      <h2 className="text-[28px] font-semibold text-white tracking-normal leading-none whitespace-nowrap relative z-10">
        “Welcome back<span className="loading-dot">.</span><span className="loading-dot">.</span><span className="loading-dot">.</span>”
      </h2>
    </div>
  );
}

function ViewLogin({ onNext, onBack, onPhoneChange, phoneValue, onSkip }: { onNext: () => void; onBack: () => void; onPhoneChange: (val: string) => void; phoneValue: string; onSkip?: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const handleResize = () => {
      if (inputRef.current) {
        const viewportHeight = window.visualViewport?.height || window.innerHeight;
        const keyboardH = window.innerHeight - viewportHeight;
        setKeyboardHeight(Math.max(0, keyboardH));

        setTimeout(() => {
          if (contentRef.current) {
            contentRef.current.scrollTop = contentRef.current.scrollHeight;
          }
        }, 100);
      }
    };

    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleSendOTP = async () => {
    setLoading(true);
    setError(false);
    try {
      const result = await apiService.sendOTP({ country_code: '+91', phone_number: phoneValue });
      if (result.success) onNext();
      else setError(true);
    } catch (err) { setError(true); }
    finally { setLoading(false); }
  };

  const isValid = phoneValue.length >= 10 || phoneValue.includes('@');

  return (
    <div className="fixed inset-0 bg-[#000000B2] z-[5000] flex flex-col justify-end" onClick={onBack}>
      <div ref={contentRef} className="bg-[#232429] w-full max-h-[90vh] px-4 pt-4 animate-slide-up border-t border-zinc-800 relative overflow-y-auto" onClick={e => e.stopPropagation()} style={{ borderTopLeftRadius: '24px', borderTopRightRadius: '24px', Height: `calc(100vh - ${keyboardHeight}px)`, paddingBottom: `${Math.max(48, keyboardHeight + 20)}px` }}>
        <div className="w-12 h-1 bg-zinc-700/50 rounded-full mx-auto mb-6" />

        <button onClick={onSkip || onBack} className="absolute top-8 right-6 text-[#8FFC86] text-[13px] font-bold underline underline-offset-4">Skip</button>

        <div className="mb-3">
          <BrandLogo size="large" />
        </div>

        <div className="text-center space-y-1 mb-[20px]">
          <h2 className="text-[20px] font-bold text-white leading-tight">Phone number or Email</h2>
          <p className="text-zinc-500 text-[12px] font-medium leading-relaxed mt-3">Next Time We'll Make Your Recommendation Ready</p>
        </div>

        <div className={`bg-[#2a2a2d] h-[48px] flex items-center px-4 transition-all mb-4 ${error ? 'border border-red-500 bg-red-500/5' : ''}`} style={{ borderRadius: '12px' }}>
          <input
            ref={inputRef}
            autoFocus
            type="tel"
            placeholder="Mobile number or Mail id"
            className="bg-transparent text-[15px] font-medium w-full outline-none text-white placeholder-zinc-600"
            value={phoneValue}
            onChange={e => { onPhoneChange(e.target.value); setError(false); }}
            onFocus={() => {
              setTimeout(() => {
                if (contentRef.current) {
                  contentRef.current.scrollTop = contentRef.current.scrollHeight;
                }
              }, 300);
            }}
          />
        </div>

        {error && <p className="text-red-500 text-[12px] font-bold text-center mb-6">Something went wrong. Please try again.</p>}

        <button
          onClick={handleSendOTP}
          disabled={phoneValue.length === 0 || loading}
          className={`w-full h-[50px] font-black text-[14px] rounded-xl transition-all active:scale-95 tracking-widest ${isValid && !loading
            ? 'bg-[#8FFC86] text-[#242424]'
            : 'bg-[#8FFC86] text-[#242424]'
            }`}
        >
          {loading ? 'Processing...' : (isValid ? 'Continue' : 'Submit')}
        </button>
      </div>
    </div>
  );
}

function ViewOTP({ phoneNumber, onVerified, onVerify, onBack }: { phoneNumber: string; onVerified: (uid: string, isExisting: boolean, phone: string) => Promise<boolean>; onVerify: (isPersonalized: boolean) => void; onBack: () => void }) {
  const [otp, setOtp] = useState('');
  const [error, setError] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(59);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [timeLeft]);

  useEffect(() => {
    const handleResize = () => {
      if (inputRef.current) {
        const viewportHeight = window.visualViewport?.height || window.innerHeight;
        const keyboardH = window.innerHeight - viewportHeight;
        setKeyboardHeight(Math.max(0, keyboardH));

        setTimeout(() => {
          if (contentRef.current) {
            contentRef.current.scrollTop = contentRef.current.scrollHeight;
          }
        }, 100);
      }
    };

    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newOtp = e.target.value.replace(/\D/g, '').slice(0, 4);
    setOtp(newOtp);
    setError(false);
  };

  const [errorMessage, setErrorMessage] = useState('');

  const handleVerify = async () => {
    const userId = getUserId();
    if (!userId) return;

    setError(false);
    setErrorMessage('');
    setVerifying(true);
    try {
      const result = await apiService.verifyUserIdentity({
        user_id: userId,
        otp: otp,
        phone_number: phoneNumber,
        country_code: '+91',
        is_register: true
      });

      if (result.success) {
        let personalized = false;
        const finalUserId = result.user_id || userId;
        if (finalUserId) {
          setUserId(finalUserId);
          personalized = await onVerified(finalUserId, result.existing === true, phoneNumber);
        }
        await onVerify(personalized);
      } else {
        setError(true);
        setErrorMessage(result.message || 'Invalid code, please try again');
      }
    } catch (err: any) {
      setError(true);
      setErrorMessage(err.message || 'Something went wrong, please try again');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#000000B2] z-[5000] flex flex-col justify-end" onClick={onBack}>
      <div ref={contentRef} className="bg-[#232429] w-full max-h-[90vh] px-4 pt-4 animate-slide-up border-t border-zinc-800 relative overflow-y-auto" onClick={e => e.stopPropagation()} style={{ borderTopLeftRadius: '24px', borderTopRightRadius: '24px', Height: `calc(100vh - ${keyboardHeight}px)`, paddingBottom: `${Math.max(48, keyboardHeight + 20)}px` }}>
        <div className="w-12 h-1 bg-zinc-700/50 rounded-full mx-auto mb-4" />

        <div className="text-center space-y-2 mb-3">
          <h2 className="text-[20px] font-black text-white tracking-tight">OTP</h2>
          <p className="text-zinc-500 text-[13px] font-medium leading-relaxed px-4">
            Enter the verification code we just sent to <span className="text-white">{phoneNumber}</span> number. <button onClick={onBack} className="text-[#8FFC86] underline underline-offset-2">edit</button>
          </p>
        </div>

        <div className="flex justify-center space-x-3 mb-4 relative" onClick={() => inputRef.current?.focus()}>
          {[0, 1, 2, 3].map(i => (
            <div key={i} className={`w-[54px] h-[54px] border-2 flex items-center justify-center transition-all ${error ? 'border-red-500 bg-red-500/5' : otp.length > i ? 'border-[#8FFC86] bg-[#8FFC86]/5' : 'border-zinc-800 bg-[#2a2a2d]'}`} style={{ borderRadius: '12px' }}>
              <span className={`text-[20px] font-bold ${error ? 'text-red-500' : 'text-white'}`}>{otp[i] || ''}</span>
            </div>
          ))}
          <input
            ref={inputRef}
            type="tel"
            className="absolute inset-0 opacity-0 cursor-default"
            value={otp}
            onChange={handleOtpChange}
            onKeyDown={e => e.key === 'Enter' && otp.length === 4 && handleVerify()}
            autoFocus
          />
        </div>

        {error && <p className="text-red-500 text-[14px] font-medium text-center mb-6">{errorMessage}</p>}

        <p className="text-zinc-500 text-[13px] font-bold text-center mb-3">
          Didn't receive a code? <button onClick={async () => {
            setTimeLeft(59);
            try { await apiService.sendOTP({ country_code: '+91', phone_number: phoneNumber }); } catch (e) { }
          }} disabled={timeLeft > 0} className="text-[#8FFC86] hover:brightness-110">{timeLeft > 0 ? `Resend in 00:${timeLeft.toString().padStart(2, '0')} Sec` : 'Resend now'}</button>
        </p>

        <button
          onClick={handleVerify}
          disabled={otp.length < 4 || verifying}
          className={`w-full h-[46px] font-black rounded-xl text-[18px] transition-all active:scale-95 tracking-widest ${otp.length === 4 && !verifying
            ? 'bg-[#8FFC86] text-[#242424] shadow-lg shadow-[#8FFC86]/20'
            : 'bg-[#8FFC86] text-[#242424] border border-zinc-800'
            }`}
        >
          {verifying ? 'Verifying...' : 'Verify'}
        </button>
      </div>
    </div>
  );
}

function SkipConfirmModal({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xl z-[6000] flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-[#1c1c1e] w-full max-w-[320px] p-8 flex flex-col items-center text-center space-y-6 shadow-2xl border border-zinc-800" style={{ borderRadius: '24px' }}>
        <h2 className="text-2xl font-bold text-white">Are You Sure?</h2>
        <p className="text-zinc-400 text-sm font-medium leading-relaxed">Smart defaults applied.<br />Edit anytime from your profile.</p>
        <button
          onClick={onConfirm}
          className="w-full h-[46px] bg-[#8FFC86] text-black font-black text-[15px] uppercase tracking-wider active:scale-95 transition-all shadow-lg"
          style={{ borderRadius: '12px' }}
        >
          Okay
        </button>
        <button
          onClick={onCancel}
          className="text-zinc-600 font-bold text-sm uppercase tracking-widest mt-2"
        >
          Wait, I'll finish
        </button>
      </div>
    </div>
  );
}

// Helper to normalize height - convert number or plain number string to feet format
const normalizeHeight = (h: string | number | undefined): string => {
  if (!h) return "";

  const hStr = String(h).trim();

  // If empty or just whitespace, return empty string
  if (!hStr || hStr === '' || hStr === '0' || hStr === '0.0' || hStr === '0 cm' || hStr === '0 feet') {
    return "";
  }

  // Just return the height as-is, no conversions
  // If it has a single quote, it's in feet/inches format - keep it
  if (hStr.includes("'")) {
    const [f, i] = hStr.split("'");
    const inches = i ? i.replace(/\D/g, '') : "0";
    return `${f.trim()}' ${inches}"`;
  }

  // If it has "cm", keep it as cm
  if (hStr.toLowerCase().includes('cm')) {
    return hStr;
  }

  // If it has "feet" or "ft" unit, convert to feet/inches format for display
  const feetMatch = hStr.match(/(\d+\.?\d*)\s*(feet|ft)/i);
  if (feetMatch) {
    const decimalFeet = parseFloat(feetMatch[1]);
    const feet = Math.floor(decimalFeet);
    const inches = Math.round((decimalFeet - feet) * 12);
    return `${feet}' ${inches}"`;
  }

  // Return as-is for any other format
  return hStr;
};

function ViewPersonalisation({ user, onUpdate, onBack, showSkip, restaurantInfo }: { user: UserProfile; onUpdate: (u: UserProfile) => void; onBack: () => void; showSkip?: boolean; restaurantInfo?: any }) {

  // Initialize with raw values
  const [profile, setProfile] = useState(() => {
    // Normalize height for storage format if it exists
    const validHeight = user.height ? normalizeHeight(user.height) : "";

    return {
      ...user,
      dob: user.dob || '',
      height: validHeight,
      weight: user.weight || ""
    };
  });
  const [activePicker, setActivePicker] = useState<'dob' | 'height' | 'weight' | null>(null);
  const [showSkipModal, setShowSkipModal] = useState(false);
  const [isManualHeight, setIsManualHeight] = useState(!!user.height);
  const [isManualWeight, setIsManualWeight] = useState(!!user.weight);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const validHeight = user.height ? normalizeHeight(user.height) : "";

    const initializedProfile = {
      ...user,
      dob: user.dob || '',
      height: validHeight,
      weight: user.weight || ""
    };
    setProfile(initializedProfile);
  }, [user]);

  // Use sensible defaults ONLY when picker opens for empty fields
  useEffect(() => {
    if (activePicker === 'dob' && !profile.dob) {
      setProfile(prev => ({ ...prev, dob: '01/01/2008' }));
    }
    if (activePicker === 'height' && !profile.height) {
      setProfile(prev => ({ ...prev, height: "170 cm" }));
    }
    if (activePicker === 'weight' && !profile.weight) {
      setProfile(prev => ({ ...prev, weight: "64 Kg" }));
    }
  }, [activePicker]);

  const dobParts = (profile.dob || 'DD/MM/YYYY').split('/');
  const dobDay = dobParts[0] !== 'DD' && dobParts[0] ? dobParts[0] : '01';
  let dobMonth = dobParts[1] !== 'MM' && dobParts[1] ? dobParts[1] : 'January';

  // If dobMonth is numeric string like "01", convert it to name
  if (/^\d+$/.test(dobMonth)) {
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    dobMonth = monthNames[parseInt(dobMonth) - 1] || "January";
  }

  const dobYear = (dobParts[2] && !isNaN(parseInt(dobParts[2]))) ? parseInt(dobParts[2]) : 2008;

  // Default height handling
  const defaultHeight = profile.height || "170 cm";
  const heightMatch = defaultHeight.match(/(\d+)'\s*(\d+)"/);
  let hFeet = heightMatch ? parseInt(heightMatch[1]) : 5;
  let hInches = heightMatch ? parseInt(heightMatch[2]) : 7;

  // If height is in cm format or numeric (assumed cm), convert to feet/inches for the variables
  const isCm = profile.height && !profile.height.includes("'");
  if (isCm) {
    const cmVal = parseFloat(profile.height) || 180;
    const totalInches = Math.round(cmVal / 2.54);
    hFeet = Math.floor(totalInches / 12);
    hInches = totalInches % 12;
  }

  // Validate: if invalid, use default
  if (hFeet === 0 && hInches === 0) {
    hFeet = 5;
    hInches = 11;
  }

  // Default weight to 75 Kg if not set
  const defaultWeight = profile.weight || "64 Kg";
  // More robust parsing for weight value and unit
  const wValRaw = parseFloat(defaultWeight.replace(/[^\d.]/g, '')) || 64;
  const wVal = Math.round(wValRaw);
  const wUnitMatch = defaultWeight.match(/[a-zA-Z]+/);
  const wUnit = wUnitMatch ? (wUnitMatch[0].toLowerCase() === 'lbs' ? 'Lbs' : 'Kg') : 'Kg';

  const days = useMemo(() => Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')), []);
  const monthNames = useMemo(() => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], []);
  const months = monthNames;
  const years = useMemo(() => Array.from({ length: 100 }, (_, i) => 1925 + i), []);
  const feetArr = useMemo(() => Array.from({ length: 10 }, (_, i) => i + 1), []);
  const inchesArr = useMemo(() => Array.from({ length: 12 }, (_, i) => i), []);
  const weightRange = useMemo(() => Array.from({ length: 360 }, (_, i) => i + 40), []);

  const activities = useMemo(() => ['Sedentary', 'Light', 'Moderate', 'Active', 'Very active', 'Super active'], []);
  const activityDescs = useMemo(() => ({
    'Sedentary': '*Little or no exercise.',
    'Light': '*1-3 days/week.',
    'Moderate': '*3-5 days/week.',
    'Active': '*6-7 days/week.',
    'Very active': '*Hard exercise daily.',
    'Super active': '*Intense training.'
  }), []);
  const goals = useMemo(() => ['Fat loss', 'Muscle gain', 'Healthy eating', 'Strength'], []);

  const handleNext = () => {
    setLoading(true);
    onUpdate(profile);
  };

  return (
    <div className="min-h-screen bg-black flex flex-col animate-fade-in">
      <header className="relative flex items-center justify-between px-4 py-4 sticky top-0 bg-black z-40 h-[56px]">
        <button onClick={onBack} className="text-2xl font-bold text-white relative z-10">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 21L10 14L17 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex items-center space-x-1.5 overflow-hidden max-w-[200px]">
            <span className="text-lg font-bold text-white truncate">{restaurantInfo?.name || 'Fitshield'}</span>
            {restaurantInfo?.verified && (
              <img
                src="/assets/verified_badge.png"
                className="w-3.5 h-3.5 object-contain flex-shrink-0"
                alt="Verified"
              />
            )}
          </div>
        </div>
        <div className="flex items-center relative z-10">
          {showSkip && <button onClick={() => setShowSkipModal(true)} className="text-[#8FFC86] font-bold text-sm underline underline-offset-4">Skip</button>}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-40 space-y-6 no-scrollbar">
        <div className="space-y-2 mt-2">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Date of birth</h2>
          <div
            onClick={() => {
              // Open picker
              requestAnimationFrame(() => {
                setActivePicker('dob');
              });
            }}
            className={`w-full bg-[#1c1c1e] py-[12px] px-[12px] h-[46px] font-normal text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] ${!profile.dob ? 'text-[#7C7C7C]' : 'text-white'}`}
          >
            {profile.dob || "DD/MM/YYYY"}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Gender</h2>
          <div className="flex space-x-3">
            {['Male', 'Female'].map(g => (
              <button
                key={g}
                onClick={() => {
                  const newProfile = { ...profile, gender: g as any };
                  const birthYearStr = profile.dob?.split('/')[2];
                  const age = birthYearStr ? 2026 - parseInt(birthYearStr) : 18;

                  // Case 4 & 2: Apply default height/weight based on gender + age if not manual
                  if (!isManualHeight) {
                    if (age >= 18) {
                      newProfile.height = g === 'Female' ? "158 cm" : "170 cm";
                    } else {
                      newProfile.height = g === 'Female' ? `${Math.round(74 + 5.0 * age)} cm` : `${Math.round(75 + 5.7 * age)} cm`;
                    }
                  }
                  if (!isManualWeight) {
                    if (age >= 18) {
                      newProfile.weight = g === 'Female' ? "55 Kg" : "64 Kg";
                    } else {
                      newProfile.weight = g === 'Female' ? `${Math.round(3.0 * age + 6)} Kg` : `${Math.round(3.3 * age + 7)} Kg`;
                    }
                  }
                  setProfile(newProfile);
                }}
                className={`flex-1 py-[12px] px-[12px] h-[46px] font-normal text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] flex items-center justify-center space-x-2 border transition-all ${profile.gender === g ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent'}`}
              >
                {/* {g === 'Female' ? '👧' : '👧'} */}
                <span>{g}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Height</h2>
          <div
            onClick={() => {
              requestAnimationFrame(() => {
                setActivePicker('height');
              });
            }}
            className={`w-full bg-[#1c1c1e] py-[12px] px-[12px] h-[46px] font-normal text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] ${!profile.height ? 'text-[#7C7C7C]' : 'text-white'}`}
          >
            {profile.height ? profile.height : "Set your height..."}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Weight</h2>
          <div
            onClick={() => {
              // Use requestAnimationFrame for smoother transition
              requestAnimationFrame(() => {
                setActivePicker('weight');
              });
            }}
            className={`w-full bg-[#1c1c1e] py-[12px] px-[12px] h-[46px] font-normal text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] ${!profile.weight ? 'text-[#7C7C7C]' : 'text-white'}`}
          >
            {profile.weight ? profile.weight : "Set your weight..."}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Activity</h2>
          <div className="grid grid-cols-3 gap-2">
            {activities.map(act => (
              <button
                key={act}
                onClick={() => setProfile({ ...profile, activity: act })}
                className={`py-[12px] px-[7px] min-w-[108px] h-[46px] text-start whitespace-nowrap font-normal text-[18px] leading-[100%] tracking-tighter cursor-pointer rounded-[12px] border transition-all ${profile.activity === act ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent '}`}
              >
                {act}
              </button>
            ))}
          </div>
          <p className="font-medium text-[12px] leading-[100%] tracking-[0px] text-[#CDFFC9]">{activityDescs[profile.activity as keyof typeof activityDescs]}</p>
        </div>

        <div className="space-y-3">
          <h2 className="font-bold text-[18px] leading-[100%] tracking-[0px] text-[#EFEFEF]">Goal</h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setProfile({ ...profile, goal: 'Weight Loss' })}
              className={`py-[12px] px-[12px] whitespace-nowrap text-start font-normal text-[18px] leading-[100%] tracking-tighter cursor-pointer rounded-[12px] border transition-all ${profile.goal === 'Weight Loss' ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent'}`}
            >
              Fat loss
            </button>
            <button onClick={() => setProfile({ ...profile, goal: 'Muscle gain' })} className={`py-[12px] px-[12px] whitespace-nowrap text-start font-normal text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] border transition-all ${profile.goal === 'Muscle gain' ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent'}`} >Muscle gain</button>
            <button
              onClick={() => setProfile({ ...profile, goal: 'Healthy Eating' })}
              className={`py-[12px] px-[12px] whitespace-nowrap font-normal text-start text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] border transition-all ${profile.goal === 'Healthy Eating' ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent'}`}
            >
              Healthy Eating
            </button>
            <button
              onClick={() => setProfile({ ...profile, goal: 'Strength' })}
              className={`py-[12px] px-[12px] whitespace-nowrap font-normal text-start text-[18px] leading-[100%] tracking-[0px] cursor-pointer rounded-[12px] border transition-all ${profile.goal === 'Strength' ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'bg-[#1c1c1e] border-transparent'}`}
            >
              Strength
            </button>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black via-black to-transparent z-40">
        <button
          onClick={handleNext}
          disabled={loading}
          className={`w-full h-[46px] text-[#242424] bg-[#8FFC86] rounded-[12px] font-bold text-[18px] leading-[22px] tracking-[0px] shadow-xl active:scale-95 transition-all ${loading ? 'opacity-70' : ''}`}
        >
          {loading ? 'Next ...' : 'Next'}
        </button>
      </div>

      {/* Pickers */}
      {activePicker === 'dob' && (
        <div className="fixed inset-0 bg-[#000000B2] z-[5000] flex flex-col justify-end" onClick={() => setActivePicker(null)}>
          <div className="bg-[#232429] animate-slide-up" onClick={e => e.stopPropagation()} style={{ borderTopLeftRadius: '24px', borderTopRightRadius: '24px' }}>
            <div className="flex justify-end p-6 pb-0"><button onClick={() => setActivePicker(null)} className="text-[#8FFC86] text-[#8FFC86] font-medium text-[14px] underline">Done</button></div>
            <div className="flex p-6">
              <WheelPicker
                className="flex-1"
                options={days}
                value={dobDay}
                infinite
                onChange={(v) => setProfile({ ...profile, dob: `${v}/${String(months.indexOf(dobMonth) + 1).padStart(2, '0')}/${dobYear}` })}
              />
              <WheelPicker
                className="flex-[2]"
                options={months}
                value={dobMonth}
                infinite
                onChange={(v) => {
                  const mIdx = months.indexOf(v as string) + 1;
                  const mStr = String(mIdx).padStart(2, '0');
                  setProfile({ ...profile, dob: `${dobDay}/${mStr}/${dobYear}` });
                }}
              />
              <WheelPicker
                key="dob-year-picker"
                className="flex-[1.5]"
                options={years}
                value={dobYear}
                infinite
                onChange={(v) => {
                  const newDob = `${dobDay}/${String(months.indexOf(dobMonth) + 1).padStart(2, '0')}/${v}`;
                  const age = 2026 - parseInt(v as string); // Simple age diff for suggestions
                  const newProfile = { ...profile, dob: newDob };

                  // Case 3: Apply defaults based on age if not manual
                  if (!isManualHeight) {
                    if (age >= 18) {
                      newProfile.height = profile.gender === 'Female' ? "158 cm" : "170 cm";
                    } else {
                      newProfile.height = profile.gender === 'Female' ? `${Math.round(74 + 5.0 * age)} cm` : `${Math.round(75 + 5.7 * age)} cm`;
                    }
                  }
                  if (!isManualWeight) {
                    if (age >= 18) {
                      newProfile.weight = profile.gender === 'Female' ? "55 Kg" : "64 Kg";
                    } else {
                      newProfile.weight = profile.gender === 'Female' ? `${Math.round(3.0 * age + 6)} Kg` : `${Math.round(3.3 * age + 7)} Kg`;
                    }
                  }
                  setProfile(newProfile);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {activePicker === 'height' && (
        <div className="fixed inset-0 bg-[#000000B2] z-[5000] flex flex-col justify-end" onClick={() => setActivePicker(null)}>
          <div className="bg-[#232429] animate-slide-up" onClick={e => e.stopPropagation()} style={{ borderTopLeftRadius: '24px', borderTopRightRadius: '24px' }}>
            <div className="flex justify-end p-6 pb-0"><button onClick={() => setActivePicker(null)} className="text-[#8FFC86] text-[#8FFC86] font-medium text-[14px] underline">Done</button></div>
            <div className="flex p-10 h-[300px] items-center">
              {(!profile.height || profile.height.includes("'")) ? (
                // Feet/Inches mode (default)
                <div className="flex-1 flex space-x-4">
                  <WheelPicker key="height-feet-picker" className="flex-1" options={feetArr} value={hFeet} infinite suffix="'" onChange={(v) => { setIsManualHeight(true); setProfile({ ...profile, height: `${v}' ${hInches}"` }); }} />
                  <WheelPicker key="height-inches-picker" className="flex-1" options={inchesArr} value={hInches} infinite suffix='"' onChange={(v) => { setIsManualHeight(true); setProfile({ ...profile, height: `${hFeet}' ${v}"` }); }} />
                </div>
              ) : (
                // Cm mode
                <div className="flex-1">
                  <WheelPicker
                    className="w-full"
                    options={Array.from({ length: 151 }, (_, i) => 100 + i)}
                    value={profile.height ? Math.round(parseFloat(profile.height)) || 180 : 180}
                    infinite
                    onChange={(v) => { setIsManualHeight(true); setProfile({ ...profile, height: `${v} cm` }); }}
                  />
                </div>
              )}
              <div className="flex flex-col justify-center text-zinc-500 font-black space-y-10 pl-8 text-right">
                <span
                  className={`text-xl transition-all cursor-pointer ${profile.height && !profile.height.includes("'") ? 'text-white' : 'opacity-30'}`}
                  onClick={() => {
                    setIsManualHeight(true);
                    // Convert feet to cm
                    if (!profile.height || profile.height.includes("'")) {
                      const totalInches = hFeet * 12 + hInches;
                      const cm = Math.round(totalInches * 2.54);
                      setProfile({ ...profile, height: `${cm} cm` });
                    } else {
                      const cmVal = Math.round(parseFloat(profile.height)) || 180;
                      setProfile({ ...profile, height: `${cmVal} cm` });
                    }
                  }}
                >Cm</span>
                <span
                  className={`text-xl transition-all cursor-pointer ${!profile.height || profile.height.includes("'") ? 'text-white' : 'opacity-30'}`}
                  onClick={() => {
                    setIsManualHeight(true);
                    // Convert cm to feet
                    if (profile.height && !profile.height.includes("'")) {
                      const cmVal = parseFloat(profile.height) || 180;
                      const totalInches = Math.round(cmVal / 2.54);
                      const feet = Math.floor(totalInches / 12);
                      const inches = totalInches % 12;
                      setProfile({ ...profile, height: `${feet}' ${inches}"` });
                    } else {
                      setProfile({ ...profile, height: `${hFeet}' ${hInches}"` });
                    }
                  }}
                >Feet</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activePicker === 'weight' && (
        <div className="fixed inset-0 bg-[#000000B2] z-[5000] flex flex-col justify-end" onClick={() => setActivePicker(null)}>
          <div className="bg-[#232429] animate-slide-up" onClick={e => e.stopPropagation()} style={{ borderTopLeftRadius: '24px', borderTopRightRadius: '24px' }}>
            <div className="flex justify-end p-6 pb-0"><button onClick={() => setActivePicker(null)} className="text-[#8FFC86] text-[#8FFC86] font-medium text-[14px] underline">Done</button></div>
            <div className="flex p-10 h-[300px] items-center">
              <WheelPicker key={`weight-picker-${wUnit}`} className="flex-1" options={weightRange} value={wVal} infinite onChange={(v) => { setIsManualWeight(true); setProfile({ ...profile, weight: `${v} ${wUnit}` }); }} />
              <div className="flex flex-col justify-center text-zinc-500 font-black space-y-10 pl-8 text-right">
                <span
                  className={`text-xl transition-all cursor-pointer ${wUnit.toLowerCase() === 'lbs' ? 'text-white' : 'opacity-30'}`}
                  onClick={() => {
                    setIsManualWeight(true);
                    if (wUnit.toLowerCase() === 'kg') {
                      // Convert Kg to Lbs: 1 kg = 2.20462 lbs
                      const lbsValue = Math.round(wVal * 2.20462);
                      setProfile({ ...profile, weight: `${lbsValue} Lbs` });
                    } else {
                      setProfile({ ...profile, weight: `${wVal} Lbs` });
                    }
                  }}
                >Lbs</span>
                <span
                  className={`text-xl transition-all cursor-pointer ${wUnit.toLowerCase() === 'kg' ? 'text-white' : 'opacity-30'}`}
                  onClick={() => {
                    setIsManualWeight(true);
                    if (wUnit.toLowerCase() === 'lbs') {
                      // Convert Lbs to Kg: 1 lb = 0.453592 kg
                      const kgValue = Math.round(wVal / 2.20462);
                      setProfile({ ...profile, weight: `${kgValue} Kg` });
                    } else {
                      setProfile({ ...profile, weight: `${wVal} Kg` });
                    }
                  }}
                >Kg</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSkipModal && (
        <SkipConfirmModal
          onConfirm={() => onUpdate(profile)}
          onCancel={() => setShowSkipModal(false)}
        />
      )}
    </div>
  );
}

function ViewAvoidIngredients({ initialAvoid, onComplete, onBack, showSkip, restaurantInfo }: { initialAvoid: string[]; onComplete: (avoid: string[]) => void; onBack: () => void; showSkip?: boolean; restaurantInfo?: any }) {
  const [avoid, setAvoid] = useState<string[]>(initialAvoid && initialAvoid.length > 0 ? initialAvoid : ['No Restrictions']);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setAvoid(initialAvoid && initialAvoid.length > 0 ? initialAvoid : ['No Restrictions']);
  }, [initialAvoid]);

  const options = [
    { name: 'Peanuts', icon: '🥜' },
    { name: 'Milk', icon: '🥛' },
    { name: 'Onion', icon: '🧅' },
    { name: 'Garlic', icon: '🧄' },
    { name: 'Refined flour', icon: '🥡' },
    { name: 'Potato', icon: '🥔' },
    { name: 'Soy', icon: '🫘' },
    { name: 'Mushroom', icon: '🍄' },
  ];

  const filtered = search ? options.filter(o => o.name.toLowerCase().includes(search.toLowerCase())) : options;

  const toggle = (name: string) => {
    if (name === 'No Restrictions') {
      setAvoid(['No Restrictions']);
      return;
    }
    const filtered = avoid.filter(a => a !== 'No Restrictions');
    if (filtered.includes(name)) setAvoid(filtered.filter(a => a !== name));
    else setAvoid([...filtered, name]);
  };

  return (
    <div className="min-h-screen bg-black flex flex-col animate-fade-in overflow-hidden">
      <header className="relative flex items-center justify-between px-4 py-4 sticky top-0 bg-black z-40 h-[56px]">
        <button onClick={onBack} className="text-2xl font-bold text-white relative z-10">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 21L10 14L17 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex items-center space-x-1.5 overflow-hidden max-w-[200px]">
            <span className="text-lg font-bold text-white truncate">{restaurantInfo?.name || 'Fitshield'}</span>
            {restaurantInfo?.verified && (
              <img
                src="/assets/verified_badge.png"
                className="w-3.5 h-3.5 object-contain flex-shrink-0"
                alt="Verified"
              />
            )}
          </div>
        </div>
        <div className="flex items-center relative z-10">
          {showSkip && <button onClick={() => onComplete(avoid)} className="text-[#8FFC86] font-bold text-sm underline underline-offset-4">Skip</button>}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-40 space-y-6 no-scrollbar">
        <div className="space-y-4">
          <h2 className="text-[20px] font-black text-white leading-tight mt-4">Any ingredients you want to avoid?</h2>

          <div className="flex flex-wrap gap-2 min-h-[40px]">
            {avoid.map(item => (
              <div key={item} className="bg-zinc-800/50 border border-zinc-700 px-4 py-1.5 flex items-center space-x-2" style={{ borderRadius: '12px' }}>
                <span className="text-sm font-bold text-white">{options.find(o => o.name === item)?.icon} {item}</span>
                <button onClick={() => toggle(item)} className="text-zinc-500 text-xs font-black ml-1">✕</button>
              </div>
            ))}
          </div>

          <div className="relative group">
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-[#222328] h-[46px] pl-12 text-[15px] font-medium outline-none text-white transition-all"
              style={{ borderRadius: '12px' }}
              placeholder="Search ..."
            />
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.5" y2="16.5" />
              </svg>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <button
              onClick={() => toggle('No Restrictions')}
              className={`w-full h-[46px] flex items-center px-4 space-x-3 transition-all ${avoid.includes('No Restrictions') ? 'bg-[#222328] border border-[#8FFC86]/60' : 'bg-[#222328] border border-transparent'}`}
              style={{ borderRadius: '12px' }}
            >
              <span className="text-md">🚫</span>
              <span className={`text-[14px] font-bold ${avoid.includes('No Restrictions') ? 'text-white' : 'text-zinc-500'}`}>No Restrictions</span>
            </button>
            {filtered.map(opt => (
              <button
                key={opt.name}
                onClick={() => toggle(opt.name)}
                className={`w-full h-[46px] flex items-center px-4 space-x-3 transition-all ${avoid.includes(opt.name) ? 'bg-[#222328] border border-[#8FFC86]/60' : 'bg-[#222328] border border-transparent'}`}
                style={{ borderRadius: '12px' }}
              >
                <span className="text-md">{opt.icon}</span>
                <span className={`text-[14px] font-bold ${avoid.includes(opt.name) ? 'text-white' : 'text-zinc-500'}`}>{opt.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black via-black to-transparent z-40">
        <button
          onClick={() => {
            setLoading(true);
            onComplete(avoid);
          }}
          disabled={loading}
          className={`w-full h-[46px] bg-[#8FFC86] text-black font-black text-[13px] shadow-xl active:scale-95 transition-all tracking-widest ${loading ? 'opacity-70' : ''}`}
          style={{ borderRadius: '12px' }}
        >
          {loading ? 'Continue...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}

const FoodItemCard = ({ title, price, kcal, macros, badge, tag, image, onAdd, onSelect, quantity = 0, onDecrease, onIncrease, isVeg, food_category, offer, verified, onCustomize, isCustomizable }: any) => (
  <div className="flex p-3 flex-col justify-center items-start gap-3 self-stretch border-b-[0.7px] border-dashed border-[#1B1B1B] relative cursor-pointer mb-2 last:mb-0 last:border-b-0" style={{ backgroundColor: 'rgba(24, 25, 27, 1)' }} onClick={onSelect}>
    <div className="flex flex-col items-start gap-3 self-stretch">
      <div className="flex items-center gap-4 self-stretch relative">
        {/* Stats Column */}
        <div className="flex flex-col items-start gap-3 flex-1 relative">
          <div className="flex flex-col items-start gap-3 relative">
            <div className="flex items-center gap-2 relative">
              {/* Verified Icon */}
              {verified && (
                <img
                  src="/assets/verified_badge.png"
                  className="w-5 h-5 object-contain"
                  alt="Verified"
                />
              )}
              {/* Match Badge Component (Best Match or Good Match) */}
              {badge === 'Good Match' && (
                <div className="flex h-6 px-1.5 py-0.5 justify-center items-center gap-1.5 rounded-[4px] border border-[#C6BDF1] bg-[#25222F]">
                  <span className="text-white text-center text-[12px] font-bold leading-none tracking-normal">
                    {badge}
                  </span>
                  <img
                    src="/assets/goodmatch.png"
                    alt="Good Match"
                    height={20}
                    width={20}
                    className="-mb-[6px]"
                  />
                </div>
              )}

              {badge === 'Best Match' && (
                <div className="flex h-6 px-1.5 py-0.5 justify-center items-center gap-1.5 rounded-[4px] border border-[#83B4D6] bg-[#1E272C]">
                  <span className="text-white text-center text-[12px] font-bold leading-none tracking-normal">
                    {badge}
                  </span>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path
                      d="M7.67588 0.725971L9.25489 3.92547C9.3647 4.148 9.577 4.30219 9.8226 4.33782L13.3536 4.85092C13.9721 4.94086 14.2188 5.70073 13.7715 6.13673L11.2165 8.62718C11.0389 8.80035 10.9577 9.05004 10.9998 9.29447L11.6028 12.8111C11.7085 13.427 11.062 13.8966 10.5089 13.606L7.35085 11.9458C7.13124 11.8305 6.8687 11.8305 6.64909 11.9458L3.49106 13.606C2.93795 13.8969 2.29139 13.427 2.39711 12.8111L3.00016 9.29447C3.04221 9.05004 2.96102 8.80035 2.78347 8.62718L0.228483 6.13673C-0.21891 5.70044 0.0278571 4.94057 0.64638 4.85092L4.17734 4.33782C4.42294 4.30219 4.63524 4.148 4.74505 3.92547L6.32406 0.725971C6.60032 0.165562 7.39932 0.165562 7.67588 0.725971Z"
                      fill="url(#star_grad_card_menu)"
                    />
                    <defs>
                      <linearGradient
                        id="star_grad_card_menu"
                        x1="7"
                        y1="0.3"
                        x2="7"
                        y2="13.7"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="#E6CD3D" />
                        <stop offset="1" stopColor="#ED9915" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              )}

            </div>

            <div className="flex flex-col items-start gap-2 relative">
              <div className="flex items-center gap-3.5 relative h-[14px]">
                <div className="flex items-center gap-1 relative">
                  <div className="w-1 h-1 rounded-full bg-[#FEFFC4]"></div>
                  <span className="text-white text-[10px] font-medium leading-none tracking-[0px]">
                    <span className="text-[15px] leading-none tracking-[0px] font-bold">{macros.p}</span>g <span className="text-[#EFEFEF] font-normal text-[12px] ml-1">Protein</span>
                  </span>
                </div>
                <div className="flex items-center gap-1 relative ml-1">
                  <div className="w-1 h-1 rounded-full bg-[#AED2FF]"></div>
                  <span className="text-white text-[10px] font-medium">
                    <span className="text-[15px] font-bold">{macros.c}</span>g <span className="text-[#EFEFEF] font-normal text-[12px] ml-1">Carb</span>
                  </span>
                </div>
                <div className="flex items-center gap-1 relative ml-1">
                  <div className="w-1 h-1 rounded-full bg-[#BCA2FF]"></div>
                  <span className="text-white text-[10px] font-medium">
                    <span className="text-[15px] font-bold">{macros.f}</span>g <span className="text-[#EFEFEF] font-normal text-[12px] ml-1">Fat</span>
                  </span>
                </div>
              </div>
              <span className="text-[#26D326] text-[12px] font-medium capitalize">{kcal} kcal</span>
            </div>
          </div>

          {tag && (
            <div className="flex h-6 px-1.5 py-1 justify-center items-center gap-2 rounded-[6px] border border-[#807348] bg-[#2B2413]">
              <span className="text-[#F9E39E] text-[10px] font-medium capitalize leading-none tracking-normal">{tag}</span>
            </div>
          )}

          <div className="flex flex-col items-start gap-1 self-stretch">
            <span className="text-[#E8E8E8] text-[14px] font-medium leading-none tracking-normal">{title}</span>
            <div className="flex items-center gap-2 self-stretch">
              <span className="text-[#CBCBCB] text-[12px] font-normal leading-none tracking-normal">₹{price}</span>
              {offer && <span className="px-1.5 py-0.5 bg-[#D50A0D] text-white text-[9px] font-bold rounded-[2px]">{offer}</span>}
            </div>
          </div>
        </div>

        {/* Right Side: Image and Add Button */}
        <div className="flex flex-col items-center gap-3 self-stretch relative justify-center">
          {/* Only show image if it exists */}
          {image && image.trim() !== '' && (
            <div className="w-20 h-20 relative">
              <img className="w-20 h-20 rounded-[12px] border border-[#2F2F2F] object-cover" src={image} alt={title} />
              <div className="absolute top-0 left-0 w-full h-[27px] rounded-t-[12px] bg-gradient-to-b from-black to-transparent"></div>
              {/* Top Image Icons */}
              <div className="absolute top-1.5 left-0 right-0 flex justify-center gap-1.5">
                <img src="/assets/best_seller.png" className="w-3 h-3" alt="bestseller" />
                <img src="/assets/trending.png" className="w-3 h-3" alt="rating" />
                {(() => {
                  // Check food_category first, then fallback to isVeg
                  const isNonVeg = food_category === 'Non-Vegetarian';
                  const isVegItem = food_category === 'Vegetarian' || (isVeg && !isNonVeg);
                  return isVegItem ? (
                    <div className="w-3 h-3 border border-[#23A323] flex items-center justify-center rounded-[2px] bg-transparent">
                      <div className="w-1 h-1 rounded-full bg-[#23A323]"></div>
                    </div>
                  ) : (
                    <img src="/assets/non_veg.png" className="w-3 h-3 object-contain" alt="Non-Veg" />
                  );
                })()}
              </div>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 self-stretch">
            {quantity === 0 ? (
              <button
                onClick={(e) => { e.stopPropagation(); onAdd(e); }}
                className="flex w-20 h-[38px] justify-center items-center rounded-[8px] border border-[#2F2F2F] bg-[#222328] shadow-[0_4px_26px_0_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
              >
                <span className="text-[#00C600] text-[16px] font-semibold">Add</span>
              </button>
            ) : (
              <div className="flex w-20 h-[38px] justify-between items-center px-2 rounded-[8px] border border-[#2F2F2F] bg-[#EFEFEF] " onClick={e => e.stopPropagation()}>
                <button onClick={onDecrease} className="text-[#0F0E11] font-bold text-base leading-none">−</button>
                <span className="font-bold text-[14px] text-[#0F0E11] leading-none">{quantity}</span>
                <button onClick={onIncrease} className="text-[#0F0E11] font-bold text-base leading-none">＋</button>
              </div>
            )}
            {isCustomizable && (
              <span onClick={(e) => { e.stopPropagation(); if (onCustomize) onCustomize(); }} className="font-normal text-[10px] leading-none tracking-normal cursor-pointer">Customisable</span>
            )}
          </div>
        </div>
      </div>
    </div>
  </div>
);

function ViewMenu(props: any) {
  const { onSelect, onAdd, updateQuantity, cart, cartCount, onCheckout, onEditGoal, onTapHere, onProfile, nutritionGoal, cartNutrition, searchQuery, setSearchQuery, selectedCategory, setSelectedCategory, categories, userName, onNavigateToCart, onCustomize } = props;
  const [vegOnly, setVegOnly] = useState(true);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Prevent body scrolling when sort modal is open
  useEffect(() => {
    if (isSortOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isSortOpen]);

  const kcalProgress = Math.min(100, (cartNutrition.kcal / nutritionGoal.kcal) * 100);

  const filteredItems = useMemo(() => {
    const hasApiData = props.menuItems && props.menuItems.length > 0;
    const sourceItems = hasApiData ? props.menuItems : MENU_ITEMS;

    let items = sourceItems;

    // 1. Search Filtering
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      items = items.filter((item: any) => {
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const descMatch = (item.description || '').toLowerCase().includes(q);
        const tagMatch = item.tags?.some((t: string) => t.toLowerCase().includes(q));
        const ingredientMatch = item.ingredients?.some((ig: any) => (ig.name || '').toLowerCase().includes(q));

        const kcalMatch = String(item.kcal || '').includes(q);
        const proteinMatch = String(item.protein || '').includes(q);
        const carbMatch = String(item.carb || '').includes(q);
        const fatMatch = String(item.fat || '').includes(q);
        const fiberMatch = String(item.fiber || '').includes(q);

        return nameMatch || descMatch || tagMatch || ingredientMatch || kcalMatch || proteinMatch || carbMatch || fatMatch || fiberMatch;
      });
    }
    // 2. Category Filtering & Special Sorting
    else if (selectedCategory !== 'All') {
      if (selectedCategory === 'For You') {
        items = items.filter((item: any) => {
          const matchValue = item.match || item.match_tag || (item as any).matchTag;
          return matchValue === 'Best Match' || matchValue === 'Good Match';
        });
      } else if (selectedCategory === 'High Protein') {
        // Just include all, sorting happens later
      } else if (selectedCategory === 'Low Kcal') {
        // Just include all, sorting happens later
      } else if (selectedCategory === 'Gluten Free') {
        items = items.filter((item: any) => {
          const foodClaims = item.food_claims || [];
          const tags = item.tags || [];
          return foodClaims.some((claim: string) => claim.toLowerCase().includes('gluten free')) ||
            tags.some((tag: string) => tag.toLowerCase().includes('gluten free'));
        });
      } else {
        // Fallback for any other categories
        items = items.filter((item: any) => {
          const cat = item.meal_category || item.category;
          if (Array.isArray(cat)) {
            return cat.some(c => c === selectedCategory);
          }
          return cat === selectedCategory;
        });
      }
    }

    // 3. Diet Pref Filtering (Veg/Non-Veg)
    items = items.filter((i: any) => {
      const foodCategory = (i.food_category || '').trim().toLowerCase();
      if (vegOnly) {
        return foodCategory === 'vegetarian';
      } else {
        return foodCategory === 'non-vegetarian' || foodCategory === 'non vegetarian' || foodCategory.includes('non');
      }
    });

    // 4. Final Sorting & De-duplication
    const seenIds = new Set();
    let finalItems = items.filter(item => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });

    // Unified sorting logic
    const metric = (selectedCategory === 'Low Kcal' || selectedCategory === 'Gluten Free') ? 'kcal' : 'protein';
    let effectiveOrder = sortOrder;

    if (!effectiveOrder) {
      if (selectedCategory === 'High Protein') effectiveOrder = 'desc';
      else if (selectedCategory === 'Low Kcal' || selectedCategory === 'Gluten Free') effectiveOrder = 'asc';
    }

    if (effectiveOrder) {
      finalItems = [...finalItems].sort((a, b) => {
        const valA = parseVal(a[metric]);
        const valB = parseVal(b[metric]);
        return effectiveOrder === 'asc' ? valA - valB : valB - valA;
      });
    }

    return finalItems;
  }, [props.menuItems, selectedCategory, vegOnly, searchQuery, sortOrder]);

  const totalGrams = (nutritionGoal.protein || 0) + (nutritionGoal.carb || 0) + (nutritionGoal.fat || 0) + (nutritionGoal.fiber || 18);
  const circ = 264;
  const pRatio = (nutritionGoal.protein || 0) / totalGrams;
  const cRatio = (nutritionGoal.carb || 0) / totalGrams;
  const fRatio = (nutritionGoal.fat || 0) / totalGrams;
  const fiRatio = (nutritionGoal.fiber || 18) / totalGrams;

  return (
    <div className={`min-h-screen bg-black ${cartCount > 0 && !searchQuery ? 'pb-48' : 'pb-32'} animate-fade-in relative`}>
      <div className="fixed top-0 left-0 right-0 max-w-full mx-auto z-50 bg-black/95 backdrop-blur-3xl border-b border-white/[0.05]">
        <header className="flex items-center justify-between p-4">
          <div className="flex-1 flex items-center space-x-1.5 overflow-hidden">
            <span className="text-lg font-bold text-white truncate">{props.restaurantInfo?.name || 'Fitshield'}</span>
            {props.restaurantInfo?.verified && (
              <img
                src="/assets/verified_badge.png"
                className="w-3.5 h-3.5 object-contain"
                alt="Verified"
              />
            )}
          </div>
          <div className="flex-shrink-0 flex justify-end">
            <button onClick={onProfile} className="w-8 h-8 backdrop-blur-md rounded-full flex items-center justify-center font-bold text-white overflow-hidden text-[10px] uppercase border border-white/10" style={{ backgroundColor: '#86A788' }}>
              {!props.isPersonalized ? '!' : (userName?.charAt(0) || '!')}
            </button>
          </div>
        </header>

        <div className="px-4 pb-4 space-y-4">
          <div className="flex items-center space-x-3">
            <div className="relative flex-1 group">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#222328] h-[46px] pl-11 pr-11 outline-none text-[16px] font-medium transition-all text-white placeholder-zinc-600"
                style={{ borderRadius: '12px' }}
                placeholder="Search..."
              />
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.5" y2="16.5" />
                </svg>
              </div>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[12px] font-bold text-white mb-1 uppercase tracking-normal leading-none mb-[15px]">VEG</span>
              <button
                onClick={() => setVegOnly(!vegOnly)}
                className="transition-all active:scale-95 relative w-[26px] h-[12px]"
              >
                {vegOnly ? (
                  <div className="w-full h-full rounded-full bg-[#1F9653] flex items-center relative">
                    <div className="absolute -right-[3px] w-[18px] h-[18px] rounded-full bg-[#1F9653] flex items-center justify-center">
                      <div className="w-[14px] h-[14px] rounded-full bg-white"></div>
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full rounded-full bg-zinc-600 flex items-center relative">
                    <div className="w-4 h-4 bg-white rounded-full absolute left-[0px]"></div>
                  </div>
                )}
              </button>
            </div>
          </div>

          {!searchQuery && props.showGoalCard && (
            isScrolled ? (
              <div
                onClick={props.isPersonalized ? onEditGoal : onTapHere}
                className="w-full h-full flex items-center justify-between cursor-pointer animate-fade-in mx-auto my-4 overflow-hidden"
              >
                <div className="w-full h-full">
                  {props.isPersonalized ? (
                    /* Progress Bar with Internal Value */
                    <div className="relative w-full h-[26px] bg-[#222328] rounded-full flex items-center overflow-hidden">
                      {/* The Green Progress Fill */}
                      <div
                        className="h-full min-w-[10px] rounded-[12px] bg-[#00C600] flex items-center px-4 transition-all duration-500 rounded-full"
                        style={{
                          /* Added min-width so 0 Kcal doesn't squash the text */
                          width: `calc(${Math.max(kcalProgress, 0)}% + ${kcalProgress < 15 ? '35px' : '0px'})`,
                          minWidth: '10px'
                        }}
                      >
                        {/* Current Calories inside the green bar */}
                        <span className="text-white font-bold text-[13px] whitespace-nowrap">
                          {Math.round(cartNutrition.kcal)} Kcal
                        </span>
                      </div>

                      {/* Target Calories on the far right */}
                      <div className="absolute right-4 flex items-center pointer-events-none">
                        <span className="text-white font-bold text-[13px] opacity-90">
                          {Math.round(nutritionGoal.kcal)} Kcal
                        </span>
                      </div>
                    </div>
                  ) : (
                    /* Personalized Goal Ready State */
                    <div
                      className="w-full h-[36px] rounded-[12px] flex items-center justify-between px-6"
                      style={{
                        background: `radial-gradient(45.91% 85.94% at 55.4% 14.06%, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0.032) 100%), radial-gradient(66.76% 121.06% at 22.73% 20.31%, #E2F12D 19%, rgba(226, 241, 45, 0.186) 100%), radial-gradient(92.56% 151.44% at 33.52% -15.63%, #E0E342 0%, rgba(35, 173, 140, 0.58) 85.15%), radial-gradient(35.8% 316.2% at 82.39% 55.47%, #41FF48 0%, #00BCB1 100%), #030303`,
                      }}
                    >
                      <span className="font-bold text-[14px] text-black">
                        Your nutrition goal is ready
                      </span>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                className="w-full h-[119px] rounded-[16px] p-3 overflow-hidden transition-all duration-300 cursor-pointer relative mx-auto border border-[#2F2F2F] bg-[#222328]"
                onClick={props.isPersonalized ? onEditGoal : props.onTapHere}
              >
                <div className={`transition-all duration-500 ${!props.isPersonalized ? 'opacity-20 blur-[2px] grayscale-[0.5]' : 'opacity-100'}`}>
                  <div className="flex justify-between items-center px-2 mb-[7px]">
                    <h2 className="text-[14px] font-medium text-[#EFEFEF] leading-none tracking-normal">{getMealGoalLabel()}</h2>
                    <button
                      onClick={(e) => { e.stopPropagation(); onEditGoal(); }}
                      className="text-[#8FFC86] text-[14px] font-semibold leading-none tracking-normal underline underline-offset-2 decoration"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="flex items-center gap-[7px]">
                    {/* Multicolored Calorie Ring - 67x67px */}
                    <div className="relative w-[67px] h-[67px] flex items-center justify-center">
                      <svg width="67" height="67" viewBox="0 0 67 67" fill="none">
                        <path d="M33.5 0C37.8993 5.24609e-08 42.2555 0.866503 46.3199 2.55004C50.3843 4.23357 54.0773 6.70116 57.1881 9.81192C60.2988 12.9227 62.7664 16.6157 64.45 20.6801C66.1335 24.7445 67 29.1007 67 33.5L59.63 33.5C59.63 30.0686 58.9541 26.6707 57.641 23.5005C56.3278 20.3302 54.4031 17.4497 51.9767 15.0233C49.5503 12.5969 46.6698 10.6722 43.4995 9.35903C40.3293 8.04587 36.9314 7.37 33.5 7.37V0Z" fill="#FEFFC4" stroke="#2F2F37" strokeWidth="0.8" />
                        <path d="M67 33.5C67 41.649 64.0297 49.5186 58.6452 55.6353C53.2607 61.7519 45.8313 65.6962 37.7481 66.7296C29.6649 67.7629 21.4821 65.8145 14.7321 61.2491C7.98198 56.6838 3.12743 49.8145 1.07739 41.9276L8.21036 40.0735C9.8094 46.2253 13.5959 51.5833 18.861 55.1443C24.1261 58.7053 30.5086 60.2251 36.8135 59.4191C43.1184 58.613 48.9133 55.5365 53.1132 50.7655C57.3131 45.9945 59.63 39.8562 59.63 33.5H67Z" fill="#AED2FF" stroke="#2F2F37" strokeWidth="0.8" />
                        <path d="M1.50139 43.4166C0.134026 39.0044 -0.306098 34.3572 0.208669 29.7667C0.723436 25.1763 2.18197 20.7419 4.49264 16.7422L10.8743 20.4289C9.07194 23.5487 7.93428 27.0075 7.53276 30.588C7.13124 34.1686 7.47454 37.7935 8.54109 41.2349L1.50139 43.4166Z" fill="#BCA2FF" stroke="#2F2F37" strokeWidth="0.8" />
                        <path d="M4.33889 17.0112C7.27377 11.8208 11.5409 7.50768 16.6996 4.51732C21.8583 1.52696 27.7217 -0.0323096 33.6844 0.000507362L33.6438 7.3704C28.9929 7.3448 24.4195 8.56103 20.3957 10.8935C16.3719 13.226 13.0435 16.5902 10.7543 20.6388L4.33889 17.0112Z" fill="#FFABF4" stroke="#2F2F37" strokeWidth="0.8" />
                      </svg>
                      <div className="absolute flex flex-col items-center">
                        <span className="font-lexend text-[16px] font-medium text-white leading-none tracking-normal">{safeNumber(nutritionGoal.kcal, 0)}</span>
                        <span className="font-lexend font-normal text-[12px] leading-none tracking-normal text-[#CCCCCC]">Kcal</span>
                      </div>
                    </div>

                    {/* Macro Details Panel - Figma Specs adjusted for responsiveness */}
                    <div className="flex-1 h-[65px] rounded-[12px] p-3 flex flex-col items-center justify-between bg-[#18171C]">
                      <div className="w-full flex items-center justify-between">
                        {[
                          { label: 'Protein', value: safeNumber(nutritionGoal.protein, 0), dot: '#FEFFC4' },
                          { label: 'Carb', value: safeNumber(nutritionGoal.carb, 0), dot: '#AED2FF' },
                          { label: 'Fat', value: safeNumber(nutritionGoal.fat, 0), dot: '#BCA2FF' },
                          { label: 'Fiber', value: safeNumber(nutritionGoal.fiber, 18), dot: '#FFABF4' }
                        ].map((item, idx, arr) => (
                          <React.Fragment key={item.label}>
                            <div className="flex flex-col items-center justify-center space-y-1">
                              <div className="flex items-center space-x-1 justify-center h-[18px]">
                                <div className="w-1.5 h-1.5 rounded-full border-[0.6px] border-solid border-[#2F2F2F]" style={{ backgroundColor: item.dot }} />
                                <div className="w-[29px] flex justify-center items-center">
                                  <span className="text-[10px] text-white text-center" style={{ fontFamily: 'Lexend', fontWeight: 300, lineHeight: '18px' }}>{item.value}<span className="font-lexend text-[10px] opacity-70">gm</span></span>
                                </div>
                              </div>
                              <div className="w-[42px] h-[15px] flex justify-center items-center">
                                <span className="font-lexend font-normal text-[12px] leading-none tracking-normal text-[#CCCCCC] text-center">{item.label}</span>
                              </div>
                            </div>
                            {idx < arr.length - 1 && (
                              <div className="w-[1px] h-6 bg-[#3E3E3E] shrink-0" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>

                      <div className="w-full min-h-1 bg-[#222328] rounded-full overflow-hidden mt-1">
                        <div className="h-full bg-[#00C600]" style={{ width: `${kcalProgress}%` }}></div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Non-personalized Overlay */}
                {!props.isPersonalized && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center">
                    <h3 className="text-white font-semibold text-[16px] leading-[20px] tracking-normal mb-1">
                      “See what’s best for you”
                    </h3>
                    <button
                      onClick={(e) => { e.stopPropagation(); props.onTapHere(); }}
                      className="text-[#00C600] font-bold text-[18px] leading-[20px] underline underline-offset-3 decoration-1"
                    >
                      Tap here
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          <div className="flex space-x-3 overflow-x-auto no-scrollbar py-1">
            {categories.map((cat: string) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`h-[32px] rounded-[16px] py-[10px] px-[16px] text-[12px] leading-[12px] tracking-normal font-medium border transition-all whitespace-nowrap flex items-center space-x-2 ${selectedCategory === cat ? 'bg-black text-white border-[#8FFC86] bg-[#0C180C]' : 'bg-[#222328] text-[#CCCCCC] border-transparent'}`}
              >
                {cat === 'For You' && <span className="text-yellow-400 text-lg">⭐</span>}
                <span>{cat}</span>
              </button>
            ))}
          </div>
          <div className="flex justify-between items-center">
            <div className="space-y-0.5">
              <h2 className="text-[20px] font-black leading-none text-white tracking-tight">
                {selectedCategory === 'For You' ? 'Recommended for you' : (selectedCategory === 'All' ? '' : selectedCategory)}
              </h2>
              {selectedCategory !== 'All' && (
                <div className="flex items-center space-x-1.5 opacity-60">
                  <span className="text-[10px] w-3 h-3 flex items-center justify-center tracking-normal leading-none">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M6 0C7.65682 0 9.15691 0.671625 10.2427 1.75732C11.3284 2.84309 12 4.34318 12 6C12 7.65682 11.3284 9.15691 10.2427 10.2426C9.15691 11.3284 7.65682 12 6 12C4.34318 12 2.84309 11.3284 1.75739 10.2426C0.671625 9.15691 0 7.65682 0 6C0 4.34318 0.671625 2.84309 1.75739 1.75732C2.84309 0.671625 4.34318 0 6 0ZM5.76495 3.75888C5.76495 3.65766 5.78278 3.564 5.81843 3.47791C5.85394 3.39213 5.90742 3.31399 5.97865 3.24401C6.04962 3.17416 6.12727 3.12117 6.21105 3.08562C6.29527 3.0502 6.38597 3.03213 6.483 3.03213C6.5801 3.03213 6.67064 3.0502 6.75403 3.08552C6.83749 3.12117 6.91406 3.17416 6.98391 3.24441C7.05366 3.31441 7.10606 3.3923 7.14082 3.47815C7.17572 3.564 7.19323 3.65766 7.19323 3.75888C7.19323 3.8572 7.17591 3.94938 7.14098 4.03467C7.10623 4.11977 7.05405 4.19857 6.98414 4.27012C6.91465 4.34145 6.83808 4.39533 6.75469 4.43133C6.67104 4.46714 6.5805 4.48538 6.483 4.48538C6.38318 4.48538 6.29067 4.46747 6.20564 4.43198C6.12117 4.39631 6.04362 4.34276 5.9738 4.27186C5.90412 4.20047 5.85171 4.12226 5.81712 4.03673C5.78229 3.95128 5.76495 3.8587 5.76495 3.75888ZM6.08116 7.96313C6.05496 8.05692 6.00206 8.24055 6.15888 8.24055C6.19289 8.24055 6.2362 8.22157 6.28779 8.18402C6.34373 8.14369 6.40791 8.0824 6.47979 8.00123C6.55282 7.9185 6.6289 7.82074 6.70786 7.7081C6.78656 7.59572 6.8693 7.46688 6.95538 7.32328C6.95757 7.3196 6.96046 7.31638 6.96389 7.31382C6.96732 7.31126 6.97123 7.3094 6.97538 7.30834C6.97953 7.30729 6.98385 7.30706 6.98809 7.30768C6.99232 7.3083 6.9964 7.30974 7.00008 7.31194L7.2919 7.52843C7.3058 7.5386 7.30898 7.55801 7.29987 7.57245C7.16571 7.8057 7.03005 8.00937 6.89295 8.18313C6.75469 8.35812 6.61453 8.50329 6.47257 8.61797L6.47034 8.61961C6.32838 8.73464 6.18279 8.82122 6.03361 8.87923C5.61846 9.04001 4.96294 9.0138 4.77523 8.52933C4.65659 8.22338 4.7542 7.87577 4.84753 7.57657L5.31837 6.15035C5.34851 6.04214 5.38662 5.92343 5.40052 5.81194C5.42334 5.62643 5.34145 5.5065 5.13926 5.5065H4.72765C4.71897 5.50646 4.71067 5.50299 4.70454 5.49684C4.69842 5.4907 4.69497 5.48239 4.69495 5.47371L4.69676 5.46237L4.80497 5.06859C4.80688 5.06166 4.81104 5.05555 4.81679 5.05123C4.82254 5.0469 4.82956 5.0446 4.83675 5.04469L6.9401 4.97871C6.94872 4.97843 6.9571 4.98158 6.9634 4.98747C6.9697 4.99336 6.97341 5.0015 6.97371 5.01012L6.97223 5.02055L6.08116 7.96313ZM9.62782 2.37218C8.69948 1.44389 7.4167 0.869555 6 0.869555C4.5833 0.869555 3.30061 1.4438 2.37225 2.37218C1.44389 3.30052 0.869555 4.5833 0.869555 6C0.869555 7.4167 1.44389 8.69948 2.37225 9.62775C3.30052 10.5561 4.5833 11.1304 6 11.1304C7.4167 11.1304 8.69948 10.5561 9.62782 9.62775C10.5562 8.69939 11.1304 7.4167 11.1304 6C11.1304 4.5833 10.5561 3.30052 9.62782 2.37218Z" fill="white" />
                    </svg>
                  </span>
                  <span className="text-[10px] font-medium text-[#EFEFEF] ">
                    {selectedCategory === 'For You' ? 'Based on your details.' :
                      selectedCategory === 'High Protein' ? 'Sorted by highest protein' :
                        (selectedCategory === 'Low Kcal' || selectedCategory === 'Gluten Free') ? 'Sorted by lowest kcal' :
                          (sortOrder === 'desc' ? 'Sorted by highest protein' : sortOrder === 'asc' ? 'Sorted by lowest protein' : 'Personalized for your goal')}
                  </span>
                </div>
              )}
            </div>
            {(selectedCategory === 'High Protein' || selectedCategory === 'Low Kcal') && (
              <div className="relative">
                <button
                  onClick={(e) => { e.stopPropagation(); setIsSortOpen(!isSortOpen); }}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${isSortOpen ? 'bg-zinc-800' : 'active:bg-zinc-800'}`}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-white/90">
                    <path d="M7 4v16M10 17l-3 3-3-3M17 20V4M14 7l3-3 3 3" />
                  </svg>
                </button>

                {isSortOpen && (
                  <>
                    <div
                      className="fixed z-[200] bg-[#000000B2]"
                      onClick={() => setIsSortOpen(false)}
                      onTouchMove={(e) => e.preventDefault()}
                      onWheel={(e) => e.preventDefault()}
                      style={{
                        pointerEvents: 'auto',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        width: '100vw',
                        height: '100vh',
                      }}
                    />
                    <div className="absolute right-0 top-12 w-[150px] h-[144px] bg-[#222328] rounded-[12px] p-1.5 shadow-2xl z-[201] animate-fade-in origin-top-right" style={{ pointerEvents: 'auto' }}>
                      <div className="absolute -top-[14px] right-[40px] rounded-[4px] w-[29px] h-[37px] bg-[#222328] rotate-45 border-t border-l border-zinc-800" />
                      <div className="p-3 pb-1.5 font-bold text-[14px] leading-none tracking-[0px] text-[#EFEFEF]">Sort</div>
                      <div className="space-y-0.5">
                        <button
                          onClick={() => { setSortOrder('asc'); setIsSortOpen(false); }}
                          className="w-full text-left p-3 flex items-center space-x-3 transition-colors group"
                        >
                          <div className="w-4 h-4 rounded-full border border-[#8FFC86] flex items-center justify-center shrink-0">
                            {sortOrder === 'asc' && <div className="w-2 h-2 rounded-full bg-[#8FFC86]" />}
                          </div>
                          <span className="text-[14px] font-medium text-white font-quicksand leading-none">Low to High</span>
                        </button>
                        <button
                          onClick={() => { setSortOrder('desc'); setIsSortOpen(false); }}
                          className="w-full text-left p-3 flex items-center space-x-3 transition-colors group"
                        >
                          <div className="w-4 h-4 rounded-full border border-[#8FFC86] flex items-center justify-center shrink-0">
                            {sortOrder === 'desc' && <div className="w-2 h-2 rounded-full bg-[#8FFC86]" />}
                          </div>
                          <span className="text-[14px] font-medium text-white font-quicksand leading-none">High to Low</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Spacer to push product list below the fixed header */}
      <div className={`transition-all duration-300 ${!searchQuery && props.showGoalCard ? (isScrolled ? 'h-[310px]' : (['High Protein', 'Low Kcal', 'Gluten Free', 'For You'].includes(selectedCategory) ? 'h-[365px]' : 'h-[333px]')) : 'h-[240px]'}`} />

      <div className="flex flex-col pb-2 bg-black relative" style={{ zIndex: 1 }}>
        <div className="w-full flex flex-col">
          {filteredItems.map(item => {
            const q = cart.filter((c: any) => c.id === item.id).reduce((sum: number, c: any) => sum + c.quantity, 0);

            // Badge should show match value from API (Best Match, Good Match) or special recommendation badges
            // But NEVER show "No Match" as a badge - only show Best Match or Good Match
            const specialBadges = ['Best Match', 'Good Match', 'Healthy Choice', 'Recommended'];
            const matchValue = item.match || item.match_tag;
            const foodClaimOrTag = item.food_claims?.[0] || item.tags?.[0];
            const isSpecialBadge = foodClaimOrTag && specialBadges.some(b => foodClaimOrTag.toLowerCase().includes(b.toLowerCase()));

            // Prioritize match value from API (but exclude "No Match"), then verified status, then food claims/tags
            const badge = (matchValue && matchValue !== 'No Match') ? matchValue : ((item.verified && !foodClaimOrTag) ? 'Best Match' : (isSpecialBadge ? foodClaimOrTag : null));
            // Tag should show food claims/tags, but not if it's already shown as a badge
            const tag = (badge && badge === foodClaimOrTag) ? null : (foodClaimOrTag || 'Rich Calcium');

            return (
              <FoodItemCard
                key={item.id}
                title={item.name}
                price={item.price}
                kcal={item.kcal || 0}
                macros={{ p: parseVal(item.protein), c: parseVal(item.carb), f: parseVal(item.fat) }}
                badge={badge}
                tag={tag}
                image={item.image}
                onAdd={(e: any) => { e?.stopPropagation(); if (q === 0) { onAdd(item); } else { updateQuantity(item.id, 1); } }}
                onSelect={() => onSelect(item)}
                onCustomize={() => { if (onCustomize) onCustomize(item); }}
                quantity={q}
                onDecrease={() => updateQuantity(item.id, -1)}
                onIncrease={() => updateQuantity(item.id, 1)}
                isVeg={item.isVeg}
                food_category={item.food_category}
                verified={item.verified}
                isCustomizable={item.isCustomizable}
              />
            );
          })}
        </div>

        {/* Bottom blur gradient overlay */}
        {cartCount > 0 && !searchQuery && (
          <div className="fixed bottom-0 left-0 right-0 h-32 pointer-events-none z-[99]"></div>
        )}
      </div>

      {
        cartCount > 0 && !searchQuery && (
          <div className="fixed bottom-0 left-0 right-0 z-[150] animate-slide-up bg-[#2F2F39] rounded-t-[24px] border-t-[1px] border-solid border-[#4C4C4C] shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
            <div className="max-w-full mx-auto px-4 pt-5 pb-3">
              {/* Home Indicator */}

              <div className="flex justify-between items-center rounded-lg px-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    console.log('2 Items button clicked, cartCount:', cartCount, 'onCheckout:', typeof onCheckout);
                    if (onCheckout && typeof onCheckout === 'function') {
                      onCheckout();
                    } else {
                      console.error('onCheckout is not a function or is undefined');
                    }
                  }}
                  className="text-white text-[16px] font-normal tracking-normal cursor-pointer active:opacity-70 transition-opacity bg-transparent border-none py-1.5 px-2 text-left flex items-center hover:opacity-80 relative z-10"
                  style={{ fontFamily: 'Quicksand' }}
                >
                  <span className="font-medium leading-none">{cartCount}</span> <span className="ml-1 leading-[100%]">Items</span>
                </button>
                <div className="w-[1px] h-7 bg-[#7C7C7C]"></div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    console.log('Continue button clicked, onNavigateToCart:', typeof onNavigateToCart);
                    if (onNavigateToCart && typeof onNavigateToCart === 'function') {
                      onNavigateToCart();
                    } else if (onCheckout && typeof onCheckout === 'function') {
                      onCheckout();
                    }
                  }}
                  className="px-3 py-1.5 bg-[#8FFC86] rounded-lg shadow-lg active:scale-95 transition-transform cursor-pointer z-10 relative"
                >
                  <span className="text-[#242424] text-[16px] font-semibold" style={{ fontFamily: 'Quicksand' }}>Continue</span>
                </button>
              </div>
            </div>
            {/* Bottom Home Indicator Spacer */}
            <div className="h-6 w-full flex items-center justify-center">
              <div className="w-[139px] h-[5px] bg-white rounded-full opacity-30"></div>
            </div>
          </div>
        )
      }
    </div >
  );
}

const RecommendationCard = ({ title, sub, price, kcal, protein, carb, fat, image, onAdd }: any) => (
  <div className="flex flex-shrink-0 w-[240px] h-[123px] p-3 items-center gap-2 rounded-xl bg-[#222328] border border-[#2F2F2F]">
    <div className="flex flex-col flex-1 gap-3 items-start">
      <div className="flex flex-col gap-2 w-full">
        {/* Macros */}
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-start gap-1">
            <div className="flex items-center gap-1">
              <div className="w-[3px] h-[3px] rounded-full bg-[#FEFF87]"></div>
              <span className="text-[#E9E9E9] text-[12px] font-semibold">{Math.round(protein)}<span className="text-[10px] font-medium">g</span></span>
            </div>
            <span className="text-[#CCC] text-[10px] font-medium">Protein</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">
              <div className="w-[3px] h-[3px] rounded-full bg-[#AED2FF]"></div>
              <span className="text-[#E9E9E9] text-[12px] font-semibold text-center">{Math.round(carb)}<span className="text-[10px] font-medium">g</span></span>
            </div>
            <span className="text-[#CCC] text-[10px] font-medium">Carb</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">
              <div className="w-[3px] h-[3px] rounded-full bg-[#BCA2FF]"></div>
              <span className="text-[#E9E9E9] text-[12px] font-semibold text-center">{Math.round(fat)}<span className="text-[10px] font-medium">g</span></span>
            </div>
            <span className="text-[#CCC] text-[10px] font-medium">Fat</span>
          </div>
        </div>
        {/* Calories */}
        <span className="text-[#26D326] text-[12px] leading-none font-medium capitalize" style={{ fontFamily: 'Quicksand' }}>
          {kcal} kcal
        </span>
      </div>

      <div className="flex flex-col gap-1 w-full">
        <div className="text-[#CCC] text-[10px] font-normal truncate" style={{ fontFamily: 'Quicksand' }}>
          <span className="text-[#EEE] font-medium">{title}</span> {sub && <span className="text-[#CCC] font-normal">({sub})</span>}
        </div>
        <span className="text-[#DDD] text-[10px] font-normal" style={{ fontFamily: 'Quicksand' }}>₹{price}</span>
      </div>
    </div>

    <div className="flex flex-col justify-between items-center h-full">
      {image && image.trim() !== '' && (
        <img className="w-[63px] h-[62px] rounded-md border border-[#494949] object-cover mb-2" src={image} alt={title} />
      )}
      <button
        onClick={onAdd}
        className="flex w-[62px] h-[28px] items-center justify-center rounded-lg border border-[#2F2F2F] bg-[#222328] shadow-[0_4px_26px_0_rgba(0,0,0,0.45)] active:scale-95 transition-all"
      >
        <span className="text-[#00C600] text-[14px] font-bold" style={{ fontFamily: 'Quicksand' }}>Add</span>
      </button>
    </div>
  </div>
);

function ViewOrderCart(props: any) {
  const { cart, cartCount, uniqueItemCount, onCheckout, onBack, onEdit, onAddRecommended, onEditGoal, updateQuantity, nutritionGoal, cartNutrition, menuItems = [] } = props;
  const [isOrderExpanded, setIsOrderExpanded] = useState(false);
  const kcalProgress = nutritionGoal.kcal > 0 ? Math.min(100, (cartNutrition.kcal / nutritionGoal.kcal) * 100) : 0;

  // Redirect to home (Menu) if cart is empty
  useEffect(() => {
    if (uniqueItemCount === 0) {
      onBack();
    }
  }, [uniqueItemCount, onBack]);

  // Calculate ratios for multicolored progress ring (same as homepage)
  const totalGrams = (nutritionGoal.protein || 0) + (nutritionGoal.carb || 0) + (nutritionGoal.fat || 0) + (nutritionGoal.fiber || 18);
  const circ = 264;
  const pRatio = (nutritionGoal.protein || 0) / totalGrams;
  const cRatio = (nutritionGoal.carb || 0) / totalGrams;
  const fRatio = (nutritionGoal.fat || 0) / totalGrams;
  const fiRatio = (nutritionGoal.fiber || 18) / totalGrams;

  // Use API menu items for recommendations instead of static MENU_ITEMS
  // Filter out items that are already in cart AND items without images
  const recommendations = menuItems
    .filter((m: any) => {
      // Exclude items already in cart
      if (cart.some((c: any) => c.id === m.id)) return false;
      // Exclude items without images
      if (!m.image || m.image.trim() === '') return false;
      return true;
    })
    .slice(0, 3);

  return (
    <div className="min-h-screen bg-black flex flex-col animate-fade-in pb-32">
      <header className="p-[14px] flex items-center justify-between sticky top-0 bg-black z-50 border-b border-zinc-900 h-[56px]">
        <button onClick={onBack} className="text-2xl font-bold text-white">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 21L10 14L17 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>

        </button>
        <h1 className="text-lg font-black text-white absolute left-1/2 -translate-x-1/2">Order Cart</h1>
      </header>
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
        {props.showGoalCard && (
          <div
            className="w-full h-[119px] rounded-[12px] p-3 overflow-hidden transition-all duration-300 cursor-pointer relative mx-auto"
            style={{ backgroundColor: 'rgba(34, 35, 40, 1)' }}
            onClick={props.isPersonalized ? onEditGoal : props.onTapHere}
          >
            <div className={`transition-all duration-500 ${!props.isPersonalized ? 'opacity-20 blur-[2px] grayscale-[0.5]' : 'opacity-100'}`}>
              {!props.isPersonalized && (
                <div className="absolute inset-0 z-10 bg-black/60 backdrop-blur-[4px] flex flex-col items-center justify-center p-6 text-center cursor-pointer" onClick={props.onTapHere}>
                  <p className="text-[15px] font-black italic mb-2 tracking-tight text-white leading-tight">“See what's best for you”</p>
                  <button onClick={(e) => { e.stopPropagation(); props.onTapHere(); }} className="text-[#8FFC86] text-[12px] font-black underline uppercase tracking-widest decoration-1 underline-offset-4">Tap here</button>
                </div>
              )}
              <div className="flex justify-between items-center px-2 mb-[7px]">
                <h2 className="text-[18px] font-medium text-white/90">{getMealGoalLabel()}</h2>
                <button
                  onClick={(e) => { e.stopPropagation(); onEditGoal(); }}
                  className="text-[#8FFC86] text-[14px] font-normal underline underline-offset-2 decoration"
                >
                  Edit
                </button>
              </div>
              <div className="flex items-center gap-[7px]">
                <div className="relative w-[67px] h-[67px] flex items-center justify-center shrink-0">
                  <svg width="67" height="67" viewBox="0 0 67 67" fill="none">
                    <path d="M33.5 0C37.8993 5.24609e-08 42.2555 0.866503 46.3199 2.55004C50.3843 4.23357 54.0773 6.70116 57.1881 9.81192C60.2988 12.9227 62.7664 16.6157 64.45 20.6801C66.1335 24.7445 67 29.1007 67 33.5L59.63 33.5C59.63 30.0686 58.9541 26.6707 57.641 23.5005C56.3278 20.3302 54.4031 17.4497 51.9767 15.0233C49.5503 12.5969 46.6698 10.6722 43.4995 9.35903C40.3293 8.04587 36.9314 7.37 33.5 7.37V0Z" fill="#FEFFC4" stroke="#2F2F37" strokeWidth="0.8" />
                    <path d="M67 33.5C67 41.649 64.0297 49.5186 58.6452 55.6353C53.2607 61.7519 45.8313 65.6962 37.7481 66.7296C29.6649 67.7629 21.4821 65.8145 14.7321 61.2491C7.98198 56.6838 3.12743 49.8145 1.07739 41.9276L8.21036 40.0735C9.8094 46.2253 13.5959 51.5833 18.861 55.1443C24.1261 58.7053 30.5086 60.2251 36.8135 59.4191C43.1184 58.613 48.9133 55.5365 53.1132 50.7655C57.3131 45.9945 59.63 39.8562 59.63 33.5H67Z" fill="#AED2FF" stroke="#2F2F37" strokeWidth="0.8" />
                    <path d="M1.50139 43.4166C0.134026 39.0044 -0.306098 34.3572 0.208669 29.7667C0.723436 25.1763 2.18197 20.7419 4.49264 16.7422L10.8743 20.4289C9.07194 23.5487 7.93428 27.0075 7.53276 30.588C7.13124 34.1686 7.47454 37.7935 8.54109 41.2349L1.50139 43.4166Z" fill="#BCA2FF" stroke="#2F2F37" strokeWidth="0.8" />
                    <path d="M4.33889 17.0112C7.27377 11.8208 11.5409 7.50768 16.6996 4.51732C21.8583 1.52696 27.7217 -0.0323096 33.6844 0.000507362L33.6438 7.3704C28.9929 7.3448 24.4195 8.56103 20.3957 10.8935C16.3719 13.226 13.0435 16.5902 10.7543 20.6388L4.33889 17.0112Z" fill="#FFABF4" stroke="#2F2F37" strokeWidth="0.8" />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-[14px] font-black text-white leading-none tracking-tight">{safeNumber(nutritionGoal.kcal, 0)}</span>
                    <span className="text-[12px] text-[#CCCCCC] mt-0.5">Kcal</span>
                  </div>
                </div>
                {props.isPersonalized ? (
                  <div className="flex-1 h-[65px] rounded-[12px] p-3 flex items-center justify-between" style={{ backgroundColor: 'rgba(24, 23, 28, 1)' }}>
                    {[
                      { label: 'Protein', value: safeNumber(nutritionGoal.protein, 0), dot: '#FDFD96' },
                      { label: 'Carb', value: safeNumber(nutritionGoal.carb, 0), dot: '#90E0EF' },
                      { label: 'Fat', value: safeNumber(nutritionGoal.fat, 0), dot: '#B794F4' },
                      { label: 'Fiber', value: safeNumber(nutritionGoal.fiber, 18), dot: '#F687B3' }
                    ].map((item, idx, arr) => (
                      <React.Fragment key={item.label}>
                        <div className="flex flex-col items-center justify-center space-y-1">
                          <div className="flex items-center space-x-1 justify-center h-[18px]">
                            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.dot }} />
                            <div className="w-[29px] flex justify-center items-center">
                              <span className="text-[12px] text-white text-center" style={{ fontFamily: 'Lexend', fontWeight: 500, lineHeight: '100%' }}>{item.value}<span className="text-[8px] opacity-70 ml-0.5">gm</span></span>
                            </div>
                          </div>
                          <div className="w-[42px] h-[15px] flex justify-center items-center">
                            <span className="text-[12px] font-normal text-[#CCCCCC] leading-none text-center">{item.label}</span>
                          </div>
                        </div>
                        {idx < arr.length - 1 && (
                          <div className="w-[1px] h-6 bg-white/5 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1">
                    <p className="text-[15px] font-black italic mb-2 tracking-tight text-white leading-tight">“See what's best for you”</p>
                    <button onClick={(e) => { e.stopPropagation(); props.onTapHere(); }} className="text-[#8FFC86] text-[12px] font-black underline capitalize tracking-widest decoration-1 underline-offset-4">Tap here</button>
                  </div>
                )}
              </div>
            </div>

            {/* Non-personalized Overlay */}
            {!props.isPersonalized && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[1px]">
                <p className="text-[15px] font-black italic mb-2 tracking-tight text-white leading-tight">"See what's best for you"</p>
                <button onClick={(e) => { e.stopPropagation(); props.onTapHere(); }} className="text-[#8FFC86] text-[12px] font-black underline capitalize tracking-widest decoration-1 underline-offset-4">Tap here</button>
              </div>
            )}
          </div>
        )}
        <div className="space-y-4 bg-[#222328] rounded-[12px]">
          <button onClick={() => setIsOrderExpanded(!isOrderExpanded)} className="w-full h-[46px] flex justify-between items-center px-4 active:scale-[0.99] transition-all ">
            <span className="font-medium text-white text-[16px] leading-none tracking-normal">Your Order item ({cartCount})</span>
            <div className={`w-6 h-6 flex items-center scale-125 justify-center rounded transition-transform ${isOrderExpanded ? 'rotate-180' : ''}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M7 10L12 15L17 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </button>
          {isOrderExpanded && (
            <div className="space-y-4 pt-4 !mt-0 animate-fade-in border-t-[0.7px] border-solid border-[#2F2F2F]">
              {cart.map((item: any) => (
                <div key={item.uid} className="px-4 flex items-center space-x-4 shadow-sm">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center space-x-1">
                      <h3 className="text-[12px] font-bold text-[#EFEFEF] tracking-normal leading-none">{item.name}</h3>
                      {item.selectedSize && <span className="text-[12px] text-[#EFEFEF] font-normal capitalize tracking-normal leading-none">({item.selectedSize})</span>}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {item.variantSelections && Object.keys(item.variantSelections).length > 0 && (
                        <p className="text-[#AAAAAA] text-[10px] leading-tight">
                          {Object.entries(item.variantSelections).map(([cat, val]) => `${cat}: ${val}`).join(', ')}
                        </p>
                      )}
                      {item.extras && item.extras.length > 0 && (
                        <p className="text-[#AAAAAA] text-[10px] leading-tight">
                          Add-ons: {item.extras.join(', ')}
                        </p>
                      )}
                    </div>
                    <p className="text-[#EFEFEF] text-[12px] font-medium">₹{item.price}</p>
                    <button onClick={() => onEdit(item.uid)} className="text-[#EFEFEF] text-[12px] font-semibold tracking-normal leading-none mt-1">Edit <span className="text-[#009700]">▶</span></button>
                  </div>
                  <div className="flex items-center bg-[#EFEFEF] rounded-[8px] p-1 border border-white/5 min-w-[90px] justify-between w-[76px] h-[30px]">
                    <button onClick={() => updateQuantity(item.uid, -1)} className="w-8 h-8 flex items-center justify-center font-bold text-[#0F0E11]">－</button>
                    <span className="font-semi-bold text-[#0F0E11] text-[14px]">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.uid, 1)} className="w-8 h-8 flex items-center justify-center font-bold text-[#0F0E11]">＋</button>
                  </div>
                </div>
              ))}
              <button onClick={onBack} className="w-full text-right text-[#8FFC86] font-bold text-[11px] capitalize tracking-wider pr-4 pb-4">+Add Item</button>
            </div>
          )}
        </div>
        <div className="w-full flex flex-col gap-3">
          <div className="px-1 flex justify-between items-center">
            <h2 className="text-[#EFEFEF] font-semibold text-[16px] leading-[24px] tracking-[0px]">Recommended For You</h2>
          </div>

          <div className="flex w-full gap-3 overflow-x-auto no-scrollbar">
            {recommendations.map(item => (
              <RecommendationCard
                key={item.id}
                title={item.name}
                sub={item.selectedSize || ''}
                price={item.price}
                kcal={item.kcal || 0}
                protein={item.protein || 0}
                carb={item.carb || 0}
                fat={item.fat || 0}
                image={item.image}
                onAdd={() => onAddRecommended(item)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-black/90 backdrop-blur-xl border-t border-zinc-900">
        <button onClick={onCheckout} className="w-full h-[46px] bg-[#8FFC86] text-black rounded-xl font-semibold text-[13px] active:scale-95 transition-all shadow-xl font-quicksand capitalize tracking-widest">Summary</button>
      </div>
    </div>
  );
}

function ViewItemDetail({ item, onBack, onAdd }: { item: MenuItem; onBack: () => void; onAdd: (item: MenuItem) => void }) {
  const variants = item.variants || item.dish_variants || {};
  const normalVarGroup = variants.normal || {};
  const firstSizeKey = Object.keys(normalVarGroup)[0] || 'regular';
  const normalVar = normalVarGroup[firstSizeKey];
  const ingredients = item.ingredients || (normalVar?.ingredients || []);

  const protein = item.protein || 0;
  const carb = item.carb || 0;
  const fat = item.fat || 0;
  const fiber = item.fiber || 0;
  const kcal = item.kcal || 0;

  const handleTrustCertificate = async () => {
    try {
      const restroId = getRestroId();
      const dishId = item.dish_id || item._id || item.id;

      if (!restroId || !dishId) {
        console.error('Missing restaurant_id or dish_id');
        alert('Unable to generate certificate: Missing restaurant or dish information');
        return;
      }

      const token = apiService.getAuthToken();
      const response = await fetch(`${API_CONFIG.BASE_URL}/generate-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          restaurant_id: restroId,
          dish_id: dishId,
          is_restaurant: false
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('PDF generation failed:', errorText);
        throw new Error('Failed to generate PDF');
      }

      // Get PDF as blob (direct PDF content)
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trust-certificate-${(item.name || 'item').replace(/\s+/g, '-')}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate trust certificate. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[4000] flex flex-col justify-end animate-fade-in"
      onClick={onBack}
      style={{
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        pointerEvents: 'auto'
      }}
    >
      <div
        className="bg-[#222328] rounded-t-[24px] flex flex-col max-h-[85vh] w-full animate-slide-up overflow-hidden shadow-[0_-10px_40px_rgba(0,0,0,0.8)]"
        onClick={e => e.stopPropagation()}
      >
        {/* Home Indicator / Drag Handle */}
        <div className="self-center w-[38px] h-[2px] bg-[#7C7C7C] rounded-[100px] mb-[20px] mt-5"></div>

        <div className="flex-1 max-w-[360px] mx-auto overflow-y-auto no-scrollbar flex flex-col w-full gap-[24px] pb-10">
          {/* Header Section: Image + Title + Description */}
          <div className="flex px-4 items-start gap-[12px]">
            {item.image && item.image.trim() !== '' && (
              <img
                src={item.image}
                className="w-[110px] h-[110px] rounded-[12px] border border-[#7C7C7C] object-cover flex-shrink-0"
                alt={item.name}
              />
            )}
            <div className="flex flex-col items-start gap-[6px] flex-1">
              <h2 className="text-white text-[18px] font-bold leading-none tracking-normal">{item.name}</h2>
              <p className="text-[#EFEFEF] text-[10px] font-medium text-justify">
                {item.description || 'Delicious and nutritious meal prepared with fresh ingredients.'}
              </p>
              {item.verified && (
                <div className="flex items-center gap-[6px] cursor-pointer" onClick={handleTrustCertificate}>
                  <svg width="21" height="21" viewBox="0 0 21 21" fill="none">
                    <path d="M5.87938 8.41159L10.069 12.5551L14.2126 8.36548" stroke="#8FFC86" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M10.0689 12.5551L10.0136 2.5553" stroke="#8FFC86" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M17.5688 12.5137L17.5872 15.847C17.5897 16.289 17.4164 16.7139 17.1056 17.0281C16.7948 17.3424 16.3718 17.5204 15.9298 17.5228L4.26332 17.5874C3.8213 17.5898 3.39641 17.4166 3.08213 17.1057C2.76784 16.7949 2.58991 16.372 2.58746 15.93L2.56902 12.5967" stroke="#8FFC86" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="text-[#8FFC86] text-[12px] font-semibold underline" style={{ fontFamily: 'Quicksand' }}>Trust Certificate</span>
                </div>
              )}
            </div>
          </div>

          {/* Macro Summary Section */}
          <div className="flex items-center gap-5 w-full px-4">
            <div className="relative w-[67px] h-[67px] flex-shrink-0 flex items-center justify-center">
              <svg width="67" height="67" viewBox="0 0 67 67" fill="none">
                <path d="M33.5 0C37.8993 5.24609e-08 42.2555 0.866503 46.3199 2.55004C50.3843 4.23357 54.0773 6.70116 57.1881 9.81192C60.2988 12.9227 62.7664 16.6157 64.45 20.6801C66.1335 24.7445 67 29.1007 67 33.5L59.63 33.5C59.63 30.0686 58.9541 26.6707 57.641 23.5005C56.3278 20.3302 54.4031 17.4497 51.9767 15.0233C49.5503 12.5969 46.6698 10.6722 43.4995 9.35903C40.3293 8.04587 36.9314 7.37 33.5 7.37V0Z" fill="#FEFFC4" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M67 33.5C67 41.649 64.0297 49.5186 58.6452 55.6353C53.2607 61.7519 45.8313 65.6962 37.7481 66.7296C29.6649 67.7629 21.4821 65.8145 14.7321 61.2491C7.98198 56.6838 3.12743 49.8145 1.07739 41.9276L8.21036 40.0735C9.8094 46.2253 13.5959 51.5833 18.861 55.1443C24.1261 58.7053 30.5086 60.2251 36.8135 59.4191C43.1184 58.613 48.9133 55.5365 53.1132 50.7655C57.3131 45.9945 59.63 39.8562 59.63 33.5H67Z" fill="#AED2FF" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M1.50139 43.4166C0.134026 39.0044 -0.306098 34.3572 0.208669 29.7667C0.723436 25.1763 2.18197 20.7419 4.49264 16.7422L10.8743 20.4289C9.07194 23.5487 7.93428 27.0075 7.53276 30.588C7.13124 34.1686 7.47454 37.7935 8.54109 41.2349L1.50139 43.4166Z" fill="#BCA2FF" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M4.33889 17.0112C7.27377 11.8208 11.5409 7.50768 16.6996 4.51732C21.8583 1.52696 27.7217 -0.0323096 33.6844 0.000507362L33.6438 7.3704C28.9929 7.3448 24.4195 8.56103 20.3957 10.8935C16.3719 13.226 13.0435 16.5902 10.7543 20.6388L4.33889 17.0112Z" fill="#FFABF4" stroke="#2F2F37" strokeWidth="0.8" />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-white text-[16px] font-medium leading-none" style={{ fontFamily: 'Lexend' }}>{kcal}</span>
                <span className="text-[#CCCCCC] text-[12px]" style={{ fontFamily: 'Lexend' }}>Kcal</span>
              </div>
            </div>

            <div className="flex flex-1 justify-between items-center pr-2">
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#FEFFC4]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold" style={{ fontFamily: 'Quicksand' }}>{protein}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5" style={{ fontFamily: 'Quicksand' }}>g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium" style={{ fontFamily: 'Quicksand' }}>Protein</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#AED2FF]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold" style={{ fontFamily: 'Quicksand' }}>{carb}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5" style={{ fontFamily: 'Quicksand' }}>g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium" style={{ fontFamily: 'Quicksand' }}>Carb</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#BCA2FF]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold">{fat}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium">Fat</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#FFABF4]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold">{fiber}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium">Fiber</span>
              </div>
            </div>
          </div>

          {/* Ingredients Section */}
          <div className="flex flex-col gap-[16px]">
            <h3 className="px-4 text-white text-[18px] font-bold">Ingredients</h3>
            <div className="bg-[#2F2F39] rounded-[12px] p-[12px_16px_12px_16px] flex flex-col gap-[16px] max-h-[300px] overflow-y-auto scrollbar-hide h-fit mx-5">
              {ingredients.length > 0 ? (
                ingredients.map((ing: any, idx: number) => {
                  const quantity = Math.round(parseFloat(ing.quantity || 0));
                  const unit = ing.unit || 'g';
                  const weight = `${quantity}${unit}`;
                  return (
                    <div key={idx} className="flex justify-between items-center w-full">
                      <span className="text-[#EFEFEF] text-[16px] font-medium leading-none tracking-normal capitalize">{ing.name}</span>
                      <div className="flex items-baseline gap-0.5">
                        <span className="text-[#EFEFEF] text-[14px] font-medium leading-none tracking-normal">
                          {weight.replace(/\D/g, '')}
                        </span>
                        <span className="text-[#EFEFEF] text-[10px] font-medium leading-none tracking-normal">
                          {weight.replace(/\d/g, '')}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-zinc-600 font-medium text-sm italic">Ingredient details not available</div>
              )}
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="mt-8 px-4 w-full pb-8 shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); onBack(); onAdd(item); }}
            className="w-full py-3 bg-[#8FFC86] rounded-[12px] shadow-lg flex items-center justify-center"
          >
            <span className="text-[#242424] text-[18px] font-bold" style={{ fontFamily: 'Quicksand' }}>Add Item</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ViewTips({ onBack, nutrientNotifications }: any) {
  const notifications = (nutrientNotifications || []).slice(0, 5);

  return (
    <div className="min-h-screen bg-black animate-fade-in flex flex-col">
      <header className="p-4 flex items-center sticky top-0 bg-black z-50">
        <button onClick={onBack} className="text-2xl font-medium text-white p-2">‹</button>
        <h1 className="flex-1 text-center font-semibold text-[16px] text-white font-quicksand absolute left-1/2 -translate-x-1/2">Tips</h1>
      </header>

      <div className="p-6 pt-8 flex-1">
        <div className="flex items-center space-x-3 mb-6">
          <svg className="scale-150" width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12.3865 0.0283181C12.3734 0.0164701 12.3577 0.00796234 12.3406 0.00352093C12.3235 -0.000920485 12.3056 -0.00116365 12.2884 0.0028122C12.2712 0.00678805 12.2553 0.0148648 12.2419 0.0263532C12.2285 0.0378415 12.218 0.0524003 12.2115 0.0687868C11.8883 0.948649 11.3639 1.7408 10.6802 2.38207C9.55939 1.48857 8.15185 1.03318 6.72005 1.1008C5.28824 1.16841 3.92988 1.75442 2.89821 2.74957C1.96014 2.59346 0.999397 2.64197 0.0818087 2.89176C0.0619099 2.89674 0.0438146 2.90723 0.0295897 2.92201C0.0153648 2.93679 0.00558354 2.95527 0.00136313 2.97535C-0.00285728 2.99542 -0.00134674 3.01628 0.00572224 3.03554C0.0127912 3.0548 0.0251337 3.07168 0.04134 3.08426C0.946965 3.7941 1.22368 4.30707 1.41071 5.08801C1.11981 5.9391 1.02713 6.8454 1.13974 7.73776C1.25235 8.63013 1.56729 9.48498 2.06052 10.2371C2.55376 10.9893 3.21226 11.6188 3.9858 12.0778C4.75933 12.5367 5.62747 12.8129 6.524 12.8853C6.54915 13.2135 6.56228 13.5493 6.56228 13.8905C6.56228 13.9195 6.5738 13.9473 6.59431 13.9678C6.61482 13.9884 6.64264 13.9999 6.67165 13.9999H7.3279C7.35691 13.9999 7.38473 13.9884 7.40524 13.9678C7.42575 13.9473 7.43728 13.9195 7.43728 13.8905C7.43728 13.5383 7.44822 13.2047 7.4679 12.8853C8.93353 12.7665 10.3024 12.1062 11.3077 11.0331C12.3131 9.96003 12.8828 8.55107 12.906 7.08082C13.2239 6.67268 13.4705 6.21377 13.6356 5.72347C14.7709 2.49801 12.9662 0.546756 12.3865 0.0283181ZM6.99978 1.31238C8.2769 1.3129 9.51668 1.74324 10.5195 2.5341C10.3609 2.67957 10.1913 2.82613 10.0196 2.97816C9.15096 2.31958 8.08987 1.96486 6.99978 1.96863C5.86814 1.96961 4.76976 2.35141 3.8815 3.05254C3.64906 2.9482 3.40739 2.86581 3.15962 2.80644C4.20603 1.84288 5.57731 1.30937 6.99978 1.31238ZM7.53462 8.63176V8.72035C7.29113 9.22965 7.09807 9.76156 6.95821 10.3085C6.74608 9.57218 6.46711 8.85681 6.12478 8.17129C6.35228 6.91566 6.39384 5.27613 4.77071 3.65847C4.56935 3.46165 4.34102 3.29446 4.09259 3.16191C4.92986 2.52951 5.95051 2.18737 6.99978 2.18738C8.02652 2.18375 9.02686 2.51259 9.85118 3.12472C9.59087 3.34894 9.32181 3.58301 9.0254 3.85754C7.46353 5.30457 7.49634 6.84566 7.53462 8.63176ZM0.350871 3.05363C2.11946 2.65332 3.7415 2.93879 4.6165 3.81926C6.0504 5.23894 6.12478 6.68488 5.96071 7.84316C4.7915 5.65566 3.35103 4.48207 3.33571 4.46676C3.32523 4.4567 3.31287 4.44881 3.29933 4.44353C3.2858 4.43826 3.27136 4.4357 3.25683 4.436C3.24231 4.43631 3.22799 4.43947 3.21469 4.44531C3.20138 4.45115 3.18936 4.45955 3.17931 4.47004C3.16925 4.48052 3.16136 4.49289 3.15609 4.50642C3.15081 4.51995 3.14825 4.5344 3.14856 4.54892C3.14886 4.56344 3.15202 4.57776 3.15786 4.59107C3.1637 4.60437 3.1721 4.61639 3.18259 4.62644C3.20337 4.64941 4.50603 6.11941 5.48712 8.53879C3.31056 8.39988 2.10853 7.58394 1.82306 6.04504L1.78915 5.86019C1.55946 4.61222 1.43806 3.95597 0.350871 3.05254V3.05363ZM6.39275 11.7741C5.30633 11.6381 4.29907 11.1347 3.5381 10.3475C2.77714 9.56029 2.30822 8.53653 2.20915 7.44613C2.85556 8.24457 3.97009 8.67879 5.5779 8.76519C5.9555 9.73603 6.22866 10.7443 6.39275 11.773V11.7741ZM1.31228 6.99988C1.31218 6.50359 1.3769 6.00941 1.50478 5.52988C1.52775 5.64691 1.54962 5.76941 1.57368 5.89957L1.60868 6.08441C1.66981 6.44046 1.79152 6.7834 1.96853 7.09832C1.99032 8.31673 2.45455 9.48562 3.27462 10.387C4.09469 11.2884 5.21463 11.8607 6.42556 11.9972C6.45618 12.216 6.4817 12.4384 6.50212 12.6644C5.08616 12.5383 3.76856 11.8872 2.80824 10.839C1.84792 9.79085 1.31432 8.42144 1.31228 6.99988ZM6.78103 13.7811C6.77523 13.1489 6.7259 12.5177 6.63337 11.8922C6.63451 11.8828 6.63451 11.8732 6.63337 11.8638C6.46683 10.7653 6.17773 9.68887 5.7715 8.65472C5.77074 8.62979 5.76147 8.60586 5.74525 8.58691C5.34785 7.58655 4.85214 6.6281 4.2654 5.72566C5.50556 7.18952 6.39282 8.91874 6.85868 10.7799C6.86467 10.8041 6.87879 10.8256 6.89869 10.8408C6.91859 10.8559 6.94307 10.8637 6.96806 10.863C6.99334 10.8636 7.01806 10.8555 7.038 10.8399C7.05794 10.8244 7.07188 10.8024 7.07743 10.7777C7.21946 10.0928 7.44308 9.42745 7.74353 8.79582V8.78597C8.3604 7.52269 9.19384 6.70785 10.0196 5.98816C10.7951 5.30894 11.3223 4.72707 11.9599 3.54691C11.6163 4.53181 11.0474 5.42282 10.2985 6.14894C9.55368 6.87629 8.81868 7.68019 8.25212 8.79582C8.24457 8.80654 8.23867 8.81834 8.23462 8.83082C7.63634 10.0263 7.23165 11.5794 7.21853 13.7811H6.78103ZM8.42165 8.94457C8.79251 8.82173 9.17353 8.73205 9.56025 8.6766C10.2373 8.55629 10.9931 8.42176 11.6898 8.06629C11.4698 9.03328 10.9564 9.90869 10.2199 10.5728C9.48333 11.2369 8.55962 11.6572 7.57509 11.7763C7.70291 10.7929 7.98878 9.83671 8.42165 8.94457ZM7.47884 12.6633C7.49634 12.4347 7.51822 12.2127 7.54447 11.9994C8.61759 11.8817 9.6244 11.422 10.4162 10.6881C11.2079 9.95429 11.7427 8.98522 11.9413 7.9241C12.2097 7.76225 12.4557 7.56589 12.6731 7.34004C12.5889 8.7021 12.0186 9.98872 11.066 10.9658C10.1133 11.943 8.84162 12.5457 7.48212 12.6644L7.47884 12.6633ZM9.52525 8.46113C9.20399 8.5122 8.88563 8.5801 8.5715 8.66457C9.10634 7.69004 9.77462 6.96597 10.4506 6.30535C11.4982 5.2894 12.2035 3.97246 12.4685 2.53738C12.4739 2.51108 12.4694 2.48372 12.4559 2.46053C12.4423 2.43733 12.4208 2.41992 12.3952 2.4116C12.37 2.40344 12.3427 2.40471 12.3184 2.41517C12.294 2.42563 12.2743 2.44457 12.2629 2.46847C11.3879 4.32785 10.841 4.9841 9.8829 5.8241C9.11728 6.4891 8.35165 7.22957 7.749 8.31457C7.71837 6.65644 7.77306 5.3166 9.17087 4.01722C9.47822 3.73285 9.75821 3.49113 10.0295 3.2516C10.3007 3.01207 10.5392 2.8141 10.7688 2.59535C11.4682 1.96191 12.0123 1.17599 12.3592 0.298474C13.0012 0.923006 14.457 2.7441 13.4332 5.65129C12.6326 7.90879 10.9099 8.21504 9.52525 8.46113Z" fill="white" />
          </svg>

          <h2 className="text-[18px] font-bold text-white leading-[14px]">Functional Benefits</h2>
        </div>

        {notifications.length > 0 ? (
          <div className="bg-[#0C180C] border border-[#00C600] rounded-[12px] p-4 space-y-0">
            {notifications.map((notification: string, index: number) => {
              // Extract nutrient amount (e.g., "50 g of protein", "85 mg of Vitamin C")
              const nutrientMatch = notification.match(/(\d+\.?\d*\s*(?:g|mg)\s+of\s+[^,]+)/i);
              const nutrientPart = nutrientMatch ? nutrientMatch[0] : '';
              const descriptionPart = notification.replace(nutrientPart, '').replace(/^,\s*/, '').trim();

              return (
                <React.Fragment key={index}>
                  <div className="flex items-center gap-3 py-3">
                    <span className="text-[#8FFC86] font-bold text-[20px] leading-none tracking-normal" style={{ fontFamily: 'Quicksand' }}>{index + 1}</span>
                    <p className="text-white font-normal text-[12px] leading-none tracking-normal flex-1" style={{ fontFamily: 'Quicksand' }}>
                      This meal provides <span className="font-bold text-[#fff]">{nutrientPart}</span>{descriptionPart ? `, ${descriptionPart}` : ''}
                    </p>
                  </div>
                  {index < notifications.length - 1 && (
                    <div className="border-b border-dashed border-[#8FFC86]/30"></div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#0C180C] border border-[#00C600] rounded-[12px] p-4 space-y-0">
            <div className="flex items-start gap-3 py-3">
              <span className="text-[#8FFC86] font-bold text-[18px]" style={{ fontFamily: 'Quicksand' }}>1</span>
              <p className="text-white font-normal text-[14px] leading-relaxed flex-1" style={{ fontFamily: 'Quicksand' }}>
                This meal provides <span className="font-bold text-[#8FFC86]">50 g of protein</span>, which helps build muscles and repair tissues, ensuring your body stays strong and healthy.
              </p>
            </div>
            <div className="border-b border-dashed border-[#8FFC86]/30"></div>
            <div className="flex items-start gap-3 py-3">
              <span className="text-[#8FFC86] font-bold text-[18px]" style={{ fontFamily: 'Quicksand' }}>2</span>
              <p className="text-white font-normal text-[14px] leading-relaxed flex-1" style={{ fontFamily: 'Quicksand' }}>
                This meal includes <span className="font-bold text-[#8FFC86]">85 mg of Vitamin C</span>, which boosts immunity and helps protect your cells from damage.
              </p>
            </div>
            <div className="border-b border-dashed border-[#8FFC86]/30"></div>
            <div className="flex items-start gap-3 py-3">
              <span className="text-[#8FFC86] font-bold text-[18px]" style={{ fontFamily: 'Quicksand' }}>3</span>
              <p className="text-white font-normal text-[14px] leading-relaxed flex-1" style={{ fontFamily: 'Quicksand' }}>
                This meal provides <span className="font-bold text-[#8FFC86]">15 g of fiber</span>, which is essential for improving digestion and promoting gut health.
              </p>
            </div>
            <div className="border-b border-dashed border-[#8FFC86]/30"></div>
            <div className="flex items-start gap-3 py-3">
              <span className="text-[#8FFC86] font-bold text-[18px]" style={{ fontFamily: 'Quicksand' }}>4</span>
              <p className="text-white font-normal text-[14px] leading-relaxed flex-1" style={{ fontFamily: 'Quicksand' }}>
                This meal provides <span className="font-bold text-[#8FFC86]">15 g of fiber</span>, which is essential for improving digestion and promoting gut health.
              </p>
            </div>
            <div className="border-b border-dashed border-[#8FFC86]/30"></div>
            <div className="flex items-start gap-3 py-3">
              <span className="text-[#8FFC86] font-bold text-[18px]" style={{ fontFamily: 'Quicksand' }}>5</span>
              <p className="text-white font-normal text-[14px] leading-relaxed flex-1" style={{ fontFamily: 'Quicksand' }}>
                This meal provides <span className="font-bold text-[#8FFC86]">15 g of fiber</span>, which is essential for improving digestion and promoting gut health.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ViewNoInternet({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4 animate-fade-in text-center">
      <div className="w-full mb-12">
        <svg className="mx-auto" width="164" height="164" viewBox="0 0 164 164" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g clip-path="url(#clip0_132_8834)">
            <path d="M69.5098 68.5898C69.5098 68.5898 62.9088 71.0727 58.4447 75.5827C53.9806 80.0927 45.6838 112.47 43.9241 112.43C42.1644 112.389 23.5225 114.82 22.8649 116.888C22.2089 118.954 24.3097 129.104 24.3097 129.104L55.4254 129.839C55.4254 129.839 64.557 71.6615 69.5098 68.5914V68.5898Z" fill="#8FFC86" />
            <path d="M75.0021 74.7184C75.0021 74.7184 77.9607 84.0107 86.9676 84.6585C95.9712 85.3128 98.3443 68.0256 98.3443 68.0256C98.3443 68.0256 94.4115 64.1847 93.5489 59.5976C93.3357 58.4594 93.3111 57.218 93.3915 55.9994C93.6407 52.3045 94.8855 48.7966 94.8855 48.7966L81.7376 50.3054C81.7376 50.3054 81.7803 50.7744 82.0181 58.7005C82.0755 60.6078 81.6983 62.5234 81.0915 64.3372C79.1858 70.0526 75.0021 74.72 75.0021 74.72V74.7184Z" fill="#FFC7D2" />
            <path d="M81.0898 64.3372C82.0558 66.4774 83.0185 68.4389 83.4514 68.8078C84.4797 69.6803 88.4748 66.2757 91.2923 61.231C92.109 59.7665 92.8109 57.9051 93.3898 55.9994C93.6391 52.3045 94.8839 48.7966 94.8839 48.7966L81.736 50.3054C81.736 50.3054 81.7786 50.7744 82.0164 58.7005C82.0738 60.6078 81.6966 62.5234 81.0898 64.3372Z" fill="#F47382" />
            <path d="M69.0211 42.7597C69.7197 44.5096 70.4347 45.6051 70.4347 45.6051L85.8425 50.9843L91.4005 52.9261C91.4005 52.9261 96.7453 51.35 99.2102 45.6642C99.6431 44.6654 99.9908 43.5387 100.199 42.2694C100.301 41.656 100.371 41.0098 100.406 40.326C100.913 30.2285 94.2393 24.7788 86.0295 23.6275C77.8229 22.4778 70.3741 25.8054 68.2781 32.449C67.0416 36.3703 68.0174 40.2456 69.0227 42.7614L69.0211 42.7597Z" fill="#6565A5" />
            <path d="M85.8425 50.9843L91.4005 52.9261C91.4005 52.9261 96.7452 51.3501 99.2102 45.6642C99.6431 44.6654 99.9908 43.5387 100.199 42.2694C99.4004 42.0185 98.5837 41.8381 97.7866 41.7101C94.7986 41.2198 92.1368 41.4346 92.1368 41.4346C92.1368 41.4346 89.5752 43.8061 85.8557 50.9663C85.8524 50.9729 85.8507 50.9794 85.8442 50.986L85.8425 50.9843Z" fill="#6565A5" />
            <path d="M71.955 60.7571C74.4412 65.2327 76.6241 65.6214 78.9496 65.5869C81.2718 65.5541 82.9659 64.9801 83.7827 64.8161H83.7859C86.446 63.7321 89.1914 62.2249 90.3935 60.8555C92.2139 58.7908 93.9687 53.8133 94.1393 53.3131C94.1491 53.2853 94.1524 53.2738 94.1524 53.2738C94.1524 53.2738 99.5873 54.4579 100.578 51.619C101.562 48.7769 100.174 47.0877 98.5853 46.394C96.9863 45.7068 94.318 45.9266 94.0031 46.4629C93.6915 46.9893 93.457 49.6806 93.0454 49.815C92.6403 49.9561 92.1335 49.9905 91.9367 49.697C91.8564 49.5805 91.8761 48.303 91.9203 46.745C91.9892 46.0053 92.0023 45.1312 92.0056 44.3653C92.0548 43.1566 92.104 42.048 92.1352 41.433C92.1352 41.433 89.7424 42.2103 85.5539 41.1115C81.3653 40.0127 78.5084 38.4498 78.5084 38.4498C78.5084 38.4498 71.9205 39.9471 69.2162 38.6466C69.2162 38.6466 68.857 43.7962 69.0899 45.3674C69.3261 46.945 69.7213 48.0143 69.495 49.3755C69.4228 49.7986 69.3605 50.3611 69.3392 51.0483C69.3392 51.0483 69.3392 51.0532 69.3392 51.0647C69.3474 51.3747 69.5458 56.4226 71.955 60.7571Z" fill="#FFC7D2" />
            <path d="M96.737 52.4685C95.8531 52.5341 95.5562 52.1504 95.4595 51.9093C95.3135 51.5518 95.4463 51.1352 95.8006 50.8499L95.9023 50.7695C96.4615 50.3267 96.432 50.2349 96.3106 50.0692C96.2204 49.9462 96.1597 49.9233 96.1532 49.9249C96.1122 49.9282 96.0089 50.0118 95.9531 50.1201C95.8186 50.3775 95.7645 50.5727 95.7645 50.5743C95.6989 50.8105 95.4562 50.9499 95.2217 50.8859C94.9855 50.822 94.8461 50.5809 94.9084 50.3447C94.9166 50.3152 94.9888 50.0528 95.1675 49.7084C95.3184 49.4214 95.6481 49.0737 96.0876 49.0393C96.3336 49.0213 96.696 49.0934 97.0273 49.5428C97.7095 50.471 96.8305 51.1664 96.4533 51.4632L96.3598 51.537C96.3483 51.5469 96.3385 51.5551 96.3303 51.5633C96.3975 51.5813 96.5205 51.5961 96.7173 51.5764C97.1027 51.5387 98.0474 50.7892 98.3803 49.8183C98.6181 49.1246 98.4754 48.5227 97.9555 48.0307C97.5865 47.6797 97.2241 47.5321 96.8469 47.5846C95.9564 47.7027 95.2299 48.8573 95.2217 48.8687C95.0937 49.077 94.8215 49.1443 94.6116 49.0163C94.4033 48.8884 94.3361 48.6162 94.464 48.4063C94.5017 48.3439 95.4086 46.8794 96.7288 46.7039C97.3832 46.6187 97.9965 46.8466 98.564 47.3845C99.3364 48.116 99.5677 49.0819 99.2167 50.1053C98.7854 51.3599 97.5849 52.3816 96.7993 52.4571C96.778 52.4587 96.7567 52.4603 96.7354 52.462L96.737 52.4685Z" fill="#F47382" />
            <path d="M72.9763 48.8491C73.4912 48.7647 73.8077 48.0811 73.6833 47.3222C73.5589 46.5634 73.0407 46.0166 72.5258 46.101C72.011 46.1854 71.6945 46.869 71.8189 47.6279C71.9433 48.3867 72.4615 48.9335 72.9763 48.8491Z" fill="#1C1C7A" />
            <path d="M72.2893 47.7932C72.528 47.7542 72.6719 47.419 72.6107 47.0444C72.5495 46.6699 72.3064 46.3979 72.0677 46.4369C71.829 46.4759 71.6852 46.8111 71.7464 47.1857C71.8076 47.5602 72.0507 47.8322 72.2893 47.7932Z" fill="white" />
            <path d="M81.8504 48.2042C82.3652 48.1198 82.6817 47.4362 82.5573 46.6774C82.4329 45.9185 81.9147 45.3718 81.3998 45.4562C80.885 45.5406 80.5685 46.2242 80.6929 46.983C80.8173 47.7419 81.3355 48.2886 81.8504 48.2042Z" fill="#1C1C7A" />
            <path d="M81.1628 47.1464C81.4015 47.1074 81.5453 46.7721 81.4841 46.3976C81.4229 46.0231 81.1799 45.751 80.9412 45.79C80.7025 45.829 80.5586 46.1643 80.6198 46.5388C80.681 46.9134 80.9241 47.1854 81.1628 47.1464Z" fill="white" />
            <path d="M76.893 54.5071C76.2747 54.553 75.0398 54.5382 74.4429 53.7756C73.6229 52.7293 74.4117 51.9356 75.1743 51.168L75.3875 50.9516C75.9435 50.3841 75.6483 49.1771 75.4875 48.7605C75.399 48.5326 75.5121 48.2751 75.7417 48.1865C75.9697 48.098 76.2272 48.2111 76.3157 48.4391C76.3485 48.5211 77.0931 50.4792 76.0238 51.5715L75.8057 51.7912C74.9283 52.6752 74.8479 52.849 75.1431 53.2279C75.5253 53.715 76.7208 53.6526 77.1095 53.592C77.344 53.5526 77.5785 53.7199 77.6163 53.961C77.654 54.202 77.49 54.43 77.2473 54.4677C77.2013 54.4743 77.0734 54.494 76.8963 54.5071H76.893Z" fill="#F47382" />
            <path d="M83.184 43.0943C83.0971 43.1501 82.9905 43.1747 82.879 43.1583C81.7671 42.9877 80.729 43.9849 80.7191 43.9947C80.5469 44.1653 80.2632 44.162 80.0926 43.9881C79.9221 43.8127 79.9237 43.5339 80.0976 43.3617C80.1517 43.3075 81.4588 42.0415 83.0135 42.2809C83.2546 42.3186 83.4218 42.5449 83.3841 42.786C83.3644 42.9172 83.2874 43.0271 83.184 43.0927V43.0943Z" fill="#1C1C7A" />
            <path d="M70.5216 44.426C70.4609 44.4014 70.4035 44.3621 70.3576 44.3079C70.1985 44.1243 70.2133 43.8487 70.3953 43.6864C70.8742 43.26 72.1436 42.7401 73.5163 43.8291C73.7081 43.9816 73.7409 44.2604 73.5884 44.4523C73.4359 44.6441 73.1571 44.6753 72.9652 44.5244C71.8648 43.6536 71.0677 44.2784 70.9808 44.3522C70.8496 44.4637 70.6709 44.4867 70.5216 44.426Z" fill="#1C1C7A" />
            <path d="M81.2062 58.0396C81.4867 59.3713 80.4239 60.7243 78.8315 61.0589C77.9935 61.2344 77.1751 61.095 76.547 60.7276C75.9828 60.3963 75.5712 59.8846 75.4383 59.2516C75.3055 58.6202 75.4744 57.9855 75.8565 57.4591C76.2829 56.867 76.9767 56.4078 77.8147 56.2307C78.6708 56.0503 79.5039 56.2012 80.1353 56.5866C80.419 56.7572 80.6617 56.9769 80.8471 57.2344C81.0193 57.4722 81.1439 57.7412 81.2062 58.038V58.0396Z" fill="#C94B5D" />
            <path d="M80.137 56.5883C79.5203 56.7818 78.8528 56.9573 78.1526 57.1049C77.3522 57.2738 76.5782 57.3902 75.8566 57.4607C76.283 56.8687 76.9767 56.4095 77.8147 56.2324C78.6708 56.052 79.5039 56.2029 80.1353 56.5883H80.137Z" fill="white" />
            <path d="M81.2062 58.0397C81.4867 59.3714 80.424 60.7244 78.8315 61.0589C77.9935 61.2344 77.1751 61.095 76.547 60.7276C77.2391 59.1008 78.8135 57.7543 80.8471 57.2344C81.0193 57.4722 81.1439 57.7412 81.2062 58.038V58.0397Z" fill="#F47382" />
            <path d="M99.5628 40.9459C99.5628 40.9459 101.468 39.0845 101.852 35.2551C102.238 31.4241 99.3381 29.7447 99.3381 29.7447C99.3381 29.7447 100.063 25.0592 94.3607 22.8469C88.6568 20.6345 86.3345 20.7723 78.738 22.8944C71.1416 25.0166 68.78 20.341 67.9157 21.0347C67.053 21.7284 65.8739 24.9871 65.9608 26.837C66.0477 28.6869 67.1268 30.2794 67.1268 30.2794C67.1268 30.2794 65.1654 29.4331 64.3569 28.0982C63.5467 26.7632 63.4303 26.5123 63.1269 26.9206C62.8235 27.3273 62.2593 30.4729 63.8928 33.9808C65.5262 37.4888 67.5057 38.0037 67.5057 38.0037C67.5057 38.0037 65.5475 37.7184 65.682 37.8709C65.8165 38.0234 65.2835 41.6757 72.465 40.3161C79.6466 38.9566 95.3972 43.9717 99.5611 40.9459H99.5628Z" fill="#1C1C7A" />
            <path d="M54.0363 154.57C54.0363 155.267 54.466 155.91 55.1597 156.241C59.8747 158.493 68.3634 161.13 82.287 161.13C101.65 161.13 112.465 157.757 116.066 156.382C116.875 156.074 117.386 155.364 117.363 154.585C117.285 151.851 117.127 148.361 116.816 144.395C116.204 136.596 113.508 124.991 112.502 120.852C112.283 119.941 111.431 119.29 110.434 119.266C101.463 119.061 59.6829 118.744 56.7112 130.503C54.3611 139.81 54.0281 149.609 54.0363 154.567V154.57Z" fill="#121863" />
            <path d="M89.2717 155.544C89.257 155.544 89.2422 155.544 89.2258 155.539C80.8602 153.981 79.6449 153.055 77.2276 151.21C76.7192 150.821 76.1419 150.382 75.4351 149.89C75.3235 149.812 75.2957 149.658 75.3727 149.547C75.4498 149.435 75.604 149.407 75.7155 149.484C76.4322 149.983 77.0127 150.426 77.5261 150.818C79.8827 152.617 81.0652 153.519 89.316 155.056C89.4489 155.08 89.5374 155.208 89.5128 155.343C89.4915 155.461 89.3882 155.544 89.2717 155.544Z" fill="#355F9B" />
            <path d="M83.1004 160.922C82.9938 160.922 82.897 160.853 82.8642 160.745C82.6051 159.866 82.3641 159.118 82.1509 158.457C81.6392 156.868 81.2341 155.613 80.8585 153.535C80.8339 153.401 80.9225 153.273 81.057 153.25C81.1898 153.227 81.3194 153.314 81.3423 153.448C81.7113 155.493 82.1115 156.735 82.6183 158.306C82.8314 158.969 83.0742 159.72 83.3349 160.605C83.3727 160.735 83.2989 160.873 83.1693 160.91C83.1463 160.917 83.1234 160.92 83.0988 160.92L83.1004 160.922Z" fill="#355F9B" />
            <path d="M81.1012 160.851C81.0471 160.851 80.9914 160.833 80.9454 160.796L77.0734 157.642C76.9684 157.557 76.952 157.401 77.0373 157.296C77.1226 157.191 77.2784 157.174 77.3834 157.26L81.2554 160.413C81.3604 160.499 81.3768 160.654 81.2915 160.759C81.2423 160.818 81.1718 160.85 81.1012 160.85V160.851Z" fill="#355F9B" />
            <path d="M118.251 144.251C118.121 144.796 117.827 145.124 117.622 145.237C117.334 145.396 114.128 145.132 112.509 146.249C110.89 147.364 103.24 149.278 98.7526 148.481C94.2655 147.684 84.6584 150.527 76.0287 149.171C67.4007 147.817 52.6243 147.817 52.8064 145.983C52.8408 145.635 52.9441 144.764 53.0934 143.582C53.0983 143.539 53.1032 143.497 53.1098 143.451C53.1147 143.403 53.1212 143.352 53.1278 143.303C53.6395 139.198 54.6071 131.794 54.9728 128.984L55.619 116.409C56.4094 106.408 58.9236 90.8429 60.9473 80.9816C60.9473 80.9816 60.9479 80.9805 60.949 80.9783C62.3282 77.0292 66.6283 69.9362 68.6848 68.8062C70.7398 67.6763 76.7028 66.3102 76.7028 66.3102L79.8303 66.0281C79.8303 66.0281 78.0197 71.4253 83.8532 71.6812C89.6899 71.9386 95.958 64.0388 95.958 64.0388L99.6857 65.8477H99.6874C99.8989 65.974 113.588 68.7652 115.671 72.2814C117.48 75.3318 117.496 90.5395 116.94 96.3582C116.829 97.1832 116.717 98.0015 116.607 98.815C116.607 98.8182 116.606 98.8215 116.606 98.8248C116.384 100.455 116.168 102.051 115.966 103.581C115.061 110.385 114.405 115.91 114.654 117.614C115.333 122.26 116.24 131.005 116.52 134.098C116.574 134.706 116.606 135.095 116.606 135.193C116.606 135.193 116.963 136.783 117.353 138.578C117.355 138.583 117.357 138.59 117.358 138.598C117.801 140.643 118.278 142.951 118.31 143.487C118.324 143.779 118.3 144.031 118.246 144.254L118.251 144.251Z" fill="#8FFC86" />
            <path d="M88.9077 92.9946C81.7868 88.742 74.8906 84.0221 68.4109 78.966L68.7143 78.5773C75.1776 83.6203 82.0574 88.3271 89.1619 92.5698L88.9093 92.9929L88.9077 92.9946Z" fill="#2D26C4" />
            <path d="M69.2982 82.82C68.962 82.2592 68.7226 81.6573 68.5848 81.0292L69.0654 80.9242C69.1916 81.4998 69.413 82.0525 69.7214 82.5675L69.2999 82.82H69.2982Z" fill="#2D26C4" />
            <path d="M85.052 94.7641C80.5289 92.6206 76.26 90.0032 72.3633 86.9856L72.6651 86.5969C76.5322 89.5932 80.7716 92.191 85.2619 94.3197L85.0504 94.7641H85.052Z" fill="#2D26C4" />
            <path d="M61.8444 111.892L61.6788 111.428C63.1449 110.905 64.7095 110.667 66.3183 110.451C76.5601 109.068 87.1119 108.52 96.9912 108.135L97.0109 108.627C87.1447 109.012 76.6061 109.559 66.3856 110.938C64.8046 111.151 63.2679 111.386 61.8461 111.891L61.8444 111.892Z" fill="#2D26C4" />
            <path d="M64.1289 112.274H61.8788V112.766H64.1289V112.274Z" fill="#2D26C4" />
            <path d="M82.4215 112.184H68.2371V112.676H82.4215V112.184Z" fill="#2D26C4" />
            <path d="M97.2425 86.4789L96.7603 98.2295L97.2518 98.2497L97.7341 86.4991L97.2425 86.4789Z" fill="#2D26C4" />
            <path d="M96.2631 102.22C96.2582 101.708 96.3271 101.198 96.4681 100.704L96.9404 100.839C96.8125 101.288 96.7502 101.751 96.7535 102.215L96.2615 102.22H96.2631Z" fill="#2D26C4" />
            <path d="M84.2353 130.07L84.0681 129.608C94.7346 125.755 104.475 120.232 113.021 113.19L113.334 113.568C104.745 120.647 94.956 126.2 84.237 130.07H84.2353Z" fill="#2D26C4" />
            <path d="M111.041 118.264L110.613 118.021C111.113 117.142 111.687 116.286 112.315 115.481L112.704 115.782C112.089 116.571 111.53 117.406 111.041 118.264Z" fill="#2D26C4" />
            <path d="M104.671 126.916L104.302 126.592C106.157 124.484 107.933 122.274 109.578 120.02L109.975 120.31C108.322 122.575 106.538 124.799 104.671 126.916Z" fill="#2D26C4" />
            <path d="M90.6444 136.896L90.6231 136.404C97.7095 136.09 104.901 135.984 111.997 136.089L111.991 136.581C104.904 136.476 97.7227 136.582 90.6461 136.896H90.6444Z" fill="#2D26C4" />
            <path d="M89.0815 136.435H70.9595V136.927H89.0815V136.435Z" fill="#2D26C4" />
            <path d="M138.365 87.499C138.324 87.294 142.327 80.6028 142.754 78.4576C143.182 76.3125 144.033 73.4442 144.72 71.5319C145.407 69.6197 146.268 69.6623 146.649 70.5102C147.029 71.3581 147.092 74.8988 147.092 74.8988C147.092 74.8988 150.775 71.2564 150.857 70.9546C150.939 70.6529 150.58 64.8998 151.469 64.7226C152.358 64.5472 152.917 64.862 153.135 65.2442C153.353 65.6279 153.783 70.3019 153.783 70.3019L153.327 73.021C153.327 73.021 155.652 71.4942 155.708 71.0563C155.764 70.6184 155.757 66.6414 156.864 65.7821C157.973 64.9227 158.476 66.0314 158.516 66.9465C158.555 67.8616 158.493 72.9194 158.493 72.9194L156.438 75.4581C156.438 75.4581 159.059 75.0809 159.998 74.2543C160.938 73.4278 161.858 70.5463 162.87 70.6299C163.882 70.7136 164.48 72.2994 163.493 73.7738C162.506 75.2482 161.383 77.1046 160.507 77.7049C159.631 78.3051 157.209 79.709 157.592 79.8451C157.975 79.9828 162.816 78.597 163.252 79.3629C163.688 80.1288 162.881 80.7159 162.47 80.7963C162.058 80.8766 157.848 81.8541 157.424 82.2231C156.999 82.5921 155.315 84.8438 152.825 86.2608C150.335 87.6777 148.51 88.8684 147.638 89.4801C146.764 90.0918 144.738 92.4124 144.738 92.4124L138.363 87.494L138.365 87.499Z" fill="#FFC7D2" />
            <path d="M107.409 68.7308C107.409 68.7308 113.857 69.1556 116.691 73.554C119.525 77.9525 128.464 95.1479 128.464 95.1479C128.464 95.1479 138.204 81.7491 140.456 82.5396C142.708 83.3301 148.207 88.8487 148.34 90.0573C148.472 91.2677 134.211 111.561 130.734 114.2C127.257 116.839 125.024 117.083 122.762 116.201C120.501 115.318 116.55 111.041 114.816 108.971C113.083 106.902 100.616 91.881 98.8904 80.3945C97.1651 68.9079 105.837 68.1486 107.409 68.7308Z" fill="#8FFC86" />
            <path d="M146.796 75.1088C148.02 77.4458 148.509 80.1223 148.21 82.7414C148.174 83.0546 148.666 83.053 148.702 82.7414C149.012 80.037 148.484 77.2687 147.223 74.8595C147.075 74.5791 146.65 74.8267 146.798 75.1072L146.796 75.1088Z" fill="#F47382" />
            <path d="M149.604 73.0096C152.185 74.6135 154.424 76.7619 156.131 79.276C156.617 79.9911 157.06 80.734 157.458 81.5015C157.604 81.7819 158.029 81.5343 157.883 81.2539C156.454 78.5019 154.442 76.0534 152.02 74.1182C151.328 73.5655 150.604 73.0539 149.853 72.5865C149.584 72.4192 149.337 72.8439 149.606 73.0112L149.604 73.0096Z" fill="#F47382" />
            <path d="M153.206 73.0916C153.04 73.2851 152.874 73.477 152.71 73.6705C152.668 73.7214 152.638 73.7771 152.638 73.8444C152.638 73.905 152.664 73.9772 152.71 74.0182C152.756 74.0592 152.818 74.0936 152.884 74.0904C152.95 74.0871 153.015 74.0674 153.058 74.0182C153.224 73.8247 153.389 73.6328 153.553 73.4393C153.596 73.3884 153.625 73.3327 153.625 73.2654C153.625 73.2048 153.599 73.1326 153.553 73.0916C153.507 73.0506 153.445 73.0162 153.379 73.0194C153.314 73.0227 153.248 73.0424 153.206 73.0916Z" fill="#F47382" />
            <path d="M156.415 75.4089C155.992 75.7566 155.597 76.1354 155.234 76.5454C155.149 76.6422 155.133 76.7996 155.234 76.8931C155.328 76.9784 155.492 76.9964 155.582 76.8931C155.944 76.4831 156.34 76.1043 156.763 75.7566C156.863 75.6746 156.855 75.4925 156.763 75.4089C156.656 75.3121 156.522 75.322 156.415 75.4089Z" fill="#F47382" />
            <path d="M80.524 65.8542C80.524 65.8542 81.7851 70.8595 83.6236 70.948C85.462 71.0366 96.0236 62.9826 96.3729 63.1876C96.7223 63.3926 100.604 66.0756 100.604 66.0756C100.604 66.0756 87.3283 77.7458 86.5985 77.1915C85.8687 76.6372 83.4186 71.7943 83.4186 71.7943C83.4186 71.7943 79.5974 75.645 78.6626 75.3252C77.7294 75.0038 77.1981 66.2658 77.1981 66.2658C77.1981 66.2658 80.3141 65.7214 80.524 65.8558V65.8542Z" fill="white" />
            <path d="M60.8063 78.743C60.5357 79.7303 60.334 80.7372 60.1437 81.7425C59.8797 83.1398 59.6501 84.542 59.432 85.9459C59.1663 87.6613 58.9219 89.38 58.689 91.1004C58.4267 93.0307 58.179 94.9626 57.9396 96.8961C57.6887 98.9265 57.4492 100.96 57.2163 102.992C56.9818 105.049 56.7539 107.107 56.5357 109.165C56.3176 111.223 56.1208 113.112 55.9257 115.087C55.7485 116.87 55.5763 118.652 55.4123 120.437C55.2729 121.947 55.1401 123.459 55.0155 124.971C54.9236 126.101 54.8351 127.233 54.7645 128.364C54.7514 128.571 54.7399 128.776 54.7285 128.983C54.7104 129.299 55.2024 129.298 55.2205 128.983C55.2762 127.964 55.3517 126.946 55.432 125.929C55.5435 124.502 55.6665 123.075 55.7945 121.65C55.9486 119.927 56.1126 118.205 56.2799 116.481C56.4685 114.552 56.6637 112.624 56.867 110.697C57.0802 108.66 57.3016 106.625 57.5296 104.591C57.7608 102.534 57.9986 100.48 58.2463 98.4246C58.4939 96.3697 58.7284 94.5083 58.9875 92.5534C59.2221 90.7855 59.4664 89.0192 59.7288 87.2546C59.9502 85.7671 60.1847 84.2796 60.4504 82.7987C60.6489 81.6851 60.8604 80.5732 61.1277 79.4744C61.1769 79.2743 61.2278 79.0743 61.2819 78.8758C61.3655 78.5708 60.8916 78.4396 60.8079 78.7446L60.8063 78.743Z" fill="#2D26C4" />
            <path d="M103.755 80.055C103.333 84.0353 103.655 88.0877 104.67 91.9581C105.178 93.8917 105.86 95.7777 106.708 97.5882C107.6 99.4956 108.698 101.293 109.867 103.043C111.235 105.091 112.658 107.104 114.06 109.129C114.239 109.388 114.666 109.142 114.485 108.881C113.245 107.09 111.996 105.304 110.771 103.504C109.545 101.703 108.442 99.9794 107.497 98.0901C105.728 94.5493 104.617 90.674 104.227 86.7364C104.007 84.5158 104.012 82.2756 104.248 80.0566C104.281 79.7418 103.789 79.745 103.756 80.0566L103.755 80.055Z" fill="#2D26C4" />
            <path d="M127.843 95.0118C125.56 97.6292 123.489 100.43 121.665 103.386C121.148 104.224 120.652 105.073 120.174 105.934C120.02 106.211 120.445 106.459 120.599 106.182C122.269 103.171 124.182 100.294 126.324 97.5981C126.929 96.8371 127.551 96.0909 128.191 95.3578C128.397 95.12 128.051 94.7707 127.843 95.0102V95.0118Z" fill="#2D26C4" />
            <path d="M127.735 94.8527C126.6 95.4989 125.467 96.145 124.332 96.7896C124.056 96.947 124.304 97.3718 124.579 97.2143C125.714 96.5682 126.847 95.922 127.982 95.2775C128.258 95.12 128.01 94.6953 127.735 94.8527Z" fill="#2D26C4" />
            <path d="M152.271 132.076V160.646C152.271 161.466 151.037 162.132 149.515 162.132H45.3312C43.8093 162.132 42.576 161.466 42.576 160.646V132.076C42.576 131.256 43.8093 130.592 45.3312 130.592H149.515C151.037 130.592 152.271 131.256 152.271 132.076Z" fill="#BDCCF9" />
            <path d="M116.711 132.076V160.646C116.711 161.466 115.477 162.132 113.955 162.132H9.77436C8.25244 162.132 7.01752 161.466 7.01752 160.646V132.076C7.01752 131.256 8.25408 130.592 9.77436 130.592H113.955C115.477 130.592 116.711 131.256 116.711 132.076Z" fill="#D4DEFF" />
            <path d="M152.271 132.824V140.159H116.711V132.824C116.711 131.592 115.477 130.592 113.955 130.592H149.516C151.037 130.592 152.271 131.59 152.271 132.824Z" fill="#BDCCF9" />
            <path d="M116.711 132.824V140.159H7.01752V132.824C7.01752 131.592 8.25408 130.592 9.77436 130.592H113.955C115.477 130.592 116.711 131.59 116.711 132.824Z" fill="#BDCCF9" />
            <path d="M156.941 129.104H41.0541C40.0831 129.104 39.296 129.891 39.296 130.862V134.149C39.296 135.12 40.0831 135.907 41.0541 135.907H156.941C157.912 135.907 158.7 135.12 158.7 134.149V130.862C158.7 129.891 157.912 129.104 156.941 129.104Z" fill="#D4DEFF" />
            <path d="M118.234 129.104H2.34683C1.37586 129.104 0.588745 129.891 0.588745 130.862V134.149C0.588745 135.12 1.37586 135.907 2.34683 135.907H118.234C119.205 135.907 119.992 135.12 119.992 134.149V130.862C119.992 129.891 119.205 129.104 118.234 129.104Z" fill="#E7ECFF" />
            <path d="M108.224 124.51H60.9473C60.1611 124.51 59.5238 125.148 59.5238 125.934V127.679C59.5238 128.465 60.1611 129.102 60.9473 129.102H108.224C109.01 129.102 109.647 128.465 109.647 127.679V125.934C109.647 125.148 109.01 124.51 108.224 124.51Z" fill="#1C1C7A" />
            <path d="M81.3965 129.104H22.6009C20.7526 129.104 19.1109 127.92 18.5287 126.165L17.8613 124.153L6.03031 88.5666C5.10535 85.7868 7.17667 82.9184 10.1057 82.9184H70.7152C72.634 82.9184 74.3199 84.191 74.8447 86.0377L85.526 123.636C85.5752 123.809 85.6129 123.981 85.6392 124.153C86.0426 126.713 84.0664 129.104 81.3965 129.104Z" fill="#1C1C7A" />
            <path d="M41.9315 107.387C40.4818 107.65 38.9795 106.054 38.5728 103.819C38.1661 101.585 39.0123 99.5611 40.4621 99.2954C41.9119 99.033 43.4174 100.632 43.8224 102.864C44.2292 105.098 43.3813 107.121 41.9315 107.387Z" fill="#3C4DA5" />
            <path d="M81.3965 129.104H22.6009C20.7526 129.104 19.1109 127.92 18.5287 126.165L17.8613 124.153H85.6392C86.0426 126.713 84.0664 129.104 81.3965 129.104Z" fill="#3C4DA5" />
            <path d="M34.6236 74.8267C36.9016 74.8267 38.7482 72.98 38.7482 70.7021C38.7482 68.4241 36.9016 66.5775 34.6236 66.5775C32.3457 66.5775 30.499 68.4241 30.499 70.7021C30.499 72.98 32.3457 74.8267 34.6236 74.8267Z" fill="#BAC4FF" />
            <path d="M34.6237 59.7042C31.0796 59.7042 27.7324 61.4278 25.6709 64.3158C25.0821 65.1391 25.274 66.2838 26.0973 66.8726C26.4204 67.1038 26.7927 67.2137 27.1617 67.2137C27.734 67.2137 28.2966 66.9464 28.6541 66.4462C30.03 64.5192 32.2621 63.3696 34.6253 63.3696C36.9886 63.3696 39.2206 64.5192 40.5966 66.4462C41.1853 67.2695 42.33 67.4614 43.1533 66.8726C43.9766 66.2838 44.1685 65.1391 43.5797 64.3158C41.5166 61.4278 38.171 59.7042 34.627 59.7042H34.6237Z" fill="#BAC4FF" />
            <path d="M34.6237 52.8309C29.561 52.8309 24.7164 54.9924 21.3282 58.7612C20.6509 59.5139 20.7132 60.6734 21.4659 61.3491C21.8153 61.664 22.2548 61.8181 22.691 61.8181C23.1929 61.8181 23.6931 61.6131 24.0555 61.2097C26.7484 58.2134 30.5991 56.4947 34.6237 56.4947C38.6482 56.4947 42.4989 58.2134 45.1918 61.2097C45.8691 61.9624 47.027 62.0248 47.7797 61.3474C48.5325 60.6701 48.5948 59.5123 47.9175 58.7595C44.5309 54.9908 39.6847 52.8293 34.622 52.8293L34.6237 52.8309Z" fill="#BAC4FF" />
            <path d="M52.2815 53.3705C47.5895 48.5916 41.3181 45.9594 34.6237 45.9594C27.9292 45.9594 21.6578 48.5916 16.9658 53.3722C16.2573 54.0954 16.2671 55.2549 16.9904 55.9634C17.3479 56.3143 17.8104 56.4882 18.2745 56.4882C18.7485 56.4882 19.2241 56.3045 19.5832 55.9388C23.5799 51.8666 28.9214 49.6248 34.6253 49.6248C40.3292 49.6248 45.6691 51.8666 49.6657 55.9388C50.3742 56.662 51.5353 56.6718 52.2569 55.9634C52.9785 55.2549 52.99 54.0938 52.2815 53.3722V53.3705Z" fill="#BAC4FF" />
            <path d="M44.3538 57.482C47.7857 57.482 50.5678 54.6999 50.5678 51.268C50.5678 47.8362 47.7857 45.0541 44.3538 45.0541C40.9219 45.0541 38.1398 47.8362 38.1398 51.268C38.1398 54.6999 40.9219 57.482 44.3538 57.482Z" fill="#FF685D" />
            <path d="M45.7281 51.4009C45.6543 51.3271 45.6543 51.2073 45.7281 51.1335L47.3861 49.4755C47.4599 49.4017 47.4599 49.282 47.3861 49.2082L46.4136 48.2356C46.3398 48.1618 46.2201 48.1618 46.1463 48.2356L44.4882 49.8937C44.4144 49.9675 44.2947 49.9675 44.2209 49.8937L42.5629 48.2356C42.4891 48.1618 42.3694 48.1618 42.2956 48.2356L41.3231 49.2082C41.2493 49.282 41.2493 49.4017 41.3231 49.4755L42.9811 51.1335C43.0549 51.2073 43.0549 51.3271 42.9811 51.4009L41.3231 53.0589C41.2493 53.1327 41.2493 53.2524 41.3231 53.3262L42.2956 54.2987C42.3694 54.3725 42.4891 54.3725 42.5629 54.2987L44.2209 52.6407C44.2947 52.5669 44.4144 52.5669 44.4882 52.6407L46.1463 54.2987C46.2201 54.3725 46.3398 54.3725 46.4136 54.2987L47.3861 53.3262C47.4599 53.2524 47.4599 53.1327 47.3861 53.0589L45.7281 51.4009Z" fill="white" />
            <path d="M107.527 28.6541V35.9308C107.527 37.3198 108.653 38.4482 110.044 38.4482H126.198C131.607 38.4482 135.992 34.0644 135.992 28.6541C135.992 25.9497 134.897 23.5012 133.124 21.73C131.351 19.9572 128.902 18.8616 126.2 18.8616H117.321C111.912 18.8616 107.528 23.2454 107.528 28.6541H107.527Z" fill="#FF685D" />
            <path d="M117.198 32.3113C117.198 31.9915 117.314 31.7275 117.545 31.5225C117.777 31.3175 118.067 31.2142 118.413 31.2142C118.759 31.2142 119.049 31.3175 119.28 31.5225C119.512 31.7275 119.628 31.9915 119.628 32.3113C119.628 32.6311 119.512 32.8952 119.28 33.1002C119.049 33.3052 118.759 33.4085 118.413 33.4085C118.067 33.4085 117.777 33.3052 117.545 33.1002C117.314 32.8952 117.198 32.6311 117.198 32.3113ZM119.315 30.2974H117.542L117.263 23.8342H119.595L119.317 30.2974H119.315Z" fill="white" />
            <path d="M122.434 30.299C122.434 29.666 122.506 29.1674 122.649 28.8017C122.792 28.436 123.023 28.1195 123.344 27.8505C123.664 27.5815 123.908 27.3355 124.076 27.1125C124.243 26.8895 124.325 26.6435 124.325 26.3745C124.325 25.7201 124.043 25.3938 123.48 25.3938C123.221 25.3938 123.011 25.4889 122.851 25.6791C122.69 25.8694 122.606 26.1269 122.598 26.4516H120.402C120.41 25.5857 120.684 24.9116 121.221 24.4278C121.757 23.9457 122.511 23.7029 123.48 23.7029C124.45 23.7029 125.194 23.926 125.724 24.3721C126.254 24.8181 126.519 25.4528 126.519 26.2761C126.519 26.6353 126.447 26.9633 126.305 27.2568C126.162 27.552 125.932 27.8521 125.616 28.1605L124.87 28.8558C124.658 29.0592 124.51 29.2691 124.428 29.4823C124.346 29.6955 124.3 29.9677 124.292 30.2974H122.434V30.299ZM122.168 32.2736C122.168 31.9538 122.285 31.6897 122.516 31.4847C122.747 31.2797 123.038 31.1764 123.384 31.1764C123.73 31.1764 124.02 31.2797 124.251 31.4847C124.482 31.6897 124.599 31.9538 124.599 32.2736C124.599 32.5934 124.482 32.8574 124.251 33.0624C124.02 33.2674 123.73 33.3707 123.384 33.3707C123.038 33.3707 122.747 33.2674 122.516 33.0624C122.285 32.8574 122.168 32.5934 122.168 32.2736Z" fill="white" />
            <path d="M120.056 65.2556C119.09 65.2556 118.224 64.7554 117.741 63.919C117.257 63.0826 117.257 62.0822 117.741 61.2458L126.37 46.2972C126.854 45.4608 127.718 44.9606 128.686 44.9606C129.653 44.9606 130.518 45.4608 131.002 46.2972L139.631 61.2458C140.115 62.0822 140.115 63.0826 139.631 63.919C139.147 64.7554 138.283 65.2556 137.316 65.2556H120.055H120.056Z" fill="#D4DEFF" />
            <path d="M127.635 59.8666C127.635 59.5894 127.735 59.3631 127.935 59.1843C128.135 59.0072 128.384 58.9186 128.684 58.9186C128.984 58.9186 129.234 59.0072 129.434 59.1843C129.634 59.3614 129.734 59.5894 129.734 59.8666C129.734 60.1437 129.634 60.37 129.434 60.5488C129.234 60.7259 128.984 60.8145 128.684 60.8145C128.384 60.8145 128.135 60.7259 127.935 60.5488C127.735 60.3717 127.635 60.1437 127.635 59.8666ZM129.463 58.1282H127.931L127.69 52.5456H129.704L129.463 58.1282Z" fill="white" />
            <path d="M106.889 55.7698C106.4 55.7698 105.964 55.5172 105.719 55.0941C105.475 54.671 105.475 54.1659 105.719 53.7428L110.08 46.1889C110.324 45.7658 110.762 45.5132 111.249 45.5132C111.736 45.5132 112.174 45.7658 112.419 46.1889L116.78 53.7428C117.024 54.1659 117.024 54.671 116.78 55.0941C116.535 55.5172 116.097 55.7698 115.61 55.7698H106.887H106.889Z" fill="#D4DEFF" />
            <path d="M110.72 53.0458C110.72 52.9064 110.771 52.7916 110.871 52.7014C110.972 52.6112 111.099 52.5669 111.249 52.5669C111.4 52.5669 111.527 52.6112 111.628 52.7014C111.73 52.7916 111.779 52.9064 111.779 53.0458C111.779 53.1852 111.728 53.3 111.628 53.3902C111.527 53.4804 111.4 53.5247 111.249 53.5247C111.099 53.5247 110.972 53.4804 110.871 53.3902C110.769 53.3 110.72 53.1852 110.72 53.0458ZM111.645 52.1667H110.871L110.749 49.3459H111.768L111.646 52.1667H111.645Z" fill="white" />
            <path d="M123.274 78.6773C122.785 78.6773 122.349 78.4248 122.105 78.0017C121.86 77.5785 121.86 77.0734 122.105 76.6503L126.465 69.0965C126.71 68.6733 127.148 68.4208 127.635 68.4208C128.122 68.4208 128.56 68.6733 128.804 69.0965L133.165 76.6503C133.409 77.0734 133.409 77.5785 133.165 78.0017C132.92 78.4248 132.482 78.6773 131.995 78.6773H123.272H123.274Z" fill="#D4DEFF" />
            <path d="M127.103 75.9533C127.103 75.8139 127.154 75.6991 127.254 75.6089C127.356 75.5187 127.482 75.4744 127.633 75.4744C127.784 75.4744 127.91 75.5187 128.012 75.6089C128.114 75.6991 128.163 75.8139 128.163 75.9533C128.163 76.0927 128.112 76.2075 128.012 76.2977C127.91 76.3879 127.784 76.4322 127.633 76.4322C127.482 76.4322 127.356 76.3879 127.254 76.2977C127.152 76.2075 127.103 76.0927 127.103 75.9533ZM128.028 75.0743H127.254L127.133 72.2535H128.151L128.03 75.0743H128.028Z" fill="white" />
            <path d="M54.3775 65.9427C53.8888 65.9427 53.4525 65.6902 53.2082 65.267C52.9638 64.8439 52.9638 64.3388 53.2082 63.9157L57.5689 56.3618C57.8133 55.9387 58.2512 55.6862 58.7383 55.6862C59.2253 55.6862 59.6632 55.9387 59.9076 56.3618L64.2683 63.9157C64.5127 64.3388 64.5127 64.8439 64.2683 65.267C64.024 65.6902 63.5861 65.9427 63.099 65.9427H54.3759H54.3775Z" fill="#D4DEFF" />
            <path d="M58.2086 63.2187C58.2086 63.0793 58.2594 62.9645 58.3594 62.8743C58.4611 62.7841 58.5874 62.7398 58.7383 62.7398C58.8892 62.7398 59.0154 62.7841 59.1171 62.8743C59.2188 62.9645 59.268 63.0793 59.268 63.2187C59.268 63.3581 59.2172 63.4729 59.1171 63.5631C59.0154 63.6533 58.8892 63.6976 58.7383 63.6976C58.5874 63.6976 58.4611 63.6533 58.3594 63.5631C58.2578 63.4729 58.2086 63.3581 58.2086 63.2187ZM59.1335 62.3397H58.3594L58.2381 59.5189H59.2565L59.1352 62.3397H59.1335Z" fill="white" />
            <path d="M58.5907 29.0805L45.4165 36.3769L42.7532 27.8439L58.5907 29.0805Z" fill="#BAC4FF" />
            <path d="M58.3939 27.2699L45.4231 21.3758L47.5633 16.1868L58.3939 27.2699Z" fill="#BAC4FF" />
            <path d="M60.0667 26.5204L59.1614 18.0449L54.9056 19.2175L60.0667 26.5204Z" fill="#BAC4FF" />
          </g>
          <defs>
            <clipPath id="clip0_132_8834">
              <rect width="164" height="164" fill="white" />
            </clipPath>
          </defs>
        </svg>

      </div>
      <h2 className="text-2xl font-bold text-white mb-2">Opps!..</h2>
      <p className="text-zinc-500 text-[14px] font-medium leading-relaxed w-[240px] mb-10">
        Something wrong with your connection, Please try again.
      </p>
      <button
        onClick={onRetry}
        className="px-12 py-3 bg-[#8FFC86] text-black rounded-xl font-bold text-[15px] active:scale-95 transition-all shadow-[0_8px_30px_rgba(143,252,134,0.3)]"
      >
        Retry
      </button>
    </div>
  );
}

function ViewProfile({ user, userName, onBack, onNavigate, onLogout, onSaveName }: any) {
  const [editingName, setEditingName] = useState(userName);
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => { setEditingName(userName); }, [userName]);
  const showSave = editingName !== userName && editingName.trim().length > 0;
  const handleSaveName = async () => {
    const userId = getUserId();
    if (!userId) return;
    setIsSaving(true);
    try {
      const nameValue = editingName.trim();
      if (!nameValue) return;
      await apiService.updateUserPersonalization({
        user_id: userId,
        name: nameValue
      });
      // Update local state and refresh user data from API
      await onSaveName(nameValue);
    } catch (err) {
      console.error('Failed to save name', err);
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <div className="min-h-screen bg-black flex flex-col animate-fade-in pb-10">
      <header className="p-4 flex items-center justify-between sticky top-0 bg-black z-50 h-[56px]">
        <button onClick={onBack} className="text-2xl font-bold text-white">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 21L10 14L17 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="text-lg font-black text-white absolute left-1/2 -translate-x-1/2">Profile</h1>
      </header>
      <div className="p-6 space-y-4 flex-1">
        <div className="bg-[#222328] px-[13px] py-[12px] rounded-[12px]">
          <span className="text-[#CDCDCD] font-medium text-[16px] leading-none tracking-normal">{user.phoneOrEmail || "No Contact Info"}</span>
        </div>
        <div className={`bg-[#222328] px-[13px] py-[12px] rounded-[12px] border transition-all flex items-center justify-between ${showSave ? 'bg-[#0C180C] border-[#8FFC86]/60' : 'border-zinc-800/50'}`}>
          <input type="text" className="bg-transparent text-[#CDCDCD] font-medium text-[16px] leading-none tracking-normal outline-none flex-1 capitalize" placeholder="Enter Your Name" value={editingName} onChange={e => setEditingName(e.target.value)} />
          {showSave ? (
            <button onClick={handleSaveName} disabled={isSaving} className="text-[#8FFC86] font-black text-[14px] tracking-normal underline active:scale-95 transition-all">{isSaving ? '...' : 'Save'}</button>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#8FFC86] opacity-60">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          )}
        </div>
        <div className="space-y-4">
          <button onClick={() => onNavigate(AppView.ONBOARDING_PERSONAL)} className="w-full bg-[#222328] px-[13px] py-[12px] rounded-[12px] border border-zinc-800/50 flex items-center justify-between group active:scale-[0.98] transition-all">
            <span className="text-[#CDCDCD] font-medium text-[16px] leading-none tracking-normal">Personalisation</span>
            <span className="text-[#CDCDCD] scale-[2] group-hover:text-white transition-colors">›</span>
          </button>
          <button onClick={() => onNavigate(AppView.ONBOARDING_AVOID)} className="w-full bg-[#222328] px-[13px] py-[12px] rounded-[12px] border border-zinc-800/50 flex items-center justify-between group active:scale-[0.98] transition-all">
            <span className="text-[#CDCDCD] font-medium text-[16px] leading-none tracking-normal">Preference</span>
            <span className="text-[#CDCDCD] scale-[2] group-hover:text-white transition-colors">›</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ViewCustomize({ item, editingUid, onBack, onConfirm }: any) {
  const rawVariants = item.variants || item.dish_variants || {};
  const variants = Array.isArray(rawVariants)
    ? { normal: rawVariants.reduce((acc: any, v: any) => { acc[v.variant_name || v.name || 'Option'] = v; return acc; }, {}) }
    : rawVariants;

  const normalVarGroup = variants.normal || {};
  const normalSizes = Object.keys(normalVarGroup);
  const [sizeKey, setSizeKey] = useState(item.selectedSize || item.selectedSizeKey || normalSizes[0] || 'regular');
  const otherVariantCats = Object.keys(variants).filter(k => k !== 'normal');
  const [variantStates, setVariantStates] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    otherVariantCats.forEach(cat => { initial[cat] = (item.variantSelections && item.variantSelections[cat]) || Object.keys(variants[cat])[0]; });
    return initial;
  });

  const [dishType, setDishType] = useState(item.selectedDishType || (item.dish_type && item.dish_type[0]) || 'normal');
  const [extras, setExtras] = useState<string[]>(item.extras || []);

  // Prevent body scrolling when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  const currentNormalVar = normalVarGroup[sizeKey];
  const currentMacros = useMemo(() => {
    let p = 0, c = 0, f = 0, kcal = 0, fiber = 0;

    const getMacros = (v: any) => {
      if (!v || !v.calculate_nutrients) return null;
      const cn = v.calculate_nutrients;
      const ms = cn.macro_nutrients || [];
      return {
        kcal: cn.kcal || cn.energy || ms.find((m: any) => m.name === 'energy')?.value || 0,
        p: ms.find((m: any) => m.name === 'proteins')?.value || 0,
        c: ms.find((m: any) => m.name === 'carbs')?.value || 0,
        f: ms.find((m: any) => m.name === 'fats')?.value || 0,
        fiber: cn.fiber || ms.find((m: any) => m.name === 'fibers')?.value || ms.find((m: any) => m.name === 'fiber')?.value || 0
      };
    };

    // 1. Base Size Macros
    const sizeMacros = getMacros(currentNormalVar);
    if (sizeMacros) {
      kcal += sizeMacros.kcal;
      p += sizeMacros.p;
      c += sizeMacros.c;
      f += sizeMacros.f;
      fiber += sizeMacros.fiber;
    } else {
      // Fallback to item base macros if variant data is missing
      kcal += item.kcal || 0;
      p += item.protein || 0;
      c += item.carb || 0;
      f += item.fat || 0;
      fiber += item.fiber || 0;
    }

    // 2. Add other selected variants
    otherVariantCats.forEach(cat => {
      const selectedKey = variantStates[cat];
      const v = variants[cat][selectedKey];
      const vMacros = getMacros(v);
      if (vMacros) {
        kcal += vMacros.kcal;
        p += vMacros.p;
        c += vMacros.c;
        f += vMacros.f;
        fiber += vMacros.fiber;
      }
    });

    // 3. Add-ons
    if (item.addons) {
      extras.forEach(extraName => {
        const addon = item.addons.find((a: any) => a.name === extraName);
        const aMacros = getMacros(addon);
        if (aMacros) {
          kcal += aMacros.kcal;
          p += aMacros.p;
          c += aMacros.c;
          f += aMacros.f;
          fiber += aMacros.fiber;
        } else if (addon) {
          // Hard fallback for add-ons if no dynamic data (as seen in some mocks)
          kcal += addon.kcal || 0;
          p += addon.protein || 0;
          c += addon.carb || 0;
          f += addon.fat || 0;
        }
      });
    }

    return {
      kcal: Math.round(kcal),
      protein: Math.round(p),
      carb: Math.round(c),
      fat: Math.round(f),
      fiber: Math.round(fiber)
    };
  }, [currentNormalVar, variantStates, extras, item, variants, otherVariantCats]);

  const toggleExtra = (label: string) => {
    if (extras.includes(label)) setExtras(extras.filter(e => e !== label));
    else if (extras.length < 8) setExtras([...extras, label]);
  };

  const totalGrams = currentMacros.protein + currentMacros.carb + currentMacros.fat + currentMacros.fiber;
  const circ = 264;
  const pRatio = totalGrams > 0 ? currentMacros.protein / totalGrams : 0;
  const cRatio = totalGrams > 0 ? currentMacros.carb / totalGrams : 0;
  const fRatio = totalGrams > 0 ? currentMacros.fat / totalGrams : 0;
  const fiRatio = totalGrams > 0 ? currentMacros.fiber / totalGrams : 0;

  return (
    <div
      className="fixed inset-0 z-[4000] flex flex-col justify-end animate-fade-in"
      onClick={onBack}
      onTouchMove={(e) => e.preventDefault()}
      onWheel={(e) => e.preventDefault()}
      style={{
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        pointerEvents: 'auto'
      }}
    >
      <div
        className="bg-[#222328] rounded-t-[24px] flex flex-col max-h-[75vh] w-full animate-slide-up overflow-hidden shadow-[0_-10px_40px_rgba(0,0,0,0.8)]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header with Close Button and Drag Handle */}
        <div className="flex items-center justify-between px-6 pt-4 pb-2">
          <div className="self-center w-[38px] h-[2px] bg-[#7C7C7C] rounded-[100px]"></div>
          <button
            onClick={onBack}
            className="absolute right-6 top-4 w-8 h-8 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/50 transition-colors"
            aria-label="Close"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M15 5L5 15M5 5L15 15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col w-full gap-4 pb-4 px-6">
          {/* Title Section */}
          <div className="flex items-center gap-3 w-full">
            <h1 className="text-white text-[18px] font-bold" style={{ fontFamily: 'Quicksand' }}>
              {item.name}
            </h1>
          </div>

          {/* Macro Summary Section */}
          <div className="flex items-center gap-4 w-full">
            <div className="relative w-[67px] h-[67px] flex-shrink-0 flex items-center justify-center">
              <svg width="67" height="67" viewBox="0 0 67 67" fill="none">
                <path d="M33.5 0C37.8993 5.24609e-08 42.2555 0.866503 46.3199 2.55004C50.3843 4.23357 54.0773 6.70116 57.1881 9.81192C60.2988 12.9227 62.7664 16.6157 64.45 20.6801C66.1335 24.7445 67 29.1007 67 33.5L59.63 33.5C59.63 30.0686 58.9541 26.6707 57.641 23.5005C56.3278 20.3302 54.4031 17.4497 51.9767 15.0233C49.5503 12.5969 46.6698 10.6722 43.4995 9.35903C40.3293 8.04587 36.9314 7.37 33.5 7.37V0Z" fill="#FEFFC4" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M67 33.5C67 41.649 64.0297 49.5186 58.6452 55.6353C53.2607 61.7519 45.8313 65.6962 37.7481 66.7296C29.6649 67.7629 21.4821 65.8145 14.7321 61.2491C7.98198 56.6838 3.12743 49.8145 1.07739 41.9276L8.21036 40.0735C9.8094 46.2253 13.5959 51.5833 18.861 55.1443C24.1261 58.7053 30.5086 60.2251 36.8135 59.4191C43.1184 58.613 48.9133 55.5365 53.1132 50.7655C57.3131 45.9945 59.63 39.8562 59.63 33.5H67Z" fill="#AED2FF" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M1.50139 43.4166C0.134026 39.0044 -0.306098 34.3572 0.208669 29.7667C0.723436 25.1763 2.18197 20.7419 4.49264 16.7422L10.8743 20.4289C9.07194 23.5487 7.93428 27.0075 7.53276 30.588C7.13124 34.1686 7.47454 37.7935 8.54109 41.2349L1.50139 43.4166Z" fill="#BCA2FF" stroke="#2F2F37" strokeWidth="0.8" />
                <path d="M4.33889 17.0112C7.27377 11.8208 11.5409 7.50768 16.6996 4.51732C21.8583 1.52696 27.7217 -0.0323096 33.6844 0.000507362L33.6438 7.3704C28.9929 7.3448 24.4195 8.56103 20.3957 10.8935C16.3719 13.226 13.0435 16.5902 10.7543 20.6388L4.33889 17.0112Z" fill="#FFABF4" stroke="#2F2F37" strokeWidth="0.8" />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-white text-[16px] font-medium leading-none" style={{ fontFamily: 'Lexend' }}>{currentMacros.kcal}</span>
                <span className="text-[#CCCCCC] text-[12px]" style={{ fontFamily: 'Lexend' }}>Kcal</span>
              </div>
            </div>

            <div className="flex flex-1 justify-between items-center pr-2">
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#FEFFC4]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold leading-none tracking-normal">{currentMacros.protein}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium leading-none tracking-normal">Protein</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#AED2FF]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold leading-none tracking-normal">{currentMacros.carb}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium leading-none tracking-normal">Carb</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#BCA2FF]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold leading-none tracking-normal">{currentMacros.fat}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium leading-none tracking-normal">Fat</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#FFABF4]"></div>
                  <div className="flex items-baseline">
                    <span className="text-[#CCC] text-[16px] font-bold leading-none tracking-normal">{currentMacros.fiber}</span>
                    <span className="text-[#CCC] text-[12px] font-medium ml-0.5">g</span>
                  </div>
                </div>
                <span className="text-[#CCC] text-[14px] font-medium leading-none tracking-normal">Fiber</span>
              </div>
            </div>
          </div>

          {/* Size Selection */}
          <div className="flex flex-col gap-3">
            <div className="w-full p-3 rounded-[12px] bg-[#2F2F39] flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-white text-[16px] font-bold">Size</span>
                <div className="flex items-center gap-1">
                  <span className="text-[#CCC] text-[12px] font-bold">Required</span>
                  <div className="w-0.5 h-0.5 rounded-full bg-[#D9D9D9]"></div>
                  <span className="text-[#CCC] text-[12px] font-bold">Select any 1 option</span>
                </div>
              </div>
              <div className="h-[0.3px] bg-[#4D5055] w-full"></div>
              <div className="flex flex-col gap-3">
                {normalSizes.map((key, index) => {
                  const s = normalVarGroup[key];
                  const isSelected = sizeKey === key;
                  const servingSize = normalVarGroup[key].serving?.size;
                  const roundedSize = servingSize ? Math.round(parseFloat(servingSize)) : 0;
                  return (
                    <div key={key} className={`flex flex-col gap-1.5 ${!isSelected ? 'opacity-60' : ''}`}>
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2">
                          <span className="text-white text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>{key}</span>
                          {index === 0 && (
                            <div className="flex h-[24px] px-1.5 py-0.5 justify-center items-center gap-1.5 rounded-[4px] border border-[#83B4D6] bg-[#303A40]">
                              <span className="text-white text-[8px] font-bold" style={{ fontFamily: 'Quicksand' }}>Best Match</span>
                              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                <path d="M5.48277 0.518481L6.61064 2.80384C6.68907 2.96279 6.84072 3.07292 7.01615 3.09837L9.53826 3.46487C9.98006 3.52912 10.1563 4.07188 9.83676 4.38331L8.01177 6.1622C7.88494 6.2859 7.82695 6.46425 7.85699 6.63884L8.28773 9.15073C8.36325 9.59065 7.90142 9.92607 7.50634 9.71852L5.25061 8.53267C5.09374 8.45027 4.90622 8.45027 4.74935 8.53267L2.49362 9.71852C2.09854 9.92628 1.63671 9.59065 1.71222 9.15073L2.14297 6.63884C2.17301 6.46425 2.11502 6.2859 1.98819 6.1622L0.163202 4.38331C-0.156364 4.07167 0.0198979 3.52891 0.4617 3.46487L2.98381 3.09837C3.15924 3.07292 3.31089 2.96279 3.38932 2.80384L4.51719 0.518481C4.71452 0.118189 5.28523 0.118189 5.48277 0.518481Z" fill="url(#starGrad)" />
                                <defs><linearGradient id="starGrad" x1="5" y1="0.2" x2="5" y2="9.8" gradientUnits="userSpaceOnUse"><stop stopColor="#E6CD3D" /><stop offset="1" stopColor="#ED9915" /></linearGradient></defs>
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-white text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>₹{normalVarGroup[key].price}</span>
                          <div
                            onClick={() => setSizeKey(key)}
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center cursor-pointer ${isSelected ? 'border-[#8FFC86]' : 'border-[#8FFC86]'}`}
                          >
                            {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-[#8FFC86]"></div>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>{roundedSize}g</span>
                        <div className="w-[3px] h-[3px] rounded-full bg-[#D9D9D9]"></div>
                        <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>1 serve</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Other Variant Categories */}
            {otherVariantCats.map(cat => (
              <div key={cat} className="w-full p-3 rounded-[12px] bg-[#2F2F39] flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-white text-[16px] font-bold capitalize" style={{ fontFamily: 'Quicksand' }}>{cat}</span>
                  <div className="flex items-center gap-1">
                    <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>Required</span>
                    <div className="w-[3px] h-[3px] rounded-full bg-[#D9D9D9]"></div>
                    <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>Select any 1 option</span>
                  </div>
                </div>
                <div className="h-[0.3px] bg-[#4D5055] w-full"></div>

                <div className="flex flex-col gap-3">
                  {Object.keys(variants[cat]).map(key => {
                    const v = variants[cat][key];
                    const isSelected = variantStates[cat] === key;
                    const macros = v.calculate_nutrients?.macro_nutrients || [];
                    const vMacros = {
                      p: Math.round(macros.find((m: any) => m.name === 'proteins')?.value || 0),
                      c: Math.round(macros.find((m: any) => m.name === 'carbs')?.value || 0),
                      f: Math.round(macros.find((m: any) => m.name === 'fats')?.value || 0),
                    };
                    return (
                      <div key={key} className={`flex flex-col gap-2 ${!isSelected ? 'opacity-60' : ''}`}>
                        <div className="flex justify-between items-center">
                          <span className="text-white text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>{key}</span>
                          <div
                            onClick={() => setVariantStates({ ...variantStates, [cat]: key })}
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center cursor-pointer ${isSelected ? 'border-[#8FFC86]' : 'border-[#8FFC86]'}`}
                          >
                            {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-[#8FFC86]"></div>}
                          </div>
                        </div>
                        <div className="flex items-center gap-5">
                          <MacroMini color="#FEFFC4" val={vMacros.p.toString()} label="Protein" />
                          <MacroMini color="#AED2FF" val={vMacros.c.toString()} label="Carb" />
                          <MacroMini color="#BCA2FF" val={vMacros.f.toString()} label="Fat" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Add-ons Section */}
            {item.addons && item.addons.length > 0 && (
              <div className="w-full p-3 rounded-[12px] bg-[#2F2F39] flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-white text-[16px] font-bold" style={{ fontFamily: 'Quicksand' }}>Extra Toppings</span>
                  <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>Select up to 8 option</span>
                </div>
                <div className="h-[0.3px] bg-[#4D5055] w-full"></div>

                <div className="flex flex-col gap-3">
                  {item.addons.slice(0, 4).map((t: any) => {
                    const isSelected = extras.includes(t.name);
                    const ms = t.calculate_nutrients?.macro_nutrients || [];
                    const aMacros = {
                      p: Math.round(ms.find((m: any) => m.name === 'proteins')?.value || t.protein || 0),
                      c: Math.round(ms.find((m: any) => m.name === 'carbs')?.value || t.carb || 0),
                      f: Math.round(ms.find((m: any) => m.name === 'fats')?.value || t.fat || 0),
                    };
                    return (
                      <div key={t.name} className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                          <span className="text-white text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>{t.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-white text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>₹{t.price || 34}</span>
                            <div
                              onClick={() => toggleExtra(t.name)}
                              className={`w-5 h-5 rounded-[2px] border-2 flex items-center justify-center cursor-pointer ${isSelected ? 'bg-[#8FFC86] border-[#8FFC86]' : 'border-[#8FFC86]'}`}
                            >
                              {isSelected && (
                                <svg width="12" height="12" viewBox="0 0 20 20" fill="none">
                                  <path d="M4 10l4 4 8-8" stroke="#242424" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-5">
                          <MacroMini color="#FEFFC4" val={aMacros.p.toString()} label="Protein" />
                          <MacroMini color="#AED2FF" val={aMacros.c.toString()} label="Carb" />
                          <MacroMini color="#BCA2FF" val={aMacros.f.toString()} label="Fat" />
                        </div>
                      </div>
                    );
                  })}
                  {item.addons.length > 4 && (
                    <div className="flex items-center gap-1 pt-1 cursor-pointer">
                      <span className="text-white text-[12px] font-bold" style={{ fontFamily: 'Quicksand' }}>+{item.addons.length - 4} more</span>
                      <svg width="11" height="7" viewBox="0 0 11 7" fill="none">
                        <path d="M1 1l4.5 4.5L10 1" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="sticky bottom-0 bg-[#222328] pt-4 pb-6 px-6 mt-4 border-t border-[#2F2F39]">
          <button
            onClick={() => onConfirm({ selectedSize: sizeKey, variantSelections: variantStates, extras, price: currentNormalVar?.price || item.price, ...currentMacros })}
            className="w-full py-3 bg-[#8FFC86] rounded-[12px] shadow-lg flex items-center justify-center active:scale-95 transition-transform"
          >
            <span className="text-[#242424] text-[18px] font-bold" style={{ fontFamily: 'Quicksand' }}>Add Item</span>
          </button>
        </div>
      </div>
    </div>
  );
}

const MacroMini = ({ color, val, label }: { color: string, val: string, label: string }) => (
  <div className="flex items-center gap-1.5 h-3.5">
    <div className="w-[4px] h-[4px] rounded-full flex-shrink-0" style={{ backgroundColor: color }}></div>
    <div className="flex items-baseline gap-1">
      <span className="text-[#CCC] text-[12px] font-bold" style={{ fontFamily: 'Quicksand' }}>{val}g</span>
      <span className="text-[#CCC] text-[12px] font-medium" style={{ fontFamily: 'Quicksand' }}>{label}</span>
    </div>
  </div>
);

function ViewCartDrawer({ cart, cartCount, onClose, onContinue, updateQuantity, onEdit, onAddMore, total }: any) {
  // Auto-close drawer when cart becomes empty
  useEffect(() => {
    if (cartCount === 0) {
      onClose();
    }
  }, [cartCount, onClose]);

  return (
    <div className="fixed inset-0 flex flex-col w-full min-h-screen bg-black/60 z-[2000] justify-end" onClick={onClose}>
      {/* Semi-transparent background to show it's a sheet */}
      <div className="absolute inset-0 z-0"></div>

      {/* Main Bottom Sheet */}
      <div className="relative z-10 flex flex-col items-start w-full bg-[#222328] rounded-t-[24px] overflow-hidden animate-slide-up shadow-[0_-10px_40px_rgba(0,0,0,0.5)]" onClick={e => e.stopPropagation()}>
        <div className="flex flex-col items-center w-full px-4 pt-5 pb-9 gap-5">

          {/* Home Indicator */}
          <div className="w-[38px] h-[2px] bg-[#7C7C7C] rounded-[100px]"></div>

          <div className="flex flex-col items-center gap-5 self-stretch">
            {/* Title */}
            <div className="flex items-center gap-1.5 self-stretch">
              <h2 className="text-white text-[18px] font-bold" style={{ fontFamily: 'Quicksand' }}>Your Cart</h2>
            </div>

            {/* Items List */}
            <div className="flex flex-col items-center gap-3 self-stretch border-b border-dashed border-[#595959] py-3">
              {cart.map((item: any, idx: number) => (
                <div key={item.uid} className="flex flex-col items-start gap-3 self-stretch pt-3 first:pt-0">
                  <div className="flex items-start gap-3 self-stretch">
                    <div className="flex flex-1 items-start gap-2">
                      <div className="flex flex-col items-start gap-2">
                        <div className="flex items-center gap-1.5">
                          {/* Veg/Non-veg Icon */}
                          {(() => {
                            const isNonVeg = item.food_category === 'Non-Vegetarian';
                            const isVegItem = item.food_category === 'Vegetarian' || (item.isVeg && !isNonVeg);
                            return isVegItem ? (
                              <div className="w-3 h-3 border border-green-800 bg-white rounded-sm flex items-center justify-center">
                                <div className="w-1.5 h-1.5 rounded-full bg-green-800"></div>
                              </div>
                            ) : (
                              <img src="/assets/non_veg.png" className="w-3 h-3 object-contain" alt="Non-Veg" />
                            );
                          })()}
                          <span className="text-white text-[12px] font-bold" style={{ fontFamily: 'Quicksand' }}>{item.name}</span>
                        </div>
                        <div className="text-white text-[12px] font-semibold" style={{ fontFamily: 'Quicksand' }}>₹{item.price}</div>

                        <div className="flex flex-col gap-0.5 mt-0.5">
                          {item.variantSelections && Object.keys(item.variantSelections).length > 0 && (
                            <p className="text-[#AAAAAA] text-[9px] leading-tight">
                              {Object.entries(item.variantSelections).map(([cat, val]) => `${cat}: ${val}`).join(', ')}
                            </p>
                          )}
                          {item.extras && item.extras.length > 0 && (
                            <p className="text-[#AAAAAA] text-[9px] leading-tight">
                              Add-ons: {item.extras.join(', ')}
                            </p>
                          )}
                        </div>

                        {/* Edit Button */}
                        <div
                          onClick={() => onEdit(item.uid)}
                          className="flex items-center gap-1 cursor-pointer active:opacity-60 transition-opacity"
                        >
                          <span className="text-white text-[12px] font-semibold" style={{ fontFamily: 'Quicksand' }}>Edit</span>
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M3.36452 10.4795C3.5831 10.5306 3.82626 10.4841 3.97099 10.3635L8.3346 6.72706C8.49394 6.59426 8.49394 6.40553 8.33456 6.27273L3.97095 2.63649C3.86542 2.54853 3.7075 2.5 3.54492 2.5C3.48463 2.5 3.42361 2.50669 3.36448 2.52053C3.14587 2.57164 2.99957 2.70924 2.99957 2.86366L2.99958 10.1364C2.99961 10.2908 3.1459 10.4284 3.36452 10.4795ZM4.09051 3.90029L4.09051 6.49998L4.09051 9.09968L4.09051 3.90029Z" fill="#009700" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Quantity Selector */}
                    <div className="flex items-center justify-center w-[76px] h-[30px] rounded-[8px] bg-[#EFEFEF] shadow-md">
                      <button
                        onClick={(e) => { e.stopPropagation(); updateQuantity(item.uid, -1); }}
                        className="flex-1 flex justify-center items-center text-[#0F0E11] font-bold text-lg active:scale-90"
                      >-</button>
                      <span className="flex-1 text-center text-[#0F0E11] text-[14px] font-semibold" style={{ fontFamily: 'Quicksand' }}>{item.quantity}</span>
                      <button
                        onClick={(e) => { e.stopPropagation(); updateQuantity(item.uid, 1); }}
                        className="flex-1 flex justify-center items-center text-[#0F0E11] font-bold text-lg active:scale-90"
                      >+</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Item Link */}
            <div
              onClick={onAddMore}
              className="text-[#8FFC86] text-[14px] font-bold underline underline-offset-4 cursor-pointer active:opacity-70 transition-opacity self-start ml-1"
              style={{ fontFamily: 'Quicksand' }}
            >
              +Add new item
            </div>

            {/* Footer Continue Button */}
            <div className="flex flex-col items-center gap-5 self-stretch pt-4">
              <div className="flex justify-between items-center self-stretch rounded-lg px-1">
                <div className="text-white text-[16px] font-medium" style={{ fontFamily: 'Quicksand' }}>
                  <span className="font-bold">{cartCount}</span> Items
                </div>
                <div className="w-[1px] h-9 bg-[#7C7C7C]"></div>
                <button
                  onClick={onContinue}
                  className="px-3 py-2 bg-[#8FFC86] rounded-lg shadow-lg active:scale-95 transition-transform"
                >
                  <span className="text-[#242424] text-[16px] font-semibold" style={{ fontFamily: 'Quicksand' }}>Continue</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Home Indicator Spacer */}
        <div className="h-9 w-full flex items-center justify-center">
          <div className="w-[139px] h-[5px] bg-white rounded-full opacity-30"></div>
        </div>
      </div>
    </div>
  );
}

function ViewCategoryList({ selectedCategory, onSelect, onClose, categories = CATEGORIES, menuItems = [] }: any) {

  // Compute categories from meal_category
  const displayCategories = useMemo(() => {
    // 1. Start with the special/primary categories from props
    // This ensures 'All', 'For You', 'High Protein', etc. are always present
    const baseCategories = categories.filter(c =>
      ['All', 'For You', 'High Protein', 'Low Kcal', 'Gluten Free'].includes(c)
    );

    // 2. Extract unique meal_category values from items
    const allMealCats = menuItems.flatMap((i: any) => {
      const cat = i.meal_category;
      if (Array.isArray(cat)) return cat;
      if (typeof cat === 'string') return [cat];
      return [];
    });

    // Normalize (trim) and deduplicate
    const uniqueMealCats = Array.from(new Set(allMealCats.filter(Boolean).map((c: string) => c.trim())));

    // 3. Combine base categories with dynamic meal categories, avoiding duplicates
    const combined = [...baseCategories];
    uniqueMealCats.forEach(cat => {
      if (!combined.includes(cat)) {
        combined.push(cat);
      }
    });

    // Ensure 'All' is at the top if it exists
    const final = combined.filter(c => c !== 'All');
    if (combined.includes('All')) final.unshift('All');

    return final;
  }, [menuItems, categories]);

  return (
    <div
      className="fixed inset-0 z-[5000] flex flex-col items-center justify-end px-4 pb-4"
      onClick={onClose}
      style={{
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        pointerEvents: 'auto'
      }}
    >
      <div className="flex flex-col w-full max-w-[358px] gap-[12px] items-center">
        {/* Main List Container */}
        <div className="flex flex-col max-h-[500px] overflow-y-auto scrollbar-hide items-start gap-[20px] self-stretch p-[12px] rounded-[12px] bg-[#222328] relative" onClick={e => e.stopPropagation()}>
          {displayCategories.map((cat: string) => {
            const isSelected = selectedCategory === cat;
            let count = 0;
            if (cat === 'All') {
              count = menuItems.length;
            } else {
              // Count based on meal_category (or fallback to category if meal_category is missing but we listed it?)
              count = menuItems.filter((i: any) => {
                const c = i.meal_category;
                if (Array.isArray(c)) {
                  return c.map((s: string) => s.trim()).includes(cat);
                }
                return typeof c === 'string' && c.trim() === cat;
              }).length;
            }
            // Preserve signature styling for "All" or if any special category appears
            const isSignature = cat === 'All' || cat === 'Recommended for you' || cat === 'For You';

            return (
              <div
                key={cat}
                onClick={() => onSelect(cat)}
                className="flex justify-between items-center self-stretch relative cursor-pointer active:opacity-60 transition-opacity"
              >
                <span
                  className={`font-semibold leading-normal ${isSelected && isSignature ? 'text-[#8FFC86] text-[16px]' : isSelected ? 'text-[#8FFC86] text-[14px]' : isSignature ? 'text-white text-[16px]' : 'text-white text-[14px] font-medium'}`}
                  style={{ fontFamily: 'Quicksand' }}
                >
                  {cat}
                </span>
                <span
                  className={`font-semibold leading-normal ${isSelected && isSignature ? 'text-[#8FFC86] text-[16px]' : isSelected ? 'text-[#8FFC86] text-[12px]' : isSignature ? 'text-white text-[16px]' : 'text-white text-[12px] font-medium'}`}
                  style={{ fontFamily: 'Quicksand' }}
                >
                  {count}
                </span>
              </div>
            );
          })}
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          className="flex w-[100px] h-[32px] p-[8px_18px] justify-center items-center gap-[10px] rounded-[8px] bg-[#CECECE] relative active:scale-95 transition-transform"
          style={{ boxShadow: '0 0 20px 0 #242424' }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g clipPath="url(#clip0_close)">
              <path d="M11.3331 4.66663L4.6665 11.3332" stroke="#242424" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M4.6665 4.66663L11.3331 11.3332" stroke="#242424" strokeWidth="1.5" strokeLinecap="round" />
            </g>
            <defs>
              <clipPath id="clip0_close">
                <rect width="16" height="16" fill="white" />
              </clipPath>
            </defs>
          </svg>
          <span
            className="text-[#242424] text-center text-[14px] font-semibold leading-normal"
            style={{ fontFamily: 'Quicksand' }}
          >
            Close
          </span>
        </button>
      </div>
    </div>
  );
}


function ViewEditGoal({ currentGoal, user, onSave, onClose }: any) {
  return (
    <SetGoalScreen
      currentGoal={currentGoal}
      user={user}
      onSave={onSave}
      onClose={onClose}
      getUserComputationData={getUserComputationData}
    />
  );
}

const MacroSlider = ({ label, value, unit, min = 0, max = 500, onChange }: { label: string; value: number; unit: string; min?: number; max?: number; onChange: (val: number) => void }) => {
  // Ensure valid range and integer values only
  const validMin = Math.max(0, Math.round(min || 0));
  const validMax = Math.max(validMin + 1, Math.round(max || 500));
  const validValue = Math.round(Math.max(validMin, Math.min(validMax, value)));
  const range = validMax - validMin;
  const percentage = range > 0 ? ((validValue - validMin) / range) * 100 : 0;

  return (
    <div className="flex items-center gap-4 w-full">
      <span className="text-white text-[14px] font-bold w-12" style={{ fontFamily: 'Quicksand' }}>{label}</span>
      <div className="relative flex-1 h-[18px] flex items-center">
        {/* Track */}
        <div className="absolute w-full h-3 bg-[#1B1B1C] rounded-full shadow-inner"></div>
        {/* Fill */}
        <div
          className="absolute h-3 bg-[#67C45F] rounded-full shadow-inner"
          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
        ></div>
        {/* Thumb */}
        <input
          type="range"
          min={validMin}
          max={validMax}
          step="1"
          value={validValue}
          onChange={(e) => onChange(Math.round(parseInt(e.target.value) || 0))}
          className="absolute w-full opacity-0 cursor-pointer z-10"
        />
        <div
          className="absolute w-[18px] h-[18px] bg-[#D9D9D9] rounded-full shadow-md border border-[#2F2F2F] pointer-events-none"
          style={{ left: `calc(${Math.min(100, Math.max(0, percentage))}% - 9px)` }}
        ></div>
      </div>
      <span className="text-[#CCC] text-[14px] font-medium w-8 text-right" style={{ fontFamily: 'Quicksand' }}>{validValue}{unit}</span>
    </div>
  );
};

function ViewOrderSummary({ cart, onAddMore, onBack, onTips, onConfirm, apiResponse }: any) {
  const isOrderConfirmed = apiResponse?.success;
  const orderData = apiResponse?.data || apiResponse;
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const handleNavigationAttempt = (action: () => void) => {
    setPendingAction(() => action);
    setShowConfirmation(true);
  };

  const handleConfirmYes = () => {
    setShowConfirmation(false);
    if (pendingAction) {
      pendingAction();
    }
  };

  const handleConfirmNo = () => {
    setShowConfirmation(false);
    setPendingAction(null);
  };

  return (
    <div className="min-h-screen bg-[#000] flex flex-col animate-fade-in pb-10 relative">
      <div className="fixed inset-0 pointer-events-none shadow-[inset_0px_0px_37px_0px_#2E4B12]"></div>
      <header className="p-4 flex items-center justify-between sticky top-0 z-50 ">
        <button onClick={() => handleNavigationAttempt(onBack)} className="text-2xl font-medium text-white">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 21L10 14L17 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="text-[16px] font-semibold text-white absolute left-1/2 -translate-x-1/2 font-quicksand">Order Summary</h1>
      </header>
      <div className="flex-1 px-4 pt-3 flex flex-col items-center">
        <div className="text-center mb-[76px] w-full w-[340px]">
          <h2 className="text-[22px] font-semibold text-white mb-2 tracking-normal leading-none">
            You're Confident
          </h2>
          <p
            className="text-white mt-4"
            style={{
              fontFamily: 'Inter',
              fontWeight: 500,
              fontStyle: 'normal',
              fontSize: '13px',
              lineHeight: '100%',
              letterSpacing: '0%',
              textAlign: 'center'
            }}
          >
            Show this card to captain to place order
          </p>
          {orderData?.nutrient_notifications && orderData.nutrient_notifications.length > 0 && (
            <div className="flex justify-end mt-4 absolute -right-1">
              <button
                onClick={onTips}
                className="transition-all"
              >
                <img
                  src="/assets/tips_icon.svg"
                  alt="Tips"
                />
              </button>
            </div>
          )}
        </div>

        <div className="w-full flex flex-col items-center mb-12">
          <div className="max-w-full w-[358px] h-fit overflow-y-auto scrollbar-hide bg-[#050505] border border-[#8FFC86]/50 flex flex-col shadow-2xl shadow-[inset_0px_0px_37px_0px_#2E4B12] relative" style={{ borderRadius: '24px' }}>
            <div className="flex-1 py-6" style={{ paddingLeft: '16px', paddingRight: '16px' }}>
              <div className="space-y-5 max-w-full">
                {(orderData?.cart_items || cart).map((item: any, idx: number) => (
                  <div key={item.dish_name || item.uid || idx} className="flex justify-between items-start">
                    <div className="flex-1 pr-4">
                      <p className="text-[14px] font-medium text-white leading-tight font-quicksand">{item.dish_name || item.name}</p>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap gap-x-2">
                          <span className="text-white font-normal text-[12px] font-quicksand">{item.selectedSize || 'Standard'}</span>
                          {item.selectedCrust && <span className="text-white font-normal text-[12px] font-quicksand">• {item.selectedCrust}</span>}
                        </div>
                        {item.variantSelections && Object.keys(item.variantSelections).length > 0 && (
                          <p className="text-[#AAAAAA] text-[10px] leading-tight font-quicksand">
                            {Object.entries(item.variantSelections).map(([cat, val]) => `${cat}: ${val}`).join(', ')}
                          </p>
                        )}
                        {(item.extras || item.addons) && (item.extras || item.addons).length > 0 && (
                          <p className="text-[#AAAAAA] text-[10px] leading-tight font-quicksand">
                            +{(item.extras || item.addons).map((ex: any) => typeof ex === 'string' ? ex : (ex.name || ex.dish_name)).join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-white font-semibold text-[15px] font-quicksand">{item.quantity || 1}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <button onClick={() => handleNavigationAttempt(onAddMore)} className="mt-6 text-[#8FFC86] text-[12px] font-medium font-quicksand">+ Add More</button>
        </div>

        {!isOrderConfirmed && (
          <button onClick={onConfirm} className="mt-auto bg-[#8FFC86] text-black w-full max-w-[340px] h-[46px] rounded-[18px] font-semibold text-[13px] active:scale-95 transition-all shadow-xl font-quicksand tracking-widest">Confirm Order</button>
        )}
      </div>

      {showConfirmation && (
        <div className="fixed inset-0 bg-[#000000B2] z-[4000] flex items-center justify-center p-6 animate-fade-in"
          onClick={onBack}
          onTouchMove={(e) => e.preventDefault()}
          onWheel={(e) => e.preventDefault()}
          style={{
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            pointerEvents: 'auto'
          }}
        >
          <div className="bg-[#222328] rounded-[24px] p-4 max-w-[358px] w-full text-center">
            <h3 className="text-white text-[20px] font-bold text-center">Are You Sure?</h3>
            <p className="text-white text-[12px] font-normal mt-2 mb-5 max-w-[232px] text-center mx-auto">You ordered your meal, this will take you to Menu.</p>
            <div className="flex space-x-4">
              <button onClick={handleConfirmNo} className="flex-1 bg-[#8FFC86] text-[#242424] py-3 rounded-[12px] font-bold text-[18px] active:scale-95 transition-all">
                No
              </button>
              <button onClick={handleConfirmYes} className="flex-1 bg-[#1A1A1A] border border-red-500 text-red-500 py-3 rounded-[12px] font-bold text-[18px] active:scale-95 transition-all">
                Yes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * --- MAIN APPLICATION COMPONENT ---
 */

export default function App() {
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Handle URL Query Parameters
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Support both standard query params (?restro_id=...) and hash-based routes (#/splash?restro_id=...)
    let queryString = window.location.search;

    // If we have standard query params but no hash, automatically convert to splash format
    if (queryString && !window.location.hash) {
      const newUrl = `${window.location.origin}${window.location.pathname}#/splash${queryString}`;
      window.history.replaceState(null, '', newUrl);
    }

    // If no standard query params, check for hash-based query params
    if (!queryString && window.location.hash) {
      const hashParts = window.location.hash.split('?');
      if (hashParts.length > 1) {
        queryString = '?' + hashParts[1];
      }
    }

    const params = new URLSearchParams(queryString);
    const restroParam = params.get('restro_id') || params.get('resto_id');
    const tableParam = params.get('table_number');
    const floorParam = params.get('floor_name');
    const regenerateParam = params.get('regenerate');
    const joinedParam = params.get('joined_group');

    if (restroParam) {
      const currentRestro = getRestroId();
      const currentTable = getTableNumber();
      const currentFloor = getFloorName();
      const currentRegenerate = getRegenerate();
      const currentJoined = getJoinedGroup();

      // ONLY reset session if restaurant ID actually changes
      const isRestroDiff = restroParam !== currentRestro;

      if (isRestroDiff) {
        console.warn('Restaurant changed. Resetting session...', {
          oldRestro: currentRestro,
          newRestro: restroParam
        });

        // 1. Reset all local session first
        resetSession();

        // 2. Store new query string values
        setRestroId(restroParam);
        if (tableParam) setTableNumber(tableParam);
        if (floorParam) setFloorName(floorParam);
        if (regenerateParam) setRegenerate(regenerateParam);
        if (joinedParam) setJoinedGroup(joinedParam);

        // 3. Reset app state to initial
        setCart([]);
        setCurrentUserId(null);
        setIsAuthenticated(false);
        setIsPersonalized(false);
        setIsMenuLoaded(false);
        setApiMenuItems([]);
        setApiCategories([]);
        setUserName('');
        setUser({
          phoneOrEmail: '',
          dob: '',
          gender: null as any,
          height: '',
          weight: '',
          activity: null as any,
          goal: null as any,
          avoidIngredients: []
        });
        setNutritionGoal(calculateSuggestedGoal({
          phoneOrEmail: '',
          dob: '',
          gender: null as any,
          height: '',
          weight: '',
          activity: null as any,
          goal: null as any,
          avoidIngredients: []
        }));
        setActiveCartId(null);
        setCurrentStage('HUNGER');
        setAppView(AppView.MENU);
      } else {
        // Same restaurant - just update other parameters without resetting
        console.log('Same restaurant, checking for parameter updates');
        let needsRefresh = false;

        if (tableParam && tableParam !== currentTable) { setTableNumber(tableParam); needsRefresh = true; }
        if (floorParam && floorParam !== currentFloor) { setFloorName(floorParam); needsRefresh = true; }
        if (regenerateParam && regenerateParam !== currentRegenerate) { setRegenerate(regenerateParam); needsRefresh = true; }
        if (joinedParam && joinedParam !== currentJoined) { setJoinedGroup(joinedParam); needsRefresh = true; }

        if (needsRefresh) {
          console.log('Parameters changed, refreshing app data');
          refreshAppData();
        }
      }
    }
  }, []);

  const [currentStage, setCurrentStage] = useState<'HUNGER' | 'SMART_READY' | 'WELCOME_BACK' | 'APP'>('HUNGER');
  const [appView, setAppView] = useState<AppView>(AppView.MENU);
  const [currentUserId, setCurrentUserId] = useState<string | null>(getUserId());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginOrigin, setLoginOrigin] = useState<'MENU' | 'CART' | 'ORDER_SUMMARY' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isCategoryListOpen, setIsCategoryListOpen] = useState(false);
  const [user, setUser] = useState<UserProfile>({
    phoneOrEmail: '',
    dob: '',
    gender: null as any,
    height: '',
    weight: '',
    activity: null as any,
    goal: null as any,
    avoidIngredients: []
  });
  const [avoidIngredients, setAvoidIngredients] = useState<string[]>([]);
  const [loginPhone, setLoginPhone] = useState('');
  const [hungerLevel, setHungerLevel] = useState<HungerLevel>('Moderate');

  const [nutritionGoal, setNutritionGoal] = useState<NutritionGoal>(() => calculateSuggestedGoal({
    phoneOrEmail: '',
    dob: '',
    gender: null as any,
    height: '',
    weight: '',
    activity: null as any,
    goal: null as any,
    avoidIngredients: []
  }));
  const [userName, setUserName] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const uniqueItemCount = useMemo(() => cart.length, [cart]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [restaurantInfo, setRestaurantInfo] = useState({ name: 'Fitshield', verified: false });
  const [itemToCustomize, setItemToCustomize] = useState<MenuItem | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  // State to track if menu is loaded from API
  const [isMenuLoaded, setIsMenuLoaded] = useState(false);
  const [apiMenuItems, setApiMenuItems] = useState<MenuItem[]>([]);
  const [apiCategories, setApiCategories] = useState<string[]>([]);
  const [activeCartId, setActiveCartId] = useState<string | null>(null);
  const [isPersonalized, setIsPersonalized] = useState(false);
  const [wantsPersonalization, setWantsPersonalization] = useState(false);
  const [orderConfirmResponse, setOrderConfirmResponse] = useState<any>(null);
  const [customizationOrigin, setCustomizationOrigin] = useState<AppView | null>(null);
  const [onboardingOrigin, setOnboardingOrigin] = useState<AppView | null>(null);

  // Refs for tracking initialization to prevent duplicate calls
  const initializingRef = useRef(false);
  const initialLoadDoneRef = useRef(false);
  const isProcessingRefresh = useRef(false);

  // --- BACK BUTTON & HISTORY MANAGEMENT ---
  useEffect(() => {
    // 1. Initial State: Setup the initial history entry
    const initialState = {
      view: appView,
      stage: currentStage,
      isGoalModalOpen: false,
      isCartDrawerOpen: false,
      isCategoryListOpen: false,
      selectedItemId: null as string | null
    };

    if (!window.history.state) {
      window.history.replaceState(initialState, "");
    }

    // 2. Popstate Listener: Handle hardware/browser back button
    const handlePopState = (event: PopStateEvent) => {
      if (event.state) {
        const s = event.state;
        // Sync all navigation-related states back from history
        if (s.view) setAppView(s.view);
        if (s.stage) setCurrentStage(s.stage);

        // Sync overlays
        setIsGoalModalOpen(!!s.isGoalModalOpen);
        setIsCartDrawerOpen(!!s.isCartDrawerOpen);
        setIsCategoryListOpen(!!s.isCategoryListOpen);

        // Handle item detail closure (we don't necessarily re-open if missing ID, but we do close if null)
        if (!s.selectedItemId) setSelectedItem(null);
      } else {
        // Absolute fallback to initial state
        setCurrentStage('HUNGER');
        setAppView(AppView.MENU);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // 3. Sync all navigation-related state changes back to History
  useEffect(() => {
    const currentState = window.history.state;
    const targetState = {
      view: appView,
      stage: currentStage,
      isGoalModalOpen,
      isCartDrawerOpen,
      isCategoryListOpen,
      selectedItemId: selectedItem?.id || null
    };

    // Only push if something meaningful changed compared to current history entry
    const isDifferent = !currentState ||
      currentState.view !== targetState.view ||
      currentState.stage !== targetState.stage ||
      currentState.isGoalModalOpen !== targetState.isGoalModalOpen ||
      currentState.isCartDrawerOpen !== targetState.isCartDrawerOpen ||
      currentState.isCategoryListOpen !== targetState.isCategoryListOpen ||
      currentState.selectedItemId !== targetState.selectedItemId;

    if (isDifferent) {
      window.history.pushState(targetState, "");
    }
  }, [appView, currentStage, isGoalModalOpen, isCartDrawerOpen, isCategoryListOpen, selectedItem]);
  // ------------------------------------------

  const clearCartSession = () => {
    setCart([]);
    setCartId('');
    setActiveCartId(null);
  };

  const refreshNutritionGoals = async (uid: string, force = false, phoneFallback?: string): Promise<boolean> => {
    let isPersonalizedVal = false;
    try {
      const response = await apiService.getUserData({
        user_id: uid,
        ...(force && { _t: Date.now().toString() })
      } as any);

      const userData = (response as any).user || (response as any).data || response;

      if (userData) {
        isPersonalizedVal =
          userData.is_personalized === true ||
          userData.is_profile_completed === true ||
          (!!userData.goal && !!userData.dob);

        setIsPersonalized(isPersonalizedVal);

        const newUserProfile: UserProfile = { ...user };

        // --- NEW: Populate user profile state for dynamic Profile screen ---
        // Check for name field first (new API format), then fallback to first_name + last_name
        if (userData.name) {
          setUserName(userData.name.trim());
        } else if (userData.first_name) {
          setUserName(`${userData.first_name} ${userData.last_name || ''}`.trim());
        } else if (userData.email && !userData.mobile_number && !userData.phone_number) {
          // Only fallback to email if no phone exists, but don't fallback to phone for "Name"
          setUserName(userData.email);
        } else {
          setUserName(''); // Clear if no name set, allows placeholder to show
        }

        if (userData.gender) newUserProfile.gender = userData.gender;
        if (userData.dob) {
          const d = String(userData.dob);
          const sep = d.includes('-') ? '-' : (d.includes('/') ? '/' : null);
          if (sep) {
            const parts = d.split(sep);
            if (parts.length === 3) {
              let day, month, year;
              if (parts[0].length === 4) { // YYYY-MM-DD or YYYY/MM/DD
                [year, month, day] = parts;
              } else { // DD-MM-YYYY or DD/MM/YYYY
                [day, month, year] = parts;
              }
              newUserProfile.dob = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
            } else {
              newUserProfile.dob = d;
            }
          } else {
            newUserProfile.dob = d;
          }
        }
        // Handle height - API returns as object {value: "124.0", unit: "cm"} or just a number/string
        const hVal = userData.height?.value !== undefined ? userData.height.value : userData.height;
        const hUnit = userData.height_unit || userData.height?.unit || 'cm';

        // Handle weight - API returns as object {value: "47.0", unit: "kg"} or just a number/string
        const wVal = userData.weight?.value !== undefined ? userData.weight.value : userData.weight;
        const wUnit = userData.weight_unit || userData.weight?.unit || 'Kg';

        // Set height with proper unit - NO CONVERSION, preserve API unit
        if (hVal !== undefined && hVal !== null && hVal !== '') {
          // Store raw API values for syncing
          (newUserProfile as any)._apiHeight = hVal;
          (newUserProfile as any)._apiHeightUnit = hUnit;

          // NO CONVERSION - preserve the unit from API
          if (hUnit === 'feet' || hUnit === 'ft') {
            // Convert decimal feet to feet/inches format for display
            const feet = Math.floor(parseFloat(String(hVal)));
            const inches = Math.round((parseFloat(String(hVal)) - feet) * 12);
            newUserProfile.height = `${feet}' ${inches}"`;
          } else {
            // Keep as cm - no conversion
            newUserProfile.height = `${parseFloat(String(hVal))} cm`;
          }
          console.log(`Loaded height from API: ${hVal} ${hUnit} -> ${newUserProfile.height} (preserved unit)`);
        }

        // Set weight with proper unit
        if (wVal !== undefined && wVal !== null && wVal !== '') {
          newUserProfile.weight = `${wVal} ${wUnit}`;
        }
        // Map activity from API to UI format
        // UI uses: 'Sedentary', 'Light', 'Moderate', 'Active', 'Very active', 'Super active'
        // API returns: 'Sedentary', 'Lightly active', 'Moderate', 'Very active', 'Super active'
        if (userData.life_routine) {
          const mapActivityFromAPI = (apiActivity: string): string => {
            const mapping: Record<string, string> = {
              'Sedentary': 'Sedentary',
              'Lightly active': 'Light',
              'Moderate': 'Moderate',
              'Very active': 'Very active',
              'Super active': 'Super active'
            };
            // If exact match, return mapped value
            if (mapping[apiActivity]) {
              return mapping[apiActivity];
            }
            // Fallback: try case-insensitive match
            const lowerApi = apiActivity.toLowerCase();
            for (const [key, value] of Object.entries(mapping)) {
              if (key.toLowerCase() === lowerApi) {
                return value;
              }
            }
            // If no match found, return original (might be a valid UI value already)
            return apiActivity;
          };
          newUserProfile.activity = mapActivityFromAPI(userData.life_routine);
          console.log(`Mapped activity from API: "${userData.life_routine}" -> "${newUserProfile.activity}"`);
        }

        // Map goal from API to UI format
        // UI uses: 'Weight Loss', 'Muscle gain', 'Healthy eating', 'Strength'
        // API returns: 'Weight Loss', 'Muscle Gain', 'Healthy Eating'
        if (userData.goal) {
          const mapGoalFromAPI = (apiGoal: string): string => {
            const mapping: Record<string, string> = {
              'Weight Loss': 'Weight Loss',  // UI button sets this value
              'Muscle Gain': 'Muscle gain',  // UI button sets 'Muscle gain'
              'Healthy Eating': 'Healthy Eating'  // UI button sets 'Healthy Eating'
            };
            // If exact match, return mapped value
            if (mapping[apiGoal]) {
              return mapping[apiGoal];
            }
            // Fallback: try case-insensitive match
            const lowerApi = apiGoal.toLowerCase();
            for (const [key, value] of Object.entries(mapping)) {
              if (key.toLowerCase() === lowerApi) {
                return value;
              }
            }
            // If no match found, return original (might be a valid UI value already)
            return apiGoal;
          };
          newUserProfile.goal = mapGoalFromAPI(userData.goal);
          console.log(`Mapped goal from API: "${userData.goal}" -> "${newUserProfile.goal}"`);
        }
        // Extraction logic for contact info from various potential API fields
        // Check both userData and the raw response as a fallback
        const r = response as any;
        const apiPhone = userData.mobile_number || userData.phone_number || userData.phone || userData.mobile || userData.phoneNo ||
          r.mobile_number || r.phone_number || r.phone || r.mobile || r.phoneNo;
        const apiEmail = userData.email || userData.email_id || r.email || r.email_id;

        if (apiPhone) {
          newUserProfile.phoneOrEmail = String(apiPhone);
        } else if (apiEmail) {
          newUserProfile.phoneOrEmail = String(apiEmail);
        } else if (loginPhone) {
          newUserProfile.phoneOrEmail = loginPhone;
        }

        if (userData.allergies && Array.isArray(userData.allergies)) {
          console.log('Syncing avoided ingredients:', userData.allergies);
          const filtered = userData.allergies.filter((a: string) => a !== "No Restrictions");
          setAvoidIngredients(filtered);
          newUserProfile.avoidIngredients = filtered;
        }

        // --- NEW: Goal Computation Logic after profile is ready ---
        const goalsData = userData.goals || userData.nutrition_goal;
        if (goalsData) {
          const liveGoal = goalsData.live_goal || goalsData.default_goal || goalsData;
          if (liveGoal) {
            const nutrients = liveGoal.nutrients || liveGoal;
            const kcalRaw = Math.round(liveGoal.kcal?.value || liveGoal.kcal || 0);

            // If API returns 0 or missing kcal, use our calculation system
            if (kcalRaw === 0) {
              const suggested = calculateSuggestedGoal(newUserProfile);
              console.log('API returned 0 goal, using computed default based on profile:', suggested);
              setNutritionGoal(suggested);
            } else {
              const newGoal = {
                kcal: kcalRaw,
                protein: Math.round(nutrients.protein?.value || nutrients.protein || 25),
                carb: Math.round(nutrients.carbs?.value || nutrients.carb || nutrients.carbs || 90),
                fat: Math.round(nutrients.fats?.value || nutrients.fat || nutrients.fats || 18),
                fiber: Math.round(nutrients.fiber?.value || nutrients.fiber || 18)
              };
              console.log('Updated nutrition goals from API:', newGoal);
              setNutritionGoal(newGoal);
            }
          }
        } else {
          // No goal data at all, use our calculation system
          const suggested = calculateSuggestedGoal(newUserProfile);
          console.log('No goal data found, using computed default:', suggested);
          setNutritionGoal(suggested);
        }

        setUser(prev => ({
          ...prev,
          ...newUserProfile,
          // Explicitly preserve or update phoneOrEmail
          phoneOrEmail: newUserProfile.phoneOrEmail || prev.phoneOrEmail || phoneFallback || loginPhone
        }));
      }
      return isPersonalizedVal;
    } catch (error) {
      console.error('Failed to refresh user data:', error);
      return false;
    }
  };

  const refreshAppData = async (syncNutrition = false, forceCategory?: string): Promise<boolean> => {
    if (isProcessingRefresh.current) return;

    const userId = getUserId();
    const restroId = getRestroId();
    const cartId = getCartId();
    if (!userId || !restroId) return;

    isProcessingRefresh.current = true;
    try {
      if (syncNutrition && cartId) {
        try {
          await apiService.updateCartNutrition({ user_id: userId, cart_id: cartId });
        } catch (err) {
          console.warn('Nutrition sync failed (continuing menu refresh):', err);
        }
      }

      // Check personalized status directly from user data to ensure we have the latest value
      // Also update user state with latest data from API
      let isPersonalizedValue = isPersonalized;
      try {
        const userDataResponse = await apiService.getUserData({ user_id: userId });
        const userData = (userDataResponse as any).user || (userDataResponse as any).data || userDataResponse;
        if (userData) {
          isPersonalizedValue =
            userData.is_personalized === true ||
            userData.is_profile_completed === true ||
            (!!userData.goal && !!userData.dob);
          // Update state if personalization status changed
          if (isPersonalizedValue !== isPersonalized) {
            setIsPersonalized(isPersonalizedValue);
          }

          // Update userName from API response
          // Check for name field first (new API format), then fallback to first_name + last_name
          if (userData.name) {
            setUserName(userData.name.trim());
          } else if (userData.first_name) {
            setUserName(`${userData.first_name} ${userData.last_name || ''}`.trim());
          } else if (userData.email && !userData.mobile_number && !userData.phone_number) {
            // Only fallback to email if no phone exists, but don't fallback to phone for "Name"
            setUserName(userData.email);
          } else {
            setUserName(''); // Clear if no name set, allows placeholder to show
          }

          // IMPORTANT: Update user state with latest data from API to prevent stale data
          const updatedUserProfile: UserProfile = { ...user };

          if (userData.gender) updatedUserProfile.gender = userData.gender;
          if (userData.dob) {
            const d = String(userData.dob);
            const sep = d.includes('-') ? '-' : (d.includes('/') ? '/' : null);
            if (sep) {
              const parts = d.split(sep);
              if (parts.length === 3) {
                let day, month, year;
                if (parts[0].length === 4) {
                  [year, month, day] = parts;
                } else {
                  [day, month, year] = parts;
                }
                updatedUserProfile.dob = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
              }
            }
          }

          // Update height from API - preserve raw values and unit (NO CONVERSION)
          const hVal = userData.height?.value !== undefined ? userData.height.value : userData.height;
          const hUnit = userData.height_unit || userData.height?.unit || 'cm';
          if (hVal !== undefined && hVal !== null && hVal !== '') {
            // Store raw API values for syncing
            (updatedUserProfile as any)._apiHeight = hVal;
            (updatedUserProfile as any)._apiHeightUnit = hUnit;

            // NO CONVERSION - preserve the unit from API
            if (hUnit === 'feet' || hUnit === 'ft') {
              // Convert decimal feet to feet/inches format for display
              const feet = Math.floor(parseFloat(String(hVal)));
              const inches = Math.round((parseFloat(String(hVal)) - feet) * 12);
              updatedUserProfile.height = `${feet}' ${inches}"`;
            } else {
              // Keep as cm - no conversion
              updatedUserProfile.height = `${parseFloat(String(hVal))} cm`;
            }
            console.log(`refreshAppData: Updated height from API: ${hVal} ${hUnit} -> ${updatedUserProfile.height} (preserved unit)`);
          }

          // Update weight from API - preserve raw values
          const wVal = userData.weight?.value !== undefined ? userData.weight.value : userData.weight;
          let wUnitRaw = userData.weight_unit || userData.weight?.unit || 'Kg';
          // Normalize unit casing for consistency
          const wUnit = wUnitRaw.toLowerCase() === 'lbs' ? 'Lbs' : 'Kg';

          if (wVal !== undefined && wVal !== null && wVal !== '') {
            // Store raw API values for syncing
            (updatedUserProfile as any)._apiWeight = wVal;
            (updatedUserProfile as any)._apiWeightUnit = wUnit;
            updatedUserProfile.weight = `${wVal} ${wUnit}`;
            console.log(`refreshAppData: Updated weight from API: ${wVal} ${wUnit}`);
          }

          // Map activity from API to UI format
          if (userData.life_routine) {
            const mapActivityFromAPI = (apiActivity: string): string => {
              const mapping: Record<string, string> = {
                'Sedentary': 'Sedentary',
                'Lightly active': 'Light',
                'Moderate': 'Moderate',
                'Very active': 'Very active',
                'Super active': 'Super active'
              };
              return mapping[apiActivity] || apiActivity;
            };
            updatedUserProfile.activity = mapActivityFromAPI(userData.life_routine);
            console.log(`refreshAppData: Updated activity from API: ${userData.life_routine} -> ${updatedUserProfile.activity}`);
          }

          // Map goal from API to UI format
          if (userData.goal) {
            const mapGoalFromAPI = (apiGoal: string): string => {
              const mapping: Record<string, string> = {
                'Weight Loss': 'Weight Loss',
                'Muscle Gain': 'Muscle gain',
                'Healthy Eating': 'Healthy Eating'
              };
              return mapping[apiGoal] || apiGoal;
            };
            updatedUserProfile.goal = mapGoalFromAPI(userData.goal);
            console.log(`refreshAppData: Updated goal from API: ${userData.goal} -> ${updatedUserProfile.goal}`);
          }

          // Update allergies
          if (userData.allergies && Array.isArray(userData.allergies)) {
            updatedUserProfile.avoidIngredients = userData.allergies.filter((a: string) => a !== "No Restrictions");
            setAvoidIngredients(updatedUserProfile.avoidIngredients);
          }

          // Update user state with latest data
          setUser(updatedUserProfile);
          console.log('refreshAppData: User state updated with latest API data');
        }
      } catch (err) {
        console.warn('Could not fetch user data for personalization check, using state value:', err);
        // Fallback to state value if API call fails
      }

      // ALWAYS pass is_personalized if user is personalized (as per user requirement)
      const menuData: any = await apiService.getMenu({
        restro_id: restroId,
        user_id: userId,
        qr_scan: true,
        ...(isPersonalizedValue && { is_personalized: true }),
        table_number: getTableNumber() || undefined,
        floor_name: getFloorName() || undefined,
        regenerate: getRegenerate() || undefined,
        joined_group: getJoinedGroup() || undefined
      });

      if (menuData.success) {
        const dataRoot = menuData.data || menuData;
        if (dataRoot.restaurant) {
          setRestaurantInfo({
            name: dataRoot.restaurant.name || 'Fitshield',
            verified: !!dataRoot.restaurant.verified
          });
        }
        const menuArray = dataRoot.menu || [];
        let flattenedDishes: any[] = [];
        let fetchedCategories: string[] = [];
        const allFoodClaims = new Set<string>(); // Collect all unique food claims

        // Only these food_claims should appear in filters
        const allowedFoodClaims = [
          "Contains Proteins",
          "Contains Fibers",
          "High in Vitamin K",
          "High in Vitamin E",
          "Contains Calcium",
          "Contains Magnesium",
          "High in Phosphorus",
          "Low in Sodium",
          "High in Monosaturated Fatty Acids",
          "High in Unsaturated Fats",
          "Low in Sugars",
          "Gluten Free"
        ];

        // Initialize categories based on user requirement
        if (isPersonalizedValue) {
          fetchedCategories.push('For You');
        }
        fetchedCategories.push('All');
        fetchedCategories.push('High Protein');
        fetchedCategories.push('Low Kcal');
        fetchedCategories.push('Gluten Free');

        // Only collect food_claims for filters - do NOT add regular categories (like "Dessert", "Main Course")
        // Filters will show: "All", "For You" (if personalized), and food_claims only
        if (Array.isArray(menuArray)) {
          menuArray.forEach((catObj: any) => {
            const categoryName = catObj.category; // Keep for dish.category assignment, but don't add to fetchedCategories

            if (catObj.dishes && Array.isArray(catObj.dishes)) {
              catObj.dishes.forEach((dish: any) => {
                const vd = dish.dish_variants || dish.variants;
                const variantsData = Array.isArray(vd)
                  ? {
                    normal: vd.reduce((acc: any, v: any) => {
                      const key = v.variant_name || v.name || v.dish_size || v.size || `Option ${Object.keys(acc).length + 1}`;
                      acc[key] = v;
                      return acc;
                    }, {})
                  }
                  : (vd || {});
                const normalVarGroup = variantsData.normal || {};
                const normalSizes = Object.keys(normalVarGroup);
                const isCustomizable = (vd && (Array.isArray(vd) ? vd.length > 1 : Object.keys(vd).length > 1)) ||
                  (Array.isArray(dish.dish_type) && dish.dish_type.length > 1) ||
                  (Array.isArray(dish.options) && dish.options.length > 0) ||
                  (Array.isArray(dish.addons) && dish.addons.length > 0);
                const firstSizeKey = normalSizes[0];
                const normalVar = firstSizeKey ? normalVarGroup[firstSizeKey] : null;
                const macros = normalVar?.calculate_nutrients?.macro_nutrients || [];
                const extractedMacros: any = {};
                macros.forEach((m: any) => {
                  const roundedVal = Math.round(m.value || 0);
                  if (m.name === 'energy') extractedMacros.kcal = roundedVal;
                  if (m.name === 'proteins') extractedMacros.protein = roundedVal;
                  if (m.name === 'carbs') extractedMacros.carb = roundedVal;
                  if (m.name === 'fats') extractedMacros.fat = roundedVal;
                  if (m.name === 'fibers') extractedMacros.fiber = roundedVal;
                });
                flattenedDishes.push({
                  ...dish,
                  category: categoryName,
                  id: dish.dish_id || dish._id || dish.id,
                  name: dish.name || dish.dish_name || 'Unnamed Dish',
                  image: dish.image || dish.image_url || dish.dish_img_url || '',
                  description: dish.description || dish.dish_description || '',
                  isVeg: dish.isVeg !== undefined ? dish.isVeg : (dish.food_category === 'Vegetarian' || dish.is_veg === true),
                  food_category: dish.food_category || (dish.isVeg || dish.is_veg ? 'Vegetarian' : 'Non-Vegetarian'),
                  protein: extractedMacros.protein || 0,
                  carb: extractedMacros.carb || 0,
                  fat: extractedMacros.fat || 0,
                  fiber: extractedMacros.fiber || 0,
                  kcal: extractedMacros.kcal || 0,
                  price: normalVar?.price || 0,
                  isCustomizable: isCustomizable,
                  variants: variantsData,
                  match: dish.match || dish.match_tag || null,
                  verified: dish.verified || false,
                  food_claims: dish.food_claims || [],
                  tags: dish.tags || [],
                });

                // Collect food claims for categories (only allowed food_claims, not regular categories)
                if (dish.food_claims && Array.isArray(dish.food_claims)) {
                  dish.food_claims.forEach((claim: string) => {
                    const trimmedClaim = claim.trim();
                    // Only add if it's in the allowed list
                    if (trimmedClaim && allowedFoodClaims.includes(trimmedClaim)) {
                      allFoodClaims.add(trimmedClaim);
                    }
                  });
                }
              });
            }
          });
        }

        // (Dynamic food claim categories REMOVED as per user request to use static categories only)
        const comboArray = dataRoot.combos || [];
        // NOTE: We don't add "Combos" as a category - only food_claims
        if (Array.isArray(comboArray) && comboArray.length > 0) {
          comboArray.forEach((combo: any) => {
            flattenedDishes.push({
              ...combo,
              category: 'Combos',
              id: combo.dish_id || combo._id || combo.id,
              name: combo.name || combo.dish_name,
              image: combo.image || combo.image_url || combo.dish_img_url || '',
              price: combo.price || 0,
              isVeg: combo.food_category === 'Vegetarian' || combo.is_veg === true,
              food_category: combo.food_category || (combo.isVeg || combo.is_veg ? 'Vegetarian' : 'Non-Vegetarian'),
              kcal: Math.round(combo.kcal || 0),
              protein: Math.round(combo.protein || 0),
              carb: Math.round(combo.carb || 0),
              fat: Math.round(combo.fat || 0),
              fiber: Math.round(combo.fiber || 0),
              food_claims: combo.food_claims || [],
            });

            // Collect food claims from combos too (only allowed food_claims)
            if (combo.food_claims && Array.isArray(combo.food_claims)) {
              combo.food_claims.forEach((claim: string) => {
                const trimmedClaim = claim.trim();
                // Only add if it's in the allowed list
                if (trimmedClaim && allowedFoodClaims.includes(trimmedClaim)) {
                  allFoodClaims.add(trimmedClaim);
                }
              });
            }
          });
        }

        const uniqueDishes = Array.from(new Map(flattenedDishes.map(item => [item.id, item])).values());

        // Log to debug: Check how many items have match values vs no match
        const itemsWithMatch = uniqueDishes.filter((item: any) => {
          const matchValue = item.match || item.match_tag;
          return matchValue === 'Best Match' || matchValue === 'Good Match';
        });
        const itemsWithoutMatch = uniqueDishes.filter((item: any) => {
          const matchValue = item.match || item.match_tag;
          return !matchValue || (matchValue !== 'Best Match' && matchValue !== 'Good Match' && matchValue !== 'No Match');
        });
        console.log('Menu Items Summary:', {
          total: uniqueDishes.length,
          withBestOrGoodMatch: itemsWithMatch.length,
          withoutMatch: itemsWithoutMatch.length,
          selectedCategory
        });

        setApiMenuItems(uniqueDishes);
        setApiCategories(fetchedCategories);

        // Set default selected category: "For You" if it exists, otherwise "All"
        // Preserve selection on updates (if valid), otherwise default to 'For You' or 'All'
        if (forceCategory && fetchedCategories.includes(forceCategory)) {
          setSelectedCategory(forceCategory);
        } else if (initialLoadDoneRef.current && selectedCategory && fetchedCategories.includes(selectedCategory)) {
          // Keep current selection
          setSelectedCategory(selectedCategory);
        } else if (fetchedCategories.includes('For You')) {
          setSelectedCategory('For You');
        } else if (fetchedCategories.includes('High Protein')) {
          // User requirement: default to High Protein if For You is not present/selected
          setSelectedCategory('High Protein');
        } else {
          setSelectedCategory('All');
        }

        setIsMenuLoaded(true);
        return isPersonalizedValue;
      }
      return false;
    } catch (e) {
      console.error('refreshAppData failed', e);
      return false;
    } finally {
      isProcessingRefresh.current = false;
    }
  };

  // Initialize and load session
  useEffect(() => {
    const initApp = async () => {
      // Prevent duplicate initialization calls (especially in Strict Mode)
      if (initializingRef.current) return;

      // If we've already done the initial full load and currentUserId didn't change, skip
      if (initialLoadDoneRef.current && currentUserId === getUserId()) return;

      initializingRef.current = true;

      try {
        let restroId = getRestroId();
        let userId = getUserId();
        let token = apiService.getAuthToken(); // Session token
        let mobileAuthToken = apiService.getMobileAuthToken(); // Mobile auth token

        console.warn('App Syncing...', { restroId, userId, hasToken: !!token, hasMobileAuth: !!mobileAuthToken });

        // Check if user is mobile authenticated (OTP verified)
        if (mobileAuthToken && userId) {
          console.log('User is mobile authenticated, setting isAuthenticated = true');
          setIsAuthenticated(true);
        }

        // Step 1: Ensure Session
        if (!token || !userId) {
          try {
            const response = await apiService.addWebUser();
            const newUserId = response.user_id || (response as any).data?.user_id || (response as any).web_user_id;
            if (newUserId) {
              userId = newUserId;
              setUserId(userId);
              setCurrentUserId(userId);
            }
          } catch (error) {
            console.error('Session fail:', error);
          }
        }

        // Step 3: Sync Cart
        let cartId = getCartId();
        console.log('Cart ID from localStorage:', cartId);

        if (cartId) {
          console.log('Setting activeCartId from localStorage:', cartId);
          setActiveCartId(cartId);
        } else if (userId && restroId) {
          try {
            console.log('Creating new cart...');
            const cartRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
            console.log('Cart created - Full Response:', cartRes);

            // Try multiple possible keys for cart_id
            const extractedCartId = cartRes.cart_id || (cartRes as any).data?.cart_id;
            console.log('Extracted cart ID:', extractedCartId);

            if (cartRes.success && extractedCartId) {
              console.log('Saving cart ID to localStorage:', extractedCartId);
              setCartId(extractedCartId);
              setActiveCartId(extractedCartId);
              console.log('Cart ID saved! Verifying:', getCartId());
            } else {
              console.error('Cart creation failed or no cart_id in response:', { success: cartRes.success, cartRes });
            }
          } catch (error) {
            console.error('Cart fail:', error);
          }
        }

        // Step 4: Fetch User Data & Nutrition Goals
        if (userId) {
          await refreshNutritionGoals(userId);
        }

        if (userId && restroId) {
          // Wait a bit to ensure isPersonalized state is updated after refreshNutritionGoals
          const isUserAlreadyPersonalized = await refreshAppData();
          if (isUserAlreadyPersonalized) {
            setIsPersonalized(true);
          }
        }

        initialLoadDoneRef.current = true;
      } finally {
        initializingRef.current = false;
      }
    };

    initApp();
  }, [currentUserId]);

  const cartNutrition = useMemo(() => cart.reduce((acc, item) => {
    acc.kcal += (item.kcal * item.quantity);
    acc.protein += (parseVal(item.protein) * item.quantity);
    acc.carb += (parseVal(item.carb) * item.quantity);
    acc.fat += (parseVal(item.fat) * item.quantity);
    acc.fiber += (parseVal(item.fiber) * item.quantity);
    return acc;
  }, { kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0 }), [cart]);

  const updateQuantity = async (uidOrId: string, delta: number) => {
    // Find item by uid first, then fallback to id (for calls from Menu)
    const existing = cart.find(c => c.uid === uidOrId) || cart.find(c => c.id === uidOrId);

    if (existing) {
      const newQty = Math.max(0, existing.quantity + delta);

      if (newQty === 0) {
        // Remove item if quantity becomes 0
        setCart(prev => prev.filter(c => c.uid !== existing.uid));
      } else {
        // Update ONLY the specific item using its UID
        setCart(prev => prev.map(c => c.uid === existing.uid ? { ...c, quantity: newQty } : c));
      }

      // Sync with backend
      if (activeCartId) {
        apiService.updateCartQuantity({
          cart_id: activeCartId,
          dishes: [{ dish_id: (existing as any).dish_id || existing.id, quantity: newQty }]
        })
          .then(() => refreshAppData(true))
          .catch(err => {
            console.error('Backend sync failed in updateQuantity:', err);
          });
      }
    }
  };

  const handleAddToCart = async (item: MenuItem) => {
    if (item.isCustomizable) {
      setItemToCustomize(item);
      setEditingUid(null);
      setCustomizationOrigin(appView);
      setAppView(AppView.CUSTOMIZE);
    }
    else {
      // For non-customizable items, try to find an exact match (same ID and no size/options)
      const existing = cart.find(c => c.id === item.id && !c.selectedSize);
      if (existing) {
        updateQuantity(existing.uid, 1);
      } else {
        // Extract default variant info safely
        const variants = item.variants || item.dish_variants || {};
        const normalVarGroup = variants.normal || {};
        const normalSizes = Object.keys(normalVarGroup);
        const firstSize = normalSizes[0] || 'regular';

        const otherVariantCats = Object.keys(variants).filter(k => k !== 'normal');
        const defaultOtherSelections: Record<string, string> = {};
        otherVariantCats.forEach(cat => {
          const keys = Object.keys(variants[cat]);
          if (keys.length > 0) defaultOtherSelections[cat] = keys[0];
        });

        // Ensure item has necessary properties before adding to cart
        const sanitizedItem: CartItem = {
          ...item,
          id: String(item.id || item._id || `dish_${Date.now()}`).trim(),
          name: String(item.name || 'Unnamed Item').trim(),
          image: String(item.image || '').trim(),
          price: Number(item.price) || 0,
          kcal: Number(item.kcal) || 0,
          protein: Number(item.protein) || 0,
          carb: Number(item.carb) || 0,
          fat: Number(item.fat) || 0,
          fiber: Number(item.fiber) || 0,
          uid: `${item.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          quantity: 1,
          selectedSize: firstSize,
          variantSelections: defaultOtherSelections,
          extras: []
        } as any;

        setCart(prev => [...prev, sanitizedItem]);

        // Sync with backend
        const userId = getUserId();
        const restroId = getRestroId();
        let currentCartId = activeCartId;

        // Auto-create cart if user is logged in but no active cart exists
        if (!currentCartId && userId && restroId) {
          try {
            console.warn('[handleAddToCart] Creating new cart session...');
            const cartRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
            currentCartId = cartRes.cart_id || (cartRes as any).data?.cart_id;
            if (currentCartId) {
              setActiveCartId(currentCartId);
              setCartId(currentCartId);
            }
          } catch (e) {
            console.error('[handleAddToCart] Failed to auto-create cart:', e);
          }
        }

        if (currentCartId && userId && restroId) {
          const isCombo = item.is_combo === true || item.category === 'Combos';
          const payload: any = {
            cart_id: currentCartId,
            user_id: userId,
            restro_id: restroId,
            dish_id: item.dish_id || item._id || item.id,
            quantity: 1
          };

          if (isCombo) {
            payload.is_combo = true;
          } else {
            payload.dish_type = 'normal';
            payload.dish_size = firstSize;
          }

          apiService.addToCart(payload)
            .then(res => {
              if (res.success) {
                refreshAppData(true);
              } else {
                console.error('[handleAddToCart] Backend rejection:', res.message);
              }
            })
            .catch(err => {
              console.error('[handleAddToCart] Backend sync error:', err);
            });
        }
      }
    }
  };

  const syncPersonalization = async (u: UserProfile, avoid?: string[]) => {
    const userId = getUserId();
    if (!userId) return;

    try {
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

      // Mapping for Activity Factors (UI -> API)
      const mapActivityToAPI = (activity: string | undefined): string | null => {
        if (!activity) return null;
        const mapping: Record<string, string> = {
          'Sedentary': 'Sedentary',
          'Light': 'Lightly active',
          'Moderate': 'Moderate',
          'Active': 'Moderate',
          'Very active': 'Very active',
          'Super active': 'Super active'
        };
        return mapping[activity] || null;
      };

      // Mapping for Goals (UI -> API)
      const mapGoalToAPI = (goal: string | undefined): string | null => {
        if (!goal) return null;
        const mapping: Record<string, string> = {
          'Fat loss': 'Weight Loss',
          'Weight Loss': 'Weight Loss',
          'Muscle gain': 'Muscle Gain',
          'Healthy eating': 'Healthy Eating',
          'Strength': 'Muscle Gain'
        };
        return mapping[goal] || null;
      };

      const formatDOB = (dobStr: string) => {
        if (!dobStr || dobStr === 'DD/MM/YYYY' || dobStr.includes('DD') || dobStr.includes('MM')) return null;

        const sep = dobStr.includes('/') ? '/' : (dobStr.includes('-') ? '-' : null);
        if (!sep) return null;

        const parts = dobStr.split(sep);
        if (parts.length < 3) return null;

        let day, month, year;

        if (parts[0].length === 4) {
          [year, month, day] = parts;
        } else {
          [day, month, year] = parts;
        }

        const d = day.padStart(2, '0');
        let m = "10";
        if (/^\d+$/.test(month)) {
          m = month.padStart(2, '0');
        } else {
          const mIdx = months.indexOf(month) + 1;
          m = mIdx > 0 ? mIdx.toString().padStart(2, '0') : null;
          if (!m) return null;
        }
        const y = year.length === 2 ? `19${year}` : (year.length === 4 ? year : null);
        if (!y) return null;

        return `${d}-${m}-${y}`;
      };

      const parseHeight = (h: string | number | undefined): { value: string | number; unit: 'feet' | 'cm' } | null => {
        // Handle case where h might be a number
        if (typeof h === 'number') {
          h = String(h);
        }
        if (!h || h === "Set your height..." || String(h).trim() === '') return null;

        const hStr = String(h).trim();



        // Check if the string contains a single quote (') which indicates feet/inches format
        // The picker creates: "5' 9"" format
        const singleQuoteChars = ["'", "'", "'"]; // Common single quote variations
        let singleQuoteIndex = -1;
        let quoteChar = '';

        for (const q of singleQuoteChars) {
          const idx = hStr.indexOf(q);
          if (idx >= 0) {
            singleQuoteIndex = idx;
            quoteChar = q;
            break;
          }
        }

        if (singleQuoteIndex >= 0) {
          // We found a single quote - this is feet/inches format
          const beforeQuote = hStr.substring(0, singleQuoteIndex).trim();
          const afterQuote = hStr.substring(singleQuoteIndex + 1).trim();

          // Extract feet (should be just digits before the quote)
          const feet = parseInt(beforeQuote.replace(/\D/g, ''), 10);

          // Extract inches (digits after the quote, ignoring any quote marks)
          const inchesStr = afterQuote.replace(/["""]/g, '').trim();
          const inches = parseInt(inchesStr.replace(/\D/g, ''), 10) || 0;



          // Validate: feet should be 1-10, inches should be 0-11
          if (!isNaN(feet) && !isNaN(inches) && feet >= 1 && feet <= 10 && inches >= 0 && inches < 12) {
            // Return height as string format per image: "feet'inches" (e.g., "9'7")
            const result = `${feet}'${inches}`;
            return { value: result, unit: 'feet' };
          } else {

          }
        }

        // Match cm format: "180 cm" or just "180" with cm
        const cmMatch = hStr.match(/(\d+)\s*cm/i);
        if (cmMatch) {
          const result = parseInt(cmMatch[1], 10);
          return { value: result, unit: 'cm' };
        }

        // IMPORTANT: If no unit indicators found (no single quote, no "cm"), 
        // we should NOT assume it's cm if it's just a plain number.
        // This could be a default value that shouldn't be used.
        // Only extract if it explicitly has "cm" in it.
        const allDigits = hStr.replace(/\D/g, '');
        if (allDigits && hStr.toLowerCase().includes('cm')) {
          const val = parseInt(allDigits, 10);
          if (val >= 100 && val <= 250) {
            return { value: val, unit: 'cm' };
          }
        }

        // If it's just a plain number with no unit, it's ambiguous
        // Could be a default value that shouldn't be used
        // Return null to prevent saving incorrect values
        if (allDigits && /^\d+$/.test(hStr.trim())) {
          return null;
        }

        return null;
      };

      const parseWeight = (w: string) => {
        if (!w || w === "Set your weight..." || w.trim() === '') return null;
        // Extract numeric value
        const val = parseFloat(w.replace(/[^\d.]/g, ''));
        if (!val || isNaN(val)) return null;

        // Check if weight is in Lbs and convert to Kg
        if (w.toLowerCase().includes('lbs') || w.toLowerCase().includes('lb')) {
          // Convert Lbs to Kg: 1 lb = 0.453592 kg
          return Math.round((val / 2.20462) * 10) / 10; // Round to 1 decimal
        }
        // Already in Kg or assume Kg
        return Math.round(val * 10) / 10; // Round to 1 decimal
      };

      // Helper function to check if a value is user-provided (not empty/placeholder/forced default)
      const isUserProvided = (value: any, fieldName: string): boolean => {
        if (value === null || value === undefined || value === '') return false;
        if (typeof value === 'string') {
          const trimmed = value.trim();
          if (trimmed === 'DD/MM/YYYY' || trimmed.includes('DD') || trimmed.includes('MM')) return false;
          if (trimmed === "Set your height..." || trimmed === "Set your weight...") return false;
        }
        return true;
      };

      // --- CASE 1 DEFAULTS ---
      const payload: any = {
        user_id: userId,
        gender: "Male",
        dob: "01-01-2008", // Age 18
        height: 170,
        height_unit: "cm",
        weight: 64,
        weight_unit: "kg",
        life_routine: "Moderate",
        goal: "Healthy Eating",
        hunger_level: "Normal",
        is_exercise: false,
        intensity: "Moderate",
        diet_preference: "Non vegetarian"
      };

      // --- COMBINED CASE 2, 3, 4 LOGIC ---
      const formattedDob = formatDOB(u.dob);
      // Apply defaults if gender or age is provided but height/weight are placeholders
      if (!isUserProvided(u.height, 'height') && !isUserProvided(u.weight, 'weight')) {
        const tempGender = isUserProvided(u.gender, 'gender') ? u.gender : "Male";
        const tempDob = formattedDob || "01-01-2008";
        const birthYear = parseInt(tempDob.split('-')[2]);
        const age = 2026 - birthYear;

        if (age >= 18) {
          if (tempGender === "Male") { payload.height = 170; payload.weight = 64; }
          else { payload.height = 158; payload.weight = 55; }
        } else {
          if (tempGender === "Male") {
            payload.height = Math.round(75 + 5.7 * age);
            payload.weight = Math.round(3.3 * age + 7);
          } else {
            payload.height = Math.round(74 + 5.0 * age);
            payload.weight = Math.round(3.0 * age + 6);
          }
        }
      }

      // --- INDIVIDUAL OVERWRITES ---
      if (isUserProvided(u.gender, 'gender')) {
        payload.gender = u.gender;
      }
      if (formattedDob && isUserProvided(u.dob, 'dob')) {
        payload.dob = formattedDob;
      }

      const hRes = parseHeight(u.height);
      if (hRes && isUserProvided(u.height, 'height')) {
        payload.height = hRes.value;
        payload.height_unit = hRes.unit;
      }

      const wVal = parseWeight(u.weight);
      if (wVal && isUserProvided(u.weight, 'weight')) {
        payload.weight = wVal;
      }

      const apiGoal = mapGoalToAPI(u.goal);
      if (apiGoal && isUserProvided(u.goal, 'goal')) {
        payload.goal = apiGoal;
      }

      const apiActivity = mapActivityToAPI(u.activity);
      if (apiActivity && isUserProvided(u.activity, 'activity')) {
        payload.life_routine = apiActivity;
      }

      if (hungerLevel && hungerLevel.trim() !== '') {
        payload.hunger_level = hungerLevel;
      } else if (u.hungerLevel) {
        payload.hunger_level = u.hungerLevel;
      }

      // 7. ALLERGIES
      const userAllergies = avoid || u.avoidIngredients || [];
      // Always include allergies to ensure backend is updated when clearing selections
      payload.allergies = userAllergies.length === 0 ? ['No Restrictions'] : userAllergies;

      // 8. HUNGER_LEVEL
      if (hungerLevel && hungerLevel.trim() !== '') {
        payload.hunger_level = hungerLevel;
      }

      await apiService.updateUserPersonalization(payload);

      // After successfully updating personalization, fetch the latest user data and update state
      try {
        const response = await apiService.getUserData({ user_id: userId });
        const userData = (response as any).user || (response as any).data || response;

        if (userData) {
          // Update user state with latest data from API
          const updatedUser: UserProfile = { ...user };

          if (userData.gender) updatedUser.gender = userData.gender;
          if (userData.dob) {
            const d = String(userData.dob);
            const sep = d.includes('-') ? '-' : (d.includes('/') ? '/' : null);
            if (sep) {
              const parts = d.split(sep);
              if (parts.length === 3) {
                let day, month, year;
                if (parts[0].length === 4) {
                  [year, month, day] = parts;
                } else {
                  [day, month, year] = parts;
                }
                updatedUser.dob = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
              }
            }
          }

          // Update height - preserve raw API values and unit (NO CONVERSION)
          const hVal = userData.height?.value !== undefined ? userData.height.value : userData.height;
          const hUnit = userData.height_unit || userData.height?.unit || 'cm';
          if (hVal !== undefined && hVal !== null && hVal !== '') {
            // Store raw API values for future syncing
            (updatedUser as any)._apiHeight = hVal;
            (updatedUser as any)._apiHeightUnit = hUnit;

            // NO CONVERSION - preserve the unit from API
            if (hUnit === 'feet' || hUnit === 'ft') {
              const hValStr = String(hVal);
              if (hValStr.includes("'")) {
                // Already in f'i format from API
                const [f, i] = hValStr.split("'");
                updatedUser.height = `${f}' ${i || 0}"`;
              } else {
                // Fallback for decimal feet
                const feet = Math.floor(parseFloat(hValStr));
                const inches = Math.round((parseFloat(hValStr) - feet) * 12);
                updatedUser.height = `${feet}' ${inches}"`;
              }
            } else {
              // Keep as cm - no conversion
              updatedUser.height = `${parseFloat(String(hVal))} cm`;
            }
          }

          // Update weight - preserve raw API values
          const wVal = userData.weight?.value !== undefined ? userData.weight.value : userData.weight;
          const wUnit = userData.weight_unit || userData.weight?.unit || 'Kg';
          if (wVal !== undefined && wVal !== null && wVal !== '') {
            // Store raw API values for future syncing
            (updatedUser as any)._apiWeight = wVal;
            (updatedUser as any)._apiWeightUnit = wUnit;

            // Convert to UI format for display
            updatedUser.weight = `${wVal} ${wUnit}`;
          }

          // Map activity from API
          if (userData.life_routine) {
            const mapActivityFromAPI = (apiActivity: string): string => {
              const mapping: Record<string, string> = {
                'Sedentary': 'Sedentary',
                'Lightly active': 'Light',
                'Moderate': 'Moderate',
                'Very active': 'Very active',
                'Super active': 'Super active'
              };
              return mapping[apiActivity] || apiActivity;
            };
            updatedUser.activity = mapActivityFromAPI(userData.life_routine);
          }

          // Map goal from API
          if (userData.goal) {
            const mapGoalFromAPI = (apiGoal: string): string => {
              const mapping: Record<string, string> = {
                'Weight Loss': 'Weight Loss',
                'Muscle Gain': 'Muscle gain',
                'Healthy Eating': 'Healthy eating'
              };
              return mapping[apiGoal] || apiGoal;
            };
            updatedUser.goal = mapGoalFromAPI(userData.goal);
          }

          // Update allergies
          if (userData.allergies && Array.isArray(userData.allergies)) {
            updatedUser.avoidIngredients = userData.allergies.filter((a: string) => a !== "No Restrictions");
          }

          // Update the user state with fresh data
          setUser(updatedUser);
        }
      } catch (fetchErr) {
        console.error('Failed to fetch updated user data:', fetchErr);
      }

      // After successfully updating personalization, fetch the latest goals
      await refreshNutritionGoals(userId);
    } catch (err) {
      console.error('Personalization Sync Failed:', err);
    }
  };

  const handlePersonalisationUpdate = async (u: UserProfile) => {
    // Store the original user selections in localStorage BEFORE API call
    if (typeof window !== 'undefined') {
      localStorage.setItem('fitshield_user_height', u.height || '');
      localStorage.setItem('fitshield_user_weight', u.weight || '');
    }
    setUser(u);
    await syncPersonalization(u);
    // Refresh menu data to get match values and updated categories
    // refreshAppData will also fetch latest user data and update isPersonalized status
    await refreshAppData(false, 'For You');
    setAppView(AppView.ONBOARDING_AVOID);
  };

  const handleAvoidComplete = async (avoid: string[]) => {
    setAvoidIngredients(avoid);

    const userId = getUserId();
    if (!userId) return;

    // IMPORTANT: When updating allergies, we should NOT fetch height/weight from API
    // because the API may have converted them to different units than what the user selected.
    // Instead, we preserve the existing user state values which have the correct format.

    // Build user profile from CURRENT state (not from API)
    // This preserves the height/weight in the format the user selected
    const currentUserProfile: UserProfile = { ...user };

    // Only update the allergies
    currentUserProfile.avoidIngredients = avoid;

    // Update user state
    setUser(currentUserProfile);

    // Sync with current user data (which has correct height/weight format)
    await syncPersonalization(currentUserProfile, avoid);

    setIsPersonalized(true);
    // Refresh menu data to get match values and updated categories (including "For You")
    await refreshAppData(false, 'For You');
    // Show personalization success screen
    setAppView(AppView.PERSONALIZED_SUCCESS);
    setOnboardingOrigin(null);
  };

  const renderAppContent = () => {
    const menuView = (
      <ViewMenu
        onSelect={setSelectedItem}
        onAdd={handleAddToCart}
        onCustomize={(item: any) => {
          setItemToCustomize(item);
          setEditingUid(null);
          setCustomizationOrigin(AppView.MENU);
          setAppView(AppView.CUSTOMIZE);
        }}
        updateQuantity={updateQuantity}
        cart={cart}
        cartCount={cartCount}
        onCheckout={() => setIsCartDrawerOpen(true)}
        onNavigateToCart={() => setAppView(AppView.ORDER_CART)}
        onEditGoal={() => setIsGoalModalOpen(true)}
        onTapHere={() => {
          setWantsPersonalization(true);
          setOnboardingOrigin(AppView.MENU);
          if (!isAuthenticated) {
            setLoginOrigin('MENU');
            setAppView(AppView.LOGIN);
          } else {
            setAppView(AppView.ONBOARDING_PERSONAL);
          }
        }}
        onProfile={() => setAppView(AppView.PROFILE)}
        nutritionGoal={nutritionGoal}
        cartNutrition={cartNutrition}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        menuItems={apiMenuItems}
        categories={apiCategories.length > 0 ? apiCategories : ['All']}
        isAuthenticated={isAuthenticated}
        isPersonalized={isPersonalized}
        showGoalCard={true}
        userName={userName}
        restaurantInfo={restaurantInfo}
      />
    );

    const orderCartView = (
      <ViewOrderCart
        cart={cart}
        cartCount={cartCount}
        uniqueItemCount={uniqueItemCount}
        onCheckout={async () => {
          console.log('SUMMARY Button Clicked - Debug:', { isAuthenticated, activeCartId, cartIdFromStorage: getCartId() });

          if (!isAuthenticated) {
            console.log('Not authenticated, starting login flow');
            setLoginOrigin('CART');
            setAppView(AppView.LOGIN);
          } else {
            // User is logged in, call confirm-order API
            const userId = getUserId();
            const restroId = getRestroId();
            let cartId = activeCartId || getCartId(); // Fallback to localStorage

            console.log('Authenticated, checking cart ID:', { userId, restroId, activeCartId, cartIdFromStorage: getCartId(), finalCartId: cartId });

            if (userId && restroId && !cartId && cart.length > 0) {
              console.warn('Cart ID missing during checkout, creating session now...');
              try {
                const cartRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
                cartId = cartRes.cart_id || (cartRes as any).data?.cart_id;
                if (cartId) {
                  setActiveCartId(cartId);
                  setCartId(cartId);
                  // Sync all current items to this new cart
                  console.log('Syncing all items to new cart:', cartId);
                  for (const item of cart) {
                    const isCombo = (item as any).is_combo === true || (item as any).category === 'Combos';
                    const payload: any = {
                      cart_id: cartId,
                      user_id: userId,
                      restro_id: restroId,
                      dish_id: item.dish_id || item._id || item.id,
                      quantity: item.quantity
                    };

                    if (isCombo) {
                      payload.is_combo = true;
                    } else {
                      payload.dish_type = 'normal';
                      payload.dish_size = (item as any).selectedSize || 'full';

                      // Selected Options
                      if (item.variantSelections && Object.keys(item.variantSelections).length > 0) {
                        payload.selected_options = Object.values(item.variantSelections).join(' ');
                      }

                      // Addons
                      if (item.extras && item.extras.length > 0 && item.addons) {
                        const addonPayload = item.extras.map((extraName: string) => {
                          const addon = item.addons.find((a: any) => (a.name || a.dish_name) === extraName);
                          const id = addon?.addon_id || addon?.id || addon?.dish_id || addon?._id;
                          if (!id) return null;
                          return { addon_id: id, quantity: 1 };
                        }).filter(Boolean);

                        if (addonPayload.length > 0) {
                          payload.addons = addonPayload;
                        }
                      }
                    }

                    await apiService.addToCart(payload);
                  }
                  refreshAppData(true);
                }
              } catch (err) {
                console.error('Emergency cart creation failed', err);
              }
            }

            if (userId && restroId && cartId) {
              try {
                console.log('Calling confirmOrder API with cartId:', cartId);
                const res = await apiService.confirmOrder({ cart_id: cartId, user_id: userId, restro_id: restroId });
                console.log('Confirm Order Response:', res);
                setOrderConfirmResponse(res);
                if (res.success) {
                  clearCartSession();
                  refreshAppData(true);
                }
                setAppView(AppView.ORDER_SUMMARY);
              } catch (err) {
                console.error('Order confirmation failed', err);
                setOrderConfirmResponse({ success: false, message: 'Order confirmation failed' });
                setAppView(AppView.ORDER_SUMMARY);
              }
            } else {
              console.error('Missing required IDs:', { userId, restroId, cartId });
              alert('Could not synchronize your cart. Please try adding an item again.');
            }
          }
        }}
        onBack={() => setAppView(AppView.MENU)}
        onEdit={(uid: string) => {
          setItemToCustomize(cart.find(c => c.uid === uid) || null);
          setEditingUid(uid);
          setAppView(AppView.CUSTOMIZE);
          setIsCartDrawerOpen(false);
        }}
        onAddRecommended={handleAddToCart}
        onEditGoal={() => setIsGoalModalOpen(true)}
        updateQuantity={updateQuantity}
        nutritionGoal={nutritionGoal}
        cartNutrition={cartNutrition}
        total={cart.reduce((acc, i) => acc + (i.price * i.quantity), 0)}
        menuItems={apiMenuItems}
        isAuthenticated={isAuthenticated}
        isPersonalized={isPersonalized}
        showGoalCard={true}
        onTapHere={() => {
          setWantsPersonalization(true);
          if (!isAuthenticated) {
            setLoginOrigin('MENU');
            setAppView(AppView.LOGIN);
          } else {
            setAppView(AppView.ONBOARDING_PERSONAL);
          }
        }}
      />
    );

    switch (appView) {
      case AppView.MENU: return menuView;
      case AppView.ORDER_CART: return orderCartView;
      case AppView.LOGIN: return (
        <>
          {loginOrigin === 'CART' ? orderCartView : menuView}
          <ViewLogin
            onNext={() => setAppView(AppView.OTP)}
            onBack={() => setAppView(loginOrigin === 'CART' ? AppView.ORDER_CART : AppView.MENU)}
            onPhoneChange={setLoginPhone}
            phoneValue={loginPhone}
            onSkip={() => setAppView(AppView.ONBOARDING_PERSONAL)}
          />
        </>
      );
      case AppView.OTP: return (
        <>
          {loginOrigin === 'CART' ? orderCartView : menuView}
          <ViewOTP
            phoneNumber={loginPhone}
            onVerified={async (uid, isExisting, verifiedPhone) => {
              setCurrentUserId(uid);
              setIsAuthenticated(true);

              const phoneToUse = verifiedPhone || loginPhone;
              // Set the phone number in user state immediately after verification
              setUser(prev => ({ ...prev, phoneOrEmail: phoneToUse }));

              // Always refresh user data (and goals) after identity verification to ensure we have latest status
              // returns true if user is already personalized
              return await refreshNutritionGoals(uid, true, phoneToUse);
            }}
            onVerify={async (isUserAlreadyPersonalized) => {
              if (loginOrigin === 'ORDER_SUMMARY' && activeCartId) {
                // User came from Order Summary "Confirm Order" button
                const userId = getUserId();
                const restroId = getRestroId();

                if (userId && restroId) {
                  try {
                    const res = await apiService.confirmOrder({ cart_id: activeCartId, user_id: userId, restro_id: restroId });
                    setOrderConfirmResponse(res);
                    if (res.success) clearCartSession();
                  } catch (e) {
                    console.error('Order confirm failed', e);
                    setOrderConfirmResponse({ success: false, message: 'Order confirmation failed' });
                  }
                }
                setAppView(AppView.ORDER_SUMMARY);
              } else if (loginOrigin === 'CART') {
                // User came from cart checkout - call confirm-order API
                const userId = getUserId();
                const restroId = getRestroId();
                let cartId = activeCartId || getCartId(); // Fallback to localStorage if state is null

                if (userId && restroId && !cartId && cart.length > 0) {
                  try {
                    const cartRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
                    cartId = cartRes.cart_id || (cartRes as any).data?.cart_id;
                    if (cartId) {
                      setActiveCartId(cartId);
                      setCartId(cartId);
                      // Sync items
                      for (const item of cart) {
                        const isCombo = (item as any).is_combo === true || (item as any).category === 'Combos';
                        const payload: any = {
                          cart_id: cartId,
                          user_id: userId,
                          restro_id: restroId,
                          dish_id: item.dish_id || item._id || item.id,
                          quantity: item.quantity
                        };

                        if (isCombo) {
                          payload.is_combo = true;
                        } else {
                          payload.dish_type = 'normal';
                          payload.dish_size = (item as any).selectedSize || 'full';

                          // Selected Options
                          if (item.variantSelections && Object.keys(item.variantSelections).length > 0) {
                            payload.selected_options = Object.values(item.variantSelections).join(' ');
                          }

                          // Addons
                          if (item.extras && item.extras.length > 0 && item.addons) {
                            const addonPayload = item.extras.map((extraName: string) => {
                              const addon = item.addons.find((a: any) => (a.name || a.dish_name) === extraName);
                              const id = addon?.addon_id || addon?.id || addon?.dish_id || addon?._id;
                              if (!id) return null;
                              return { addon_id: id, quantity: 1 };
                            }).filter(Boolean);

                            if (addonPayload.length > 0) {
                              payload.addons = addonPayload;
                            }
                          }
                        }

                        await apiService.addToCart(payload);
                      }
                    }
                  } catch (err) {
                    console.error('❌ OTP cart creation failed', err);
                  }
                }

                if (userId && restroId && cartId) {
                  try {
                    const res = await apiService.confirmOrder({ cart_id: cartId, user_id: userId, restro_id: restroId });
                    setOrderConfirmResponse(res);
                    if (res.success) clearCartSession();
                  } catch (e) {
                    console.error('❌ Order confirm failed', e);
                    setOrderConfirmResponse({ success: false, message: 'Order confirmation failed' });
                  }
                } else {
                  console.error('❌ Missing required IDs:', { userId, restroId, cartId });
                }
                setAppView(AppView.ORDER_SUMMARY);
              } else if (wantsPersonalization) {
                // User clicked "Tap Here" and wants personalization
                if (isUserAlreadyPersonalized) {
                  // Ensure menu is fully refreshed with personalization before showing Welcome Back
                  await refreshAppData(false, 'For You');
                  setAppView(AppView.MENU);
                  setCurrentStage('WELCOME_BACK');
                } else {
                  setAppView(onboardingOrigin === AppView.PROFILE ? AppView.PROFILE : AppView.ONBOARDING_PERSONAL);
                }
              } else {
                // Default login flow
                if (isUserAlreadyPersonalized) {
                  await refreshAppData(false, 'For You');
                  setCurrentStage('WELCOME_BACK');
                }
                setAppView(AppView.MENU);
              }
              setLoginOrigin(null);
            }} onBack={() => setAppView(AppView.LOGIN)} />
        </>
      );
      case AppView.ONBOARDING_PERSONAL: return <ViewPersonalisation user={user} restaurantInfo={restaurantInfo} onUpdate={handlePersonalisationUpdate} onBack={() => { setAppView(onboardingOrigin === AppView.PROFILE ? AppView.PROFILE : AppView.MENU); setOnboardingOrigin(null); }} showSkip={onboardingOrigin !== AppView.PROFILE} />;
      case AppView.ONBOARDING_AVOID: return <ViewAvoidIngredients initialAvoid={avoidIngredients} restaurantInfo={restaurantInfo} onComplete={handleAvoidComplete} onBack={() => setAppView(onboardingOrigin === AppView.PROFILE ? AppView.PROFILE : AppView.ONBOARDING_PERSONAL)} showSkip={onboardingOrigin !== AppView.PROFILE} />;
      case AppView.CUSTOMIZE:
        const backgroundView = (customizationOrigin === AppView.ORDER_CART || editingUid) ? orderCartView : menuView;
        return (
          <>
            {backgroundView}
            {itemToCustomize ? (<ViewCustomize
              item={itemToCustomize}
              editingUid={editingUid}
              onBack={() => {
                setAppView(editingUid || customizationOrigin === AppView.ORDER_CART ? AppView.ORDER_CART : AppView.MENU);
                setEditingUid(null);
                setCustomizationOrigin(null);
              }}
              onConfirm={async (customized: any) => {
                const userId = getUserId();
                const restroId = getRestroId();
                const finalizedItem = { ...itemToCustomize, ...customized, uid: editingUid || Math.random().toString(), quantity: 1 } as any;

                if (editingUid) {
                  setCart(cart.map(c => c.uid === editingUid ? finalizedItem : c));
                } else {
                  setCart([...cart, finalizedItem]);
                }

                // Sync with backend
                let currentCartId = activeCartId;
                if (!currentCartId && userId && restroId) {
                  try {
                    console.warn('📡 [Customize] No active cart, creating new one...');
                    const cartRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
                    const extracted = cartRes.cart_id || (cartRes as any).data?.cart_id;
                    if (extracted) {
                      currentCartId = extracted;
                      setActiveCartId(extracted);
                      setCartId(extracted);
                    }
                  } catch (e) {
                    console.error('Failed to create cart on the fly in Customize', e);
                  }
                }

                if (currentCartId && userId && restroId) {
                  console.warn('🛒 Calling add-cart (Customized) for:', finalizedItem.name);
                  const isCombo = finalizedItem.is_combo === true || finalizedItem.category === 'Combos';
                  const payload: any = {
                    cart_id: currentCartId,
                    user_id: userId,
                    restro_id: restroId,
                    dish_id: finalizedItem.dish_id || finalizedItem._id || finalizedItem.id,
                    quantity: 1
                  };

                  if (isCombo) {
                    payload.is_combo = true;
                  } else {
                    payload.dish_type = 'normal';
                    payload.dish_size = customized.selectedSize || 'full';

                    // Selected Options
                    if (customized.variantSelections && Object.keys(customized.variantSelections).length > 0) {
                      payload.selected_options = Object.values(customized.variantSelections).join(' ');
                    }

                    // Addons
                    if (customized.extras && customized.extras.length > 0 && itemToCustomize.addons) {
                      const addonPayload = customized.extras.map((extraName: string) => {
                        const addon = itemToCustomize.addons.find((a: any) => (a.name || a.dish_name) === extraName);
                        const id = addon?.addon_id || addon?.id || addon?.dish_id || addon?._id;
                        if (!id) return null;
                        return { addon_id: id, quantity: 1 };
                      }).filter(Boolean);

                      if (addonPayload.length > 0) {
                        payload.addons = addonPayload;
                      }
                    }
                  }

                  apiService.addToCart(payload).then(() => refreshAppData(true))
                    .catch(err => console.error('Custom sync failed', err));
                }

                setAppView(editingUid || customizationOrigin === AppView.ORDER_CART ? AppView.ORDER_CART : AppView.MENU);
                setEditingUid(null);
                setCustomizationOrigin(null);
              }} />) : null}
          </>
        );
      case AppView.ORDER_CART: return orderCartView;
      case AppView.ORDER_SUMMARY: return <ViewOrderSummary cart={cart} onAddMore={() => setAppView(AppView.MENU)} onBack={() => {
        if (orderConfirmResponse?.success) {
          setAppView(AppView.MENU);
        } else {
          setAppView(AppView.ORDER_CART);
        }
      }} onTips={() => setAppView(AppView.TIPS)} onExit={() => { clearCartSession(); setAppView(AppView.MENU); }}
        apiResponse={orderConfirmResponse}
        onConfirm={async () => {
          if (!orderConfirmResponse?.success) {
            const userId = getUserId();
            const restroId = getRestroId();
            const cartId = activeCartId || getCartId();
            if (userId && restroId && cartId) {
              try {
                const res = await apiService.confirmOrder({ cart_id: cartId, user_id: userId, restro_id: restroId });
                setOrderConfirmResponse(res);
                if (res.success) clearCartSession();
              } catch (e) {
                setOrderConfirmResponse({ success: false, message: 'Retry failed' });
              }
            }
          }
        }}
      />;
      case AppView.TIPS: return <ViewTips onBack={() => setAppView(AppView.ORDER_SUMMARY)} nutrientNotifications={orderConfirmResponse?.data?.nutrient_notifications || orderConfirmResponse?.nutrient_notifications} />;
      case AppView.UNDERSTANDING_NEEDS: return <ViewUnderstandingNeeds onComplete={() => setAppView(AppView.MATCHING_MENU)} />;
      case AppView.MATCHING_MENU: return <ViewMatchingMenu onComplete={() => setAppView(AppView.MENU)} />;
      case AppView.PERSONALIZED_SUCCESS: return <ViewPersonalizedSuccess onComplete={() => setAppView(AppView.UNDERSTANDING_NEEDS)} />;
      case AppView.PROFILE: return <ViewProfile user={{ ...user, phoneOrEmail: user.phoneOrEmail || loginPhone }} userName={userName} onSaveName={async (name: string) => {
        setUserName(name);
        const userId = getUserId();
        if (userId) {
          try {
            await refreshNutritionGoals(userId);
          } catch (err) {
            console.error('Failed to refresh user data after name update:', err);
          }
        }
      }} onBack={() => setAppView(AppView.MENU)} onNavigate={(view: AppView) => { setOnboardingOrigin(AppView.PROFILE); setAppView(view); }} onLogout={() => { resetSession(); setCart([]); setAppView(AppView.MENU); }} />;
      default: return null;
    }
  };

  if (isOffline) return <ViewNoInternet onRetry={() => window.location.reload()} />;
  if (currentStage === 'HUNGER') return <ViewHunger onSelect={(level) => { setHungerLevel(level); setCurrentStage('SMART_READY'); }} />;
  if (currentStage === 'SMART_READY') return <ViewSmartReady onComplete={() => setCurrentStage('APP')} isLoaded={isMenuLoaded} />;
  if (currentStage === 'WELCOME_BACK') return <ViewWelcomeBack onComplete={() => setCurrentStage('APP')} />;

  return (
    <div className="max-w-full mx-auto min-h-screen bg-black text-white font-sans overflow-x-hidden relative">
      {renderAppContent()}

      {currentStage === 'APP' && appView === AppView.MENU && (
        <div className={`fixed ${cartCount > 0 && !searchQuery ? 'bottom-28' : 'bottom-10'} left-1/2 -translate-x-1/2 z-[151] transition-all`}>
          <button onClick={() => setIsCategoryListOpen(true)} className="bg-[#CECECE] text-[#242424] shadow-[0px_0px_10px_0px_#000000] w-[100px] h-[32px] rounded-[8px] pt-[8px] pr-[18px] pb-[8px] pl-[18px] flex items-center space-x-2 active:scale-90 transition-all border border-black/5">
            <span><svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M7.64592 0.400391H7.63376C7.49648 0.400391 7.38512 0.511911 7.38512 0.649191V4.03879C7.38646 4.09932 7.36647 4.15838 7.32865 4.20565C7.29083 4.25293 7.23758 4.28539 7.17824 4.29735C7.14256 4.3034 7.10598 4.3016 7.07107 4.29206C7.03616 4.28252 7.00375 4.26548 6.9761 4.24213C6.94845 4.21877 6.92623 4.18967 6.91098 4.15684C6.89574 4.12402 6.88784 4.08826 6.88784 4.05207V0.662471C6.88919 0.601969 6.86922 0.542918 6.83143 0.495651C6.79364 0.448383 6.74043 0.415909 6.68112 0.403911C6.64544 0.39786 6.60886 0.399666 6.57395 0.409204C6.53904 0.418742 6.50663 0.435782 6.47898 0.459135C6.45133 0.482488 6.42911 0.511593 6.41386 0.544418C6.39862 0.577243 6.39072 0.612999 6.39072 0.649191V4.03879C6.39206 4.09932 6.37207 4.15838 6.33425 4.20565C6.29643 4.25293 6.24318 4.28539 6.18384 4.29735C6.14816 4.3034 6.11158 4.3016 6.07667 4.29206C6.04176 4.28252 6.00935 4.26548 5.9817 4.24213C5.95405 4.21877 5.93183 4.18967 5.91658 4.15684C5.90134 4.12402 5.89344 4.08826 5.89344 4.05207V0.662471C5.89478 0.601946 5.87479 0.542877 5.83697 0.495607C5.79915 0.448336 5.7459 0.415876 5.68656 0.403911C5.65089 0.397886 5.61433 0.399711 5.57944 0.409261C5.54455 0.418811 5.51216 0.435855 5.48452 0.459206C5.45689 0.482556 5.43469 0.511652 5.41945 0.544464C5.40422 0.577276 5.39632 0.613015 5.39632 0.649191V4.03879C5.39766 4.09932 5.37767 4.15838 5.33985 4.20565C5.30203 4.25293 5.24878 4.28539 5.18944 4.29735C5.15376 4.3034 5.11718 4.3016 5.08227 4.29206C5.04736 4.28252 5.01495 4.26548 4.9873 4.24213C4.95965 4.21877 4.93743 4.18967 4.92218 4.15684C4.90694 4.12402 4.89904 4.08826 4.89904 4.05207V0.649031C4.89904 0.511911 4.78768 0.400551 4.6504 0.400551H4.63824C4.57452 0.400431 4.51319 0.424844 4.46699 0.468725C4.42078 0.512606 4.39324 0.572588 4.39008 0.636231C4.35824 1.28583 4.27344 3.13175 4.27344 4.30087C4.27344 4.95175 4.62608 5.55143 5.19472 5.86791C5.29206 5.91993 5.37687 5.99259 5.4432 6.08081C5.50952 6.16902 5.55578 6.27067 5.57872 6.37863C5.80432 7.53511 5.74608 8.99751 5.16496 14.3898C5.07376 15.2354 5.57168 15.6004 6.14208 15.6004C6.71248 15.6004 7.2104 15.2354 7.1192 14.3898C6.53808 8.99751 6.47968 7.53511 6.70544 6.37863C6.72837 6.27066 6.77462 6.16901 6.84095 6.0808C6.90728 5.99258 6.99209 5.91992 7.08944 5.86791C7.36873 5.71253 7.60141 5.48532 7.76339 5.2098C7.92537 4.93428 8.01076 4.62048 8.01072 4.30087C8.01072 3.13175 7.92592 1.28583 7.89408 0.636231C7.89095 0.57256 7.86343 0.512537 7.81722 0.468623C7.77101 0.424708 7.70967 0.400273 7.64592 0.400391ZM10.5902 0.678151C9.79184 1.45047 9.10064 2.80823 9.02736 5.05495C8.99728 5.97703 9.04944 6.37719 9.20512 6.88151C9.27334 7.13509 9.39984 7.36923 9.57453 7.56529C9.74923 7.76135 9.96729 7.9139 10.2114 8.01079C10.2883 8.0442 10.3518 8.10253 10.3915 8.1764C10.4313 8.25026 10.445 8.33536 10.4306 8.41799C10.2037 12.0543 10.2342 13.5967 10.4219 14.7745C10.6102 15.9561 11.715 15.742 11.7157 14.9333L11.7262 1.08183C11.7267 0.459431 11.1557 0.131111 10.5902 0.678151Z" fill="#242424" />
            </svg>
            </span><span className="font-semibold text-[14px] leading-none tracking-normal">Menu</span>
          </button>
        </div>
      )}

      {selectedItem && <ViewItemDetail item={selectedItem} onBack={() => setSelectedItem(null)} onAdd={handleAddToCart} />}
      {isGoalModalOpen && <ViewEditGoal currentGoal={nutritionGoal} user={user} onSave={async (g: NutritionGoal) => {
        setNutritionGoal(g);
        setIsGoalModalOpen(false);
        const userId = getUserId();
        if (userId) {
          try {
            await apiService.updateUserGoal({
              user_id: userId,
              kcal: g.kcal,
              protein: g.protein,
              carbs: g.carb,
              fats: g.fat,
              fiber: g.fiber || 18
            });
          } catch (err) { console.error('Goal sync failed', err); }
        }
      }} onClose={() => setIsGoalModalOpen(false)} />}
      {isCartDrawerOpen && <ViewCartDrawer cart={cart} cartCount={cartCount} total={cart.reduce((acc, i) => acc + (i.price * i.quantity), 0)} onClose={() => setIsCartDrawerOpen(false)} onContinue={() => { setIsCartDrawerOpen(false); setAppView(AppView.ORDER_CART); }} updateQuantity={updateQuantity} onEdit={(uid: string) => { setItemToCustomize(cart.find(c => c.uid === uid) || null); setEditingUid(uid); setAppView(AppView.CUSTOMIZE); setIsCartDrawerOpen(false); }} onAddMore={() => setIsCartDrawerOpen(false)} />}
      {isCategoryListOpen && <ViewCategoryList categories={apiCategories.length > 0 ? apiCategories : ['All']} menuItems={apiMenuItems} selectedCategory={selectedCategory} onSelect={(cat: string) => { setSelectedCategory(cat); setIsCategoryListOpen(false); setSearchQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }} onClose={() => setIsCategoryListOpen(false)} />}
    </div>
  );
}