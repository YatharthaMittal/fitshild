import React from "react";
import "../styles/slid.css";

/* =====================================================
   CALORIE CONVERSION CONSTANTS
   Calories per gram for each macronutrient.
   These values are aligned with the Macro calculator.
===================================================== */
const KCAL = {
  protein: 4.1,
  carbs: 3.75,
  fat: 8.8,
};

/* Utility function to keep values within allowed range */
const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

function Slid({ results, setResults }) {
  /* Total daily calories must remain constant */
  const calorieNeeded = Number(results.totalCalories);

  const updateResults = (protein, carbs, fat) => {
    setResults((prev) => ({
      ...prev,
      protein,
      carbs,
      fat,
    }));
  };

  const slideProtein = (value) => {
    let protein = Number(value);

    /* Remaining calories after fixing protein */
    let remaining = calorieNeeded - protein * KCAL.protein;

    /* Distribute remaining calories proportionally */
    let carbs =
      (remaining * results.carbs) /
      (results.carbs * KCAL.carbs + results.fat * KCAL.fat);

    let fat =
      (remaining * results.fat) /
      (results.carbs * KCAL.carbs + results.fat * KCAL.fat);

    /* Enforce fat range first */
    if (fat < results.fatRange.min) {
      fat = results.fatRange.min;
      carbs = (remaining - fat * KCAL.fat) / KCAL.carbs;
    } else if (fat > results.fatRange.max) {
      fat = results.fatRange.max;
      carbs = (remaining - fat * KCAL.fat) / KCAL.carbs;
    }

    /* Enforce carb range next */
    if (carbs < results.carbsRange.min) {
      carbs = results.carbsRange.min;
      fat = (remaining - carbs * KCAL.carbs) / KCAL.fat;

      /* Fallback: adjust protein if both ranges are hit */
      if (fat < results.fatRange.min) {
        fat = results.fatRange.min;
        protein =
          (calorieNeeded -
            carbs * KCAL.carbs -
            fat * KCAL.fat) /
          KCAL.protein;
      }
    } else if (carbs > results.carbsRange.max) {
      carbs = results.carbsRange.max;
      fat = (remaining - carbs * KCAL.carbs) / KCAL.fat;

      if (fat > results.fatRange.max) {
        fat = results.fatRange.max;
        protein =
          (calorieNeeded -
            carbs * KCAL.carbs -
            fat * KCAL.fat) /
          KCAL.protein;
      }
    }

    updateResults(
      clamp(protein, results.proteinRange.min, results.proteinRange.max),
      clamp(carbs, results.carbsRange.min, results.carbsRange.max),
      clamp(fat, results.fatRange.min, results.fatRange.max)
    );
  };

  const slideCarb = (value) => {
    let carbs = Number(value);

    /* Remaining calories after fixing carbs */
    let remaining = calorieNeeded - carbs * KCAL.carbs;

    let fat =
      (remaining - results.protein * KCAL.protein) / KCAL.fat;

    let protein = results.protein;

    /* Enforce fat range */
    if (fat < results.fatRange.min) {
      fat = results.fatRange.min;
      protein = (remaining - fat * KCAL.fat) / KCAL.protein;

      if (protein < results.proteinRange.min) {
        protein = results.proteinRange.min;
        carbs =
          (calorieNeeded -
            protein * KCAL.protein -
            fat * KCAL.fat) /
          KCAL.carbs;
      }
    } else if (fat > results.fatRange.max) {
      fat = results.fatRange.max;
      protein = (remaining - fat * KCAL.fat) / KCAL.protein;

      if (protein > results.proteinRange.max) {
        protein = results.proteinRange.max;
        carbs =
          (calorieNeeded -
            protein * KCAL.protein -
            fat * KCAL.fat) /
          KCAL.carbs;
      }
    }

    updateResults(
      clamp(protein, results.proteinRange.min, results.proteinRange.max),
      clamp(carbs, results.carbsRange.min, results.carbsRange.max),
      clamp(fat, results.fatRange.min, results.fatRange.max)
    );
  };

  const slideFat = (value) => {
    let fat = Number(value);

    /* Remaining calories after fixing fat */
    let remaining = calorieNeeded - fat * KCAL.fat;

    let carbs =
      (remaining * results.carbs) /
      (results.carbs * KCAL.carbs +
        results.protein * KCAL.protein);

    let protein =
      (remaining * results.protein) /
      (results.carbs * KCAL.carbs +
        results.protein * KCAL.protein);

    /* Enforce protein range */
    if (protein < results.proteinRange.min) {
      protein = results.proteinRange.min;
      carbs = (remaining - protein * KCAL.protein) / KCAL.carbs;
    } else if (protein > results.proteinRange.max) {
      protein = results.proteinRange.max;
      carbs = (remaining - protein * KCAL.protein) / KCAL.carbs;
    }

    /* Enforce carb range */
    if (carbs < results.carbsRange.min) {
      carbs = results.carbsRange.min;
      protein = (remaining - carbs * KCAL.carbs) / KCAL.protein;

      if (protein < results.proteinRange.min) {
        protein = results.proteinRange.min;
        fat =
          (calorieNeeded -
            carbs * KCAL.carbs -
            protein * KCAL.protein) /
          KCAL.fat;
      }
    } else if (carbs > results.carbsRange.max) {
      carbs = results.carbsRange.max;
      protein = (remaining - carbs * KCAL.carbs) / KCAL.protein;

      if (protein > results.proteinRange.max) {
        protein = results.proteinRange.max;
        fat =
          (calorieNeeded -
            carbs * KCAL.carbs -
            protein * KCAL.protein) /
          KCAL.fat;
      }
    }

    updateResults(
      clamp(protein, results.proteinRange.min, results.proteinRange.max),
      clamp(carbs, results.carbsRange.min, results.carbsRange.max),
      clamp(fat, results.fatRange.min, results.fatRange.max)
    );
  };

  return (
    <table className="panel">
      <tbody>
        <tr>
          <td colSpan="2">
            <b>Slide the bars to create your own plan</b>
          </td>
        </tr>

        <tr>
          <td>Protein:</td>
          <td>
            <input
              type="range"
              min={results.proteinRange.min}
              max={results.proteinRange.max}
              step="0.01"
              value={results.protein}
              onChange={(e) => slideProtein(e.target.value)}
            />
          </td>
        </tr>

        <tr>
          <td>Carbs:</td>
          <td>
            <input
              type="range"
              min={results.carbsRange.min}
              max={results.carbsRange.max}
              step="0.01"
              value={results.carbs}
              onChange={(e) => slideCarb(e.target.value)}
            />
          </td>
        </tr>

        <tr>
          <td>Fat:</td>
          <td>
            <input
              type="range"
              min={results.fatRange.min}
              max={results.fatRange.max}
              step="0.01"
              value={results.fat}
              onChange={(e) => slideFat(e.target.value)}
            />
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export default Slid;
