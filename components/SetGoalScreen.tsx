import React, { useState, useEffect } from 'react';
import { UserProfile } from '../types';

interface SetGoalScreenProps {
  currentGoal: any;
  user: UserProfile;
  onSave: (goal: any) => void;
  onClose: () => void;
  getUserComputationData: (user: UserProfile) => any;
}

const MacroSlider = ({ label, value, unit, min = 0, max = 500, onChange }: { label: string; value: number; unit: string; min?: number; max?: number; onChange: (val: number) => void }) => {
  const validMin = Math.max(0, Math.round(min || 0));
  const validMax = Math.max(validMin + 1, Math.round(max || 500));
  const validValue = Math.round(Math.max(validMin, Math.min(validMax, value || 0)));
  const range = validMax - validMin;
  const percentage = range > 0 ? ((validValue - validMin) / range) * 100 : 0;

  return (
    <div className="flex items-center gap-4 w-full">
      <span className="text-white text-[14px] font-bold w-12" style={{ fontFamily: 'Quicksand' }}>{label}</span>
      <div className="relative flex-1 h-[18px] flex items-center">
        <div className="absolute w-full h-3 bg-[#1B1B1C] rounded-full shadow-inner"></div>
        <div
          className="absolute h-3 bg-[#67C45F] rounded-full shadow-inner"
          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
        ></div>
        <input
          type="range"
          inputMode="none"
          min={validMin}
          max={validMax}
          step="1"
          value={isNaN(validValue) ? 0 : validValue}
          onChange={(e) => onChange(Math.round(parseInt(e.target.value) || 0))}
          className="absolute w-full opacity-0 cursor-pointer z-10"
        />
        <div
          className="absolute w-[18px] h-[18px] bg-[#D9D9D9] rounded-full shadow-md border border-[#2F2F2F] pointer-events-none"
          style={{ left: `calc(${Math.min(100, Math.max(0, percentage))}% - 9px)` }}
        ></div>
      </div>
      <span className="text-[#CCC] text-[14px] font-medium w-8 text-right" style={{ fontFamily: 'Quicksand' }}>{isNaN(validValue) ? 0 : validValue}{unit}</span>
    </div>
  );
};

