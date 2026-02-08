import React, { useState, useEffect } from "react";
import "../styles/macro.css";
import Slid from "./Slid";

/* =====================================================
   CALORIE CONVERSION CONSTANTS
   Calories per gram for each macronutrient.
   Slightly adjusted to closely match calculator.net.
===================================================== */
const KCAL = {
  protein: 4.1,
  carbs: 3.75,
  fat: 8.8,
};

function Macro() {
  const [gender, setGender] = useState(localStorage.getItem("gender") || "male");
  const [age, setAge] = useState(localStorage.getItem("age") || "");
  const [weight, setWeight] = useState(localStorage.getItem("weight") || "");
  const [height, setHeight] = useState(localStorage.getItem("height") || "");
  const [activityLevel, setActivityLevel] = useState(
    parseFloat(localStorage.getItem("activityLevel")) || 1.2
  );
  const [goal, setGoal] = useState(localStorage.getItem("goal") || "m");

  /* Selected macro preset */
  const [macroType, setMacroType] = useState("balanced");

  const [results, setResults] = useState(null);

  useEffect(() => {
    localStorage.setItem("gender", gender);
    localStorage.setItem("age", age);
    localStorage.setItem("weight", weight);
    localStorage.setItem("height", height);
    localStorage.setItem("activityLevel", activityLevel);
    localStorage.setItem("goal", goal);
  }, [gender, age, weight, height, activityLevel, goal]);

  const calculateMacros = () => {
    if (!age || !weight || !height) {
      alert("Please fill in all fields.");
      return;
    }

    const numAge = Number(age);
    const numWeight = Number(weight);
    const numHeight = Number(height);

    const bmr =
      gender === "male"
        ? 10 * numWeight + 6.25 * numHeight - 5 * numAge + 5
        : 10 * numWeight + 6.25 * numHeight - 5 * numAge - 161;

    /* TDEE (Total Daily Energy Expenditure) */
    const tdee = bmr * activityLevel;

    let calorieGoal = tdee;
    if (goal === "l") calorieGoal -= 250;
    if (goal === "l1") calorieGoal -= 500;
    if (goal === "l2") calorieGoal -= 1000;
    if (goal === "g") calorieGoal += 250;
    if (goal === "g1") calorieGoal += 500;
    if (goal === "g2") calorieGoal += 1000;

    const macroPresets = {
      balanced: { protein: 0.25, carbs: 0.5, fat: 0.25 },
      lowFat: { protein: 0.275, carbs: 0.525, fat: 0.2 },
      lowCarb: { protein: 0.3, carbs: 0.4, fat: 0.3 },
      highProtein: { protein: 0.35, carbs: 0.425, fat: 0.225 },
    };

    const { protein: pPct, carbs: cPct, fat: fPct } =
      macroPresets[macroType];

    /* Convert calorie percentages into grams */
    const protein = (pPct * calorieGoal) / KCAL.protein;
    const carbs = (cPct * calorieGoal) / KCAL.carbs;
    const fat = (fPct * calorieGoal) / KCAL.fat;


    /* Protein minimum rules */
    let proteinMin = Math.max(60, numWeight * 0.83);

    const proteinFromCalories = (0.1 * calorieGoal) / KCAL.protein;
    if (proteinFromCalories > proteinMin) {
      proteinMin = proteinFromCalories;
    }

    if (goal === "g" || goal === "g1" || goal === "g2") {
      proteinMin = Math.max(proteinMin, numWeight * 1.0);
    }

    const proteinMax = (0.35 * calorieGoal) / KCAL.protein;

    /* Fat range: 20% – 35% of calories */
    const fatMin = (0.2 * calorieGoal) / KCAL.fat;
    const fatMax = (0.35 * calorieGoal) / KCAL.fat;

    /* Carb range */
    const carbMin = (0.4 * calorieGoal) / KCAL.carbs;

    /* Carb max is derived from remaining calories */
    const carbMax =
      (calorieGoal -
        proteinMin * KCAL.protein -
        fatMin * KCAL.fat) /
      KCAL.carbs;

    const macros = {
      protein: { min: proteinMin, max: proteinMax },
      carbs: { min: carbMin, max: carbMax },
      fat: { min: fatMin, max: fatMax },
    };

    setResults({
      totalCalories: Math.round(calorieGoal),
      protein: Math.min(
        Math.max(protein, macros.protein.min),
        macros.protein.max
      ),
      carbs: Math.min(
        Math.max(carbs, macros.carbs.min),
        macros.carbs.max
      ),
      fat: Math.min(
        Math.max(fat, macros.fat.min),
        macros.fat.max
      ),
      proteinRange: macros.protein,
      carbsRange: macros.carbs,
      fatRange: macros.fat,
    });
  };

  return (
    <div className="App">
      <h1>Macro Calculator</h1>

      <div className="form-container">
        <label>Gender:</label>
        <select value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>

        <label>Age:</label>
        <input
          type="number"
          value={age}
          onChange={(e) => setAge(e.target.value)}
        />

        <label>Height (cm):</label>
        <input
          type="number"
          value={height}
          onChange={(e) => setHeight(e.target.value)}
        />

        <label>Weight (kg):</label>
        <input
          type="number"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
        />

        <label>Activity Level:</label>
        <select
          value={activityLevel}
          onChange={(e) => setActivityLevel(parseFloat(e.target.value))}
        >
          <option value={1}>Basal Metabolic Rate (BMR)</option>
          <option value={1.2}>Sedentary: little or no exercise</option>
          <option value={1.375}>Light: exercise 1-3 times/week</option>
          <option value={1.465}>Moderate: exercise 4-5 times/week</option>
          <option value={1.55}>
            Active: daily exercise or intense exercise 3-4 times/week
          </option>
          <option value={1.725}>
            Very Active: intense exercise 6-7 times/week
          </option>
          <option value={1.9}>
            Extra Active: very intense exercise or physical job
          </option>
        </select>

        <label>Goal:</label>
        <select value={goal} onChange={(e) => setGoal(e.target.value)}>
          <option value="m">Maintain weight</option>
          <option value="l">Mild weight loss</option>
          <option value="l1">Weight loss 1 lb/week</option>
          <option value="l2">Extreme weight loss</option>
          <option value="g">Mild weight gain</option>
          <option value="g1">Weight gain 1 lb/week</option>
          <option value="g2">Extreme weight gain</option>
        </select>

        <label>Macro Type:</label>
        <select
          value={macroType}
          onChange={(e) => setMacroType(e.target.value)}
        >
          <option value="balanced">Balanced</option>
          <option value="lowFat">Low Fat</option>
          <option value="lowCarb">Low Carb</option>
          <option value="highProtein">High Protein</option>
        </select>

        <button onClick={calculateMacros}>Calculate</button>
      </div>

      {results && (
        <div className="results">
          <h2>Results</h2>
          <h3>Total Calories: {results.totalCalories} kcal/day</h3>

          <p>
            <b>Protein:</b> {Math.round(results.protein)} g/day (Range:{" "}
            {Math.round(results.proteinRange.min)} –{" "}
            {Math.round(results.proteinRange.max)} g)
          </p>

          <p>
            <b>Carbs:</b> {Math.round(results.carbs)} g/day (Range:{" "}
            {Math.round(results.carbsRange.min)} –{" "}
            {Math.round(results.carbsRange.max)} g)
          </p>

          <p>
            <b>Fat:</b> {Math.round(results.fat)} g/day (Range:{" "}
            {Math.round(results.fatRange.min)} –{" "}
            {Math.round(results.fatRange.max)} g)
          </p>

          <Slid results={results} setResults={setResults} />
        </div>
      )}
    </div>
  );
}

export default Macro;
