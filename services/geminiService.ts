
import { GoogleGenAI, Type } from "@google/genai";
import { MenuItem, HungerLevel } from "../types";

// Fix: Always use process.env.API_KEY directly in the constructor as per named parameter rules
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getSmartRecommendations = async (hunger: HungerLevel, items: MenuItem[]) => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `User is feeling ${hunger} hunger. Based on the following menu items, suggest the best one and explain why in 2 sentences. Menu: ${JSON.stringify(items.map(i => ({ name: i.name, kcal: i.kcal, protein: i.protein })))}`,
      config: {
        temperature: 0.7,
      }
    });
    // Fix: Access .text property directly instead of calling it as a method
    return response.text || "The Grilled Paneer Tikka is an excellent high-protein choice to satisfy your current hunger level.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "The Grilled Paneer Tikka is an excellent high-protein choice to satisfy your current hunger level.";
  }
};

export const getFunctionalBenefits = async (cartItems: any[]) => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate 5 functional health benefits for a meal containing: ${cartItems.map(i => i.name).join(', ')}. Format as a JSON list of objects with "id", "title", and "description".`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              title: { type: Type.STRING },
              description: { type: Type.STRING }
            },
            required: ["id", "title", "description"]
          }
        }
      }
    });
    // Fix: Use .text property directly and trim whitespace before parsing
    const jsonStr = response.text?.trim() || '[]';
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error("Gemini Error:", error);
    return [
      { id: 1, title: "High Protein", description: "This meal provides 50g of protein, which helps build muscles and repair tissues." },
      { id: 2, title: "Vitamin C Boost", description: "Includes fresh ingredients that boost immunity and protect cells." },
      { id: 3, title: "High Fiber", description: "Essential for improving digestion and promoting gut health." },
      { id: 4, title: "Heart Healthy", description: "Low in trans fats and rich in good nutrients." },
      { id: 5, title: "Energy Sustenance", description: "Balanced macros provide long-lasting energy throughout the day." }
    ];
  }
};