export default function SetGoalScreen({ currentGoal, user, onSave, onClose, getUserComputationData }: SetGoalScreenProps) {
  const MAX_KCAL = 5000;
  const KCAL = {
    protein: 4.1,
    carbs: 3.75,
    fat: 8.8,
  };

  const macroPresets = {
    'Balanced': { protein: 0.25, carbs: 0.50, fat: 0.25 },
    'Low fat': { protein: 0.275, carbs: 0.525, fat: 0.20 },
    'Low carbs': { protein: 0.30, carbs: 0.40, fat: 0.30 },
    'High Protein': { protein: 0.35, carbs: 0.425, fat: 0.225 },
  };

  const getMacroRanges = (totalCalories: number) => {
    const data = getUserComputationData(user);
    const numWeight = data.weight || 70;
    const g = (data.goal || '').toLowerCase();

    // Adjusted for a single meal (approx 1/3 of daily needs)
    let proteinMin = Math.max(20, (numWeight * 0.83) / 3);
    const proteinFromCalories = (0.1 * (totalCalories || 0)) / KCAL.protein;
    if (proteinFromCalories > proteinMin) {
      proteinMin = proteinFromCalories;
    }
    if (g.includes('gain') || g.includes('muscle')) {
      proteinMin = Math.max(proteinMin, (numWeight * 1.0) / 3);
    }
    const proteinMax = (0.50 * (totalCalories || 600)) / KCAL.protein;

    const fatMin = (0.15 * (totalCalories || 600)) / KCAL.fat;
    const fatMax = (0.45 * (totalCalories || 600)) / KCAL.fat;

    const carbMin = (0.30 * (totalCalories || 600)) / KCAL.carbs;
    const carbMax = Math.max(carbMin + 1, ((totalCalories || 600) - proteinMin * KCAL.protein - fatMin * KCAL.fat) / KCAL.carbs);

    return {
      protein: { min: proteinMin, max: Math.max(proteinMin + 1, proteinMax) },
      carbs: { min: carbMin, max: carbMax },
      fat: { min: fatMin, max: Math.max(fatMin + 1, fatMax) },
    };
  };

  const ensureValidRange = (min: number, max: number) => {
    const vMin = Math.max(0, Math.round(min || 0));
    const vMax = Math.max(vMin + 20, Math.round(max || 500));
    return { min: vMin, max: vMax };
  };

  const initializeGoal = () => {
    // Check if currentGoal has values (even if 100 Kcal)
    if (currentGoal?.kcal && currentGoal.kcal > 0 && currentGoal.protein && currentGoal.carb && currentGoal.fat) {
      return {
        kcal: currentGoal.kcal,
        protein: Math.round(currentGoal.protein),
        carb: Math.round(currentGoal.carb),
        fat: Math.round(currentGoal.fat)
      };
    }

    // Fallback only if currentGoal is missing
    const defaultKcal = (currentGoal?.kcal && currentGoal.kcal > 0) ? currentGoal.kcal : 600;
    const rawRanges = getMacroRanges(defaultKcal);
    const preset = macroPresets['Balanced'];

    let protein = (preset.protein * defaultKcal) / KCAL.protein;
    let carbs = (preset.carbs * defaultKcal) / KCAL.carbs;
    let fat = (preset.fat * defaultKcal) / KCAL.fat;

    protein = Math.min(Math.max(protein, rawRanges.protein.min), rawRanges.protein.max);
    carbs = Math.min(Math.max(carbs, rawRanges.carbs.min), rawRanges.carbs.max);
    fat = Math.min(Math.max(fat, rawRanges.fat.min), rawRanges.fat.max);

    return {
      kcal: defaultKcal,
      protein: Math.round(protein),
      carb: Math.round(carbs),
      fat: Math.round(fat)
    };
  };

  const [goal, setGoal] = useState(initializeGoal);
  const [selectedGoal, setSelectedGoal] = useState('Balanced');
  const [isInputFocused, setIsInputFocused] = useState(false);

  const applyPreset = (presetName: string) => {
    setSelectedGoal(presetName);
    const totalCalories = goal.kcal > 0 ? goal.kcal : 600;
    const ranges = getMacroRanges(totalCalories);
    const preset = macroPresets[presetName as keyof typeof macroPresets];

    let protein = (preset.protein * totalCalories) / KCAL.protein;
    let carbs = (preset.carbs * totalCalories) / KCAL.carbs;
    let fat = (preset.fat * totalCalories) / KCAL.fat;

    protein = Math.min(Math.max(protein, ranges.protein.min), ranges.protein.max);
    carbs = Math.min(Math.max(carbs, ranges.carbs.min), ranges.carbs.max);
    fat = Math.min(Math.max(fat, ranges.fat.min), ranges.fat.max);

    setGoal({
      ...goal,
      kcal: totalCalories,
      protein: Math.round(protein),
      carb: Math.round(carbs),
      fat: Math.round(fat)
    });
  };

  const handleKcalChange = (val: string) => {
    const kcal = Math.min(MAX_KCAL, parseInt(val.replace(/\D/g, '')) || 0);

    setGoal(prev => {
      if (kcal < 1) return { ...prev, kcal };

      if (selectedGoal && macroPresets[selectedGoal as keyof typeof macroPresets]) {
        const ranges = getMacroRanges(kcal);
        const preset = macroPresets[selectedGoal as keyof typeof macroPresets];

        let p = Math.min(Math.max((preset.protein * kcal) / KCAL.protein, ranges.protein.min), ranges.protein.max);
        let c = Math.min(Math.max((preset.carbs * kcal) / KCAL.carbs, ranges.carbs.min), ranges.carbs.max);
        let f = Math.min(Math.max((preset.fat * kcal) / KCAL.fat, ranges.fat.min), ranges.fat.max);

        return { kcal, protein: Math.round(p), carb: Math.round(c), fat: Math.round(f) };
      } else {
        const ratio = prev.kcal > 0 ? kcal / prev.kcal : 1;
        const ranges = getMacroRanges(kcal);

        let p = Math.min(Math.max((prev.protein || 0) * ratio, ranges.protein.min), ranges.protein.max);
        let c = Math.min(Math.max((prev.carb || 0) * ratio, ranges.carbs.min), ranges.carbs.max);
        let f = Math.min(Math.max((prev.fat || 0) * ratio, ranges.fat.min), ranges.fat.max);

        // Safety check if scaling failed (resulted in NaN)
        if (isNaN(p) || isNaN(c) || isNaN(f)) {
          const preset = macroPresets['Balanced'];
          p = (preset.protein * kcal) / KCAL.protein;
          c = (preset.carbs * kcal) / KCAL.carbs;
          f = (preset.fat * kcal) / KCAL.fat;
          p = Math.min(Math.max(p, ranges.protein.min), ranges.protein.max);
          c = Math.min(Math.max(c, ranges.carbs.min), ranges.carbs.max);
          f = Math.min(Math.max(f, ranges.fat.min), ranges.fat.max);
        }

        return { kcal, protein: Math.round(p), carb: Math.round(c), fat: Math.round(f) };
      }
    });
  };

  const slideProtein = (value: number) => {
    const calorieNeeded = goal.kcal;
    const ranges = getMacroRanges(calorieNeeded);
    let protein = Number(value);
    let remaining = calorieNeeded - protein * KCAL.protein;

    const denom = (goal.carb * KCAL.carbs + goal.fat * KCAL.fat) || 1;
    let carbs = (remaining * (goal.carb || 0)) / denom;
    let fat = (remaining * (goal.fat || 0)) / denom;

    if (fat < ranges.fat.min) {
      fat = ranges.fat.min;
      carbs = (remaining - fat * KCAL.fat) / KCAL.carbs;
    } else if (fat > ranges.fat.max) {
      fat = ranges.fat.max;
      carbs = (remaining - fat * KCAL.fat) / KCAL.carbs;
    }

    if (carbs < ranges.carbs.min) {
      carbs = ranges.carbs.min;
      fat = (remaining - carbs * KCAL.carbs) / KCAL.fat;
      if (fat < ranges.fat.min) {
        fat = ranges.fat.min;
        protein = (calorieNeeded - carbs * KCAL.carbs - fat * KCAL.fat) / KCAL.protein;
      }
    } else if (carbs > ranges.carbs.max) {
      carbs = ranges.carbs.max;
      fat = (remaining - carbs * KCAL.carbs) / KCAL.fat;
      if (fat > ranges.fat.max) {
        fat = ranges.fat.max;
        protein = (calorieNeeded - carbs * KCAL.carbs - fat * KCAL.fat) / KCAL.protein;
      }
    }

    setGoal(prev => ({
      ...prev,
      protein: Math.round(Math.min(Math.max(protein, ranges.protein.min), ranges.protein.max)),
      carb: Math.round(Math.min(Math.max(carbs, ranges.carbs.min), ranges.carbs.max)),
      fat: Math.round(Math.min(Math.max(fat, ranges.fat.min), ranges.fat.max))
    }));
    setSelectedGoal('');
  };

  const slideCarb = (value: number) => {
    const calorieNeeded = goal.kcal;
    const ranges = getMacroRanges(calorieNeeded);
    let carbs = Number(value);
    let remaining = calorieNeeded - carbs * KCAL.carbs;
    let fat = (remaining - (goal.protein || 0) * KCAL.protein) / KCAL.fat;
    let protein = goal.protein || 0;

    if (fat < ranges.fat.min) {
      fat = ranges.fat.min;
      protein = (remaining - fat * KCAL.fat) / KCAL.protein;
      if (protein < ranges.protein.min) {
        protein = ranges.protein.min;
        carbs = (calorieNeeded - protein * KCAL.protein - fat * KCAL.fat) / KCAL.carbs;
      }
    } else if (fat > ranges.fat.max) {
      fat = ranges.fat.max;
      protein = (remaining - fat * KCAL.fat) / KCAL.protein;
      if (protein > ranges.protein.max) {
        protein = ranges.protein.max;
        carbs = (calorieNeeded - protein * KCAL.protein - fat * KCAL.fat) / KCAL.carbs;
      }
    }

    setGoal(prev => ({
      ...prev,
      protein: Math.round(Math.min(Math.max(protein, ranges.protein.min), ranges.protein.max)),
      carb: Math.round(Math.min(Math.max(carbs, ranges.carbs.min), ranges.carbs.max)),
      fat: Math.round(Math.min(Math.max(fat, ranges.fat.min), ranges.fat.max))
    }));
    setSelectedGoal('');
  };

  const slideFat = (value: number) => {
    const calorieNeeded = goal.kcal;
    const ranges = getMacroRanges(calorieNeeded);
    let fat = Number(value);
    let remaining = calorieNeeded - fat * KCAL.fat;

    const denom = ((goal.carb || 0) * KCAL.carbs + (goal.protein || 0) * KCAL.protein) || 1;
    let carbs = (remaining * (goal.carb || 0)) / denom;
    let protein = (remaining * (goal.protein || 0)) / denom;

    if (protein < ranges.protein.min) {
      protein = ranges.protein.min;
      carbs = (remaining - protein * KCAL.protein) / KCAL.carbs;
    } else if (protein > ranges.protein.max) {
      protein = ranges.protein.max;
      carbs = (remaining - protein * KCAL.protein) / KCAL.carbs;
    }

    if (carbs < ranges.carbs.min) {
      carbs = ranges.carbs.min;
      protein = (remaining - carbs * KCAL.carbs) / KCAL.protein;
      if (protein < ranges.protein.min) {
        protein = ranges.protein.min;
        fat = (calorieNeeded - carbs * KCAL.carbs - protein * KCAL.protein) / KCAL.fat;
      }
    } else if (carbs > ranges.carbs.max) {
      carbs = ranges.carbs.max;
      protein = (remaining - carbs * KCAL.carbs) / KCAL.protein;
      if (protein > ranges.protein.max) {
        protein = ranges.protein.max;
        fat = (calorieNeeded - carbs * KCAL.carbs - protein * KCAL.protein) / KCAL.fat;
      }
    }

    setGoal(prev => ({
      ...prev,
      protein: Math.round(Math.min(Math.max(protein, ranges.protein.min), ranges.protein.max)),
      carb: Math.round(Math.min(Math.max(carbs, ranges.carbs.min), ranges.carbs.max)),
      fat: Math.round(Math.min(Math.max(fat, ranges.fat.min), ranges.fat.max))
    }));
    setSelectedGoal('');
  };
  useEffect(() => {
    // lock background scroll
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      // restore scroll when modal closes
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  const rawRanges = getMacroRanges(goal.kcal || 600);
  const proteinRange = ensureValidRange(rawRanges.protein.min, rawRanges.protein.max);
  const carbRange = ensureValidRange(rawRanges.carbs.min, rawRanges.carbs.max);
  const fatRange = ensureValidRange(rawRanges.fat.min, rawRanges.fat.max);

  return (
    <div className="fixed inset-0 z-[5000] flex items-end justify-center">
      <div className="absolute inset-0 bg-[#000000B2] backdrop-blur-[6px]" onClick={onClose} ></div>
      <div
        className="relative w-full bg-[#222328] flex flex-col items-center transition-all duration-300 ease-out rounded-t-[24px]"
        style={{ transform: isInputFocused ? 'translateY(-60px)' : 'translateY(0)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="w-10 h-0.5 bg-[#7C7C7C] rounded-full mt-3 mb-5 shrink-0"></div>
        <div className="w-full px-5 flex flex-col gap-5 pb-9 overflow-y-auto max-h-[85vh]">
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between items-center">
              <h2 className="text-[#EFEFEF] text-[18px] font-bold tracking-normal leading-none">Set Goal</h2>
              <button
                onClick={() => applyPreset(selectedGoal || 'Balanced')}
                className="text-[#8FFC86] text-[14px] font-semibold underline underline-offset-4 active:opacity-60"
                style={{ fontFamily: 'Quicksand' }}
              >
                Reset
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              {Object.keys(macroPresets).map((name) => (
                <button
                  key={name}
                  onClick={() => applyPreset(name)}
                  className={`px-[12px] py-[13px] rounded-[12px] font-medium flex items-center justify-center transition-all duration-200 border ${selectedGoal === name ? 'border-[#00C600] bg-[#0C180C] text-white shadow-inner' : 'bg-[#2F2F39] text-[#CDCDCD] border-transparent'}`}>
                  <span className="text-[16px] font-medium tracking-normal leading-none" >{name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[#CCC] text-[12px] font-medium opacity-90" >Enter your Kcal goal or adjust macro</label>
            <div className="flex h-11 px-3 items-center justify-between rounded-[12px] bg-[#2F2F39]">
              <input
                type="text"
                inputMode="numeric"
                value={goal.kcal || ''}
                onChange={(e) => handleKcalChange(e.target.value)}
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => setIsInputFocused(false)}
                className="bg-transparent border-none outline-none text-white text-[16px] font-semibold w-1/2"

              />
              <span className="text-white text-[16px] font-semibold" >Kcal</span>
            </div>
          </div>
          <div className="flex flex-col p-3 gap-6 bg-[#2F2F39] rounded-[12px]">
            <MacroSlider label="Protein" value={goal.protein} unit="g" min={proteinRange.min} max={proteinRange.max} onChange={slideProtein} />
            <MacroSlider label="Carbs" value={goal.carb} unit="g" min={carbRange.min} max={carbRange.max} onChange={slideCarb} />
            <MacroSlider label="Fat" value={goal.fat} unit="g" min={fatRange.min} max={fatRange.max} onChange={slideFat} />
          </div>
          <div className="flex flex-col items-center gap-4 mt-2">
            <button
              onClick={() => onSave(goal)}
              className="w-full py-3 bg-[#8FFC86] rounded-[12px] text-[#242424] font-bold text-[18px] active:scale-[0.98] transition-all shadow-lg"

            >
              Save Goal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
