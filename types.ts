
export enum AppView {
  SCAN = 'SCAN',
  LOGIN = 'LOGIN',
  OTP = 'OTP',
  ONBOARDING_PERSONAL = 'ONBOARDING_PERSONAL',
  ONBOARDING_AVOID = 'ONBOARDING_AVOID',
  LOADING = 'LOADING',
  MENU = 'MENU',
  ITEM_DETAIL = 'ITEM_DETAIL',
  CUSTOMIZE = 'CUSTOMIZE',
  CART = 'CART',
  ORDER_CART = 'ORDER_CART',
  ORDER_SUMMARY = 'ORDER_SUMMARY',
  TIPS = 'TIPS',
  UNDERSTANDING_NEEDS = 'UNDERSTANDING_NEEDS',
  MATCHING_MENU = 'MATCHING_MENU',
  PERSONALIZED_SUCCESS = 'PERSONALIZED_SUCCESS',
  PROFILE = 'PROFILE'
}

export type HungerLevel = 'Low' | 'Moderate' | 'High' | 'Starving';

export interface UserProfile {
  phoneOrEmail: string;
  dob: string;
  gender: 'Male' | 'Female' | '';
  height: string;
  weight: string;
  activity: string;
  goal: string;
  avoidIngredients: string[];
  macroType?: string;
  hungerLevel?: string;
}

export interface Ingredient {
  name: string;
  amount: string;
}

export interface MenuItem {
  id: string;
  _id?: string;
  dish_id?: string;
  name: string;
  description: string;
  price: number;
  kcal: number;
  protein: number | string;
  carb: number | string;
  fat: number | string;
  fiber: number | string;
  image: string;
  category: string;
  tags: string[];
  food_claims?: string[];
  isVeg: boolean;
  isBestSeller?: boolean;
  isMatch?: 'Best Match' | 'Good Match';
  ingredients: Ingredient[];
  isCustomizable?: boolean;
  variants?: any;
  dish_variants?: any;
  dish_type?: string[];
  addons?: any[];
  verified?: boolean;
  match_tag?: string;
  match?: string;
  is_combo?: boolean;
}

export interface CartItem extends MenuItem {
  uid: string;
  quantity: number;
  selectedSize?: string;
  selectedCrust?: string;
  extras: string[];
}

export interface NutritionGoal {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
  fiber: number;
}
