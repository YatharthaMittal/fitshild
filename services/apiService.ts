import { API_CONFIG, getTableNumber, getFloorName, getRegenerate, getJoinedGroup } from '../config';

const BASE_URL = API_CONFIG.BASE_URL;
const SANDBOX_VAR = '{{sandbox}}'; // Replace with actual base URL if needed

// Token management
let authToken: string | null = null;

const findTokenRecursive = (obj: any): string | null => {
  if (!obj || typeof obj !== 'object') return null;
  const keys = ['web_token', 'token', 'auth_token', 'access_token', 'jwt', 'fitshield_token'];
  for (const key of keys) {
    if (obj[key] && typeof obj[key] === 'string') return obj[key];
  }
  for (const k in obj) {
    if (typeof obj[k] === 'object') {
      const found = findTokenRecursive(obj[k]);
      if (found) return found;
    }
  }
  return null;
};

export const setAuthToken = (token: string) => {
  if (!token || typeof token !== 'string') {
    return;
  }
  authToken = token;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_token', token);
  }
};

export const getAuthToken = (): string | null => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('fitshield_token');
    if (stored && stored !== 'undefined' && stored !== 'null') {
      return stored;
    }
  }
  return authToken;
};

export const clearAuthToken = () => {
  authToken = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem('fitshield_token');
  }
};

// Mobile Authentication Token (separate from session token)
export const setMobileAuthToken = (token: string) => {
  if (!token || typeof token !== 'string') {
    return;
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_mobile_auth', token);
  }
};

export const getMobileAuthToken = (): string | null => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('fitshield_mobile_auth');
    if (stored && stored !== 'undefined' && stored !== 'null') {
      return stored;
    }
  }
  return null;
};

export const clearMobileAuthToken = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('fitshield_mobile_auth');
  }
};



// Helper function for API calls
const apiCall = async <T>(
  endpoint: string,
  options: RequestInit & { isRetry?: boolean } = {}
): Promise<T> => {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Ensure no double slashes and correct base URL
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.substring(1) : endpoint;
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL.replace(/\/$/, '')}/${cleanEndpoint}`;

  const finalHeaders = new Headers();
  Object.entries(headers).forEach(([key, value]) => {
    finalHeaders.append(key, value as string);
  });



  try {
    const response = await fetch(url, {
      ...options,
      headers: finalHeaders,
    });



    // Check for token expiration (401 Unauthorized)
    if (response.status === 401 && !options.isRetry && endpoint !== 'add-web-user') {
      try {
        // Attempt to regenerate token
        const refreshRes = await addWebUser();
        // Since addWebUser calls setAuthToken internally on success, we just retry
        if (refreshRes && refreshRes.success) {
          return apiCall<T>(endpoint, { ...options, isRetry: true });
        }
      } catch (refreshErr) {
        console.error('❌ [REFRESH FAILED]:', refreshErr);
      }
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`❌ [API ERROR] [${endpoint}]:`, errorData);
      throw new Error(errorData.message || `API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    // NORMALIZE: Ensure success is present if response was OK (2xx)
    if (data && data.success === undefined && data.status === undefined) {
      data.success = true; // Default to true if missing but 2xx response
    } else if (data && typeof data.status === 'boolean' && data.success === undefined) {
      data.success = data.status;
    }

    // Explicitly look for 'web_token' in any data payload and use it if it's there
    const potentialToken = data.web_token || data.data?.web_token || data.token || data.data?.token;
    if (potentialToken && !getAuthToken()) {
      setAuthToken(potentialToken);
    }

    return data;
  } catch (error) {
    console.error(`❌ [FETCH FAILED] [${endpoint}]:`, error);
    throw error;
  }
};

// ==================== AUTHENTICATION APIs ====================

export interface SendOTPRequest {
  country_code?: string;
  phone_number?: string;
  email?: string;
}

export interface SendOTPResponse {
  success: boolean;
  message?: string;
  user_id?: string;
}

export const sendOTP = async (data: SendOTPRequest): Promise<SendOTPResponse> => {
  return apiCall<SendOTPResponse>('user-send-otp', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export interface VerifyUserIdentityRequest {
  user_id: string;
  phone_number?: string;
  country_code?: string;
  email?: string;
  is_register: boolean;
  otp: string;
}

export interface VerifyUserIdentityResponse {
  success: boolean;
  token?: string;
  user_id?: string;
  message?: string;
  existing?: boolean;
}

export const verifyUserIdentity = async (
  data: VerifyUserIdentityRequest
): Promise<VerifyUserIdentityResponse & { data?: any; web_token?: string }> => {
  const response = await apiCall<VerifyUserIdentityResponse & { data?: any; web_token?: string }>('verify-web-user-identity', {
    method: 'POST',
    body: JSON.stringify(data),
  });

  // Extract token: check multiple potential keys
  const token = response.web_token || response.token || response.data?.web_token || response.data?.token;
  if (token) {
    setAuthToken(token); // Set as primary session token
    setMobileAuthToken(token); // Save as mobile auth token
  }

  return response;
};

export interface AddWebUserRequest {
  // Add fields as per API requirements
}

export interface AddWebUserResponse {
  success: boolean;
  user_id?: string;
  message?: string;
}

export const addWebUser = async (data?: AddWebUserRequest): Promise<AddWebUserResponse & { data?: { user_id?: string; token?: string } }> => {
  const response = await apiCall<AddWebUserResponse & { data?: { user_id?: string; token?: string } }>('add-web-user', {
    method: 'POST',
    body: JSON.stringify(data || {}),
    isRetry: true
  });

  // Automatically save token if returned on creation
  // Per user instruction: add-web-user returns 'web_token'
  const token = findTokenRecursive(response);

  if (token) {
    setAuthToken(token);
  }

  return response;
};

// ==================== USER PROFILE APIs ====================

export interface UserPersonalizationRequest {
  user_id: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  gender?: string;
  dob?: string;
  goal?: string;
  height?: string | number;
  height_unit?: string;
  weight?: number;
  weight_unit?: string;
  life_routine?: string;
  allergies?: string[];
  default_fields?: string[];
  hunger_level?: string;
}

export interface UserPersonalizationResponse {
  success: boolean;
  message?: string;
  user_id?: string;
}

export const updateUserPersonalization = async (
  data: UserPersonalizationRequest
): Promise<UserPersonalizationResponse> => {
  return apiCall<UserPersonalizationResponse>('user-personalization', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export interface UpdateUserGoalRequest {
  user_id: string;
  kcal: number;
  protein: number;
  carbs: number;
  fats: number;
  fiber: number;
}

export interface UpdateUserGoalResponse {
  success: boolean;
  message?: string;
}

export const updateUserGoal = async (
  data: UpdateUserGoalRequest
): Promise<UpdateUserGoalResponse> => {
  return apiCall<UpdateUserGoalResponse>('update-user-goal', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export interface GetUserDataParams {
  user_id: string;
}

export interface GetUserDataResponse {
  success: boolean;
  user?: {
    user_id: string;
    phone_number?: string;
    email?: string;
    gender?: string;
    dob?: string;
    height?: number;
    weight?: number;
    goal?: string;
    life_routine?: string;
    allergies?: string[];
    nutrition_goal?: {
      kcal: number;
      protein: number;
      carbs: number;
      fats: number;
      fiber: number;
    };
  };
  message?: string;
}

export const getUserData = async (
  params: GetUserDataParams
): Promise<GetUserDataResponse> => {
  const queryParams = new URLSearchParams({ user_id: params.user_id });
  return apiCall<GetUserDataResponse>(`get-user-data?${queryParams}`, {
    method: 'GET',
  });
};

// ==================== MENU APIs ====================

export interface GetMenuParams {
  restro_id: string;
  is_personalized?: boolean;
  user_id?: string;
  qr_scan?: boolean;
  table_number?: string;
  floor_name?: string;
  regenerate?: string;
  joined_group?: string;
}

export interface MenuItem {
  dish_id: string;
  id?: string;
  _id?: string;
  name: string;
  description?: string;
  price: number;
  kcal: number;
  protein: string | number;
  carb: string | number;
  fat: string | number;
  fiber: string | number;
  image?: string;
  category?: string;
  is_veg?: boolean;
  isVeg?: boolean;
  is_customizable?: boolean;
  isCustomizable?: boolean;
  addons?: any[];
  options?: any[];
  variants?: any;
  dish_variants?: any;
  dish_type?: string[];
  verified?: boolean;
  match_tag?: string;
  is_match?: string;
  match?: string;
}

export interface GetMenuResponse {
  success: boolean;
  menu?: MenuItem[];
  categories?: string[];
  message?: string;
}

export const getMenu = async (params: GetMenuParams): Promise<GetMenuResponse> => {
  const queryParams = new URLSearchParams({
    restro_id: params.restro_id,
    ...(params.is_personalized !== undefined && { is_personalized: String(params.is_personalized) }),
    ...(params.user_id && { user_id: params.user_id }),
    ...(params.qr_scan !== undefined && { qr_scan: String(params.qr_scan) }),
    ...(params.table_number && { table_number: params.table_number }),
    ...(params.floor_name && { floor_name: params.floor_name }),
    ...(params.regenerate && { regenerate: params.regenerate }),
    ...(params.joined_group && { joined_group: params.joined_group }),
  });

  return apiCall<GetMenuResponse>(`get-menu?${queryParams}`, {
    method: 'GET',
  });
};

export interface GetRecommendedDishesParams {
  restro_id: string;
  user_id: string;
  is_personalize?: boolean;
  cart_id?: string;
}

export interface GetRecommendedDishesResponse {
  success: boolean;
  recommended_dishes?: MenuItem[];
  message?: string;
}

export const getRecommendedDishes = async (
  params: GetRecommendedDishesParams
): Promise<GetRecommendedDishesResponse> => {
  const queryParams = new URLSearchParams({
    restro_id: params.restro_id,
    user_id: params.user_id,
    ...(params.is_personalize !== undefined && { is_personalize: String(params.is_personalize) }),
    ...(params.cart_id && { cart_id: params.cart_id }),
  });
  return apiCall<GetRecommendedDishesResponse>(`get-recommended-dishes?${queryParams}`, {
    method: 'GET',
  });
};

// ==================== CART APIs ====================

export interface CreateCartRequest {
  user_id: string;
  restro_id: string;
}

export interface CreateCartResponse {
  success: boolean;
  cart_id?: string;
  message?: string;
}

export const createCart = async (
  data: CreateCartRequest
): Promise<CreateCartResponse> => {
  return apiCall<CreateCartResponse>('create-cart', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

export interface AddToCartRequest {
  cart_id: string;
  user_id?: string;
  restro_id: string;
  dish_id: string;
  dish_type?: 'normal' | 'combo';
  dish_size?: string;
  quantity: number;
  addons?: Array<{
    addon_id: string;
    quantity: number;
  }>;
  selected_options?: string;
  is_combo?: boolean;
}

export interface AddToCartResponse {
  success: boolean;
  cart?: any;
  message?: string;
}

export const addToCart = async (
  data: AddToCartRequest
): Promise<AddToCartResponse> => {
  return apiCall<AddToCartResponse>('cart/add-cart', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
};

export interface UpdateCartQuantityRequest {
  cart_id: string;
  dishes: Array<{
    dish_id: string;
    quantity: number;
    dish_size?: string;
    dish_type?: string;
  }>;
}

export interface UpdateCartQuantityResponse {
  success: boolean;
  cart?: any;
  message?: string;
}

export const updateCartQuantity = async (
  data: UpdateCartQuantityRequest
): Promise<UpdateCartQuantityResponse> => {
  return apiCall<UpdateCartQuantityResponse>('cart/update-quantity', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
};

export interface CartNutritionUpdateRequest {
  user_id: string;
  cart_id: string;
}

export interface CartNutritionUpdateResponse {
  success: boolean;
  cart_nutrition?: {
    kcal: number;
    protein: number;
    carb: number;
    fat: number;
    fiber: number;
  };
  message?: string;
}

export const updateCartNutrition = async (
  data: CartNutritionUpdateRequest
): Promise<CartNutritionUpdateResponse> => {
  return apiCall<CartNutritionUpdateResponse>('cart-nutrition-update', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

// ==================== ALLERGY APIs ====================

export interface SearchAllergyParams {
  keyword: string;
}

export interface SearchAllergyResponse {
  success: boolean;
  allergies?: Array<{
    id: string;
    name: string;
  }>;
  message?: string;
}

export const searchAllergy = async (
  params: SearchAllergyParams
): Promise<SearchAllergyResponse> => {
  const queryParams = new URLSearchParams({ keyword: params.keyword });
  return apiCall<SearchAllergyResponse>(`search-allergy?${queryParams}`, {
    method: 'GET',
  });
};

export interface GetAllergiesResponse {
  success: boolean;
  allergies?: Array<{
    id: string;
    name: string;
  }>;
  message?: string;
}

export const getAllergies = async (): Promise<GetAllergiesResponse> => {
  return apiCall<GetAllergiesResponse>('get-allergies', {
    method: 'GET',
  });
};

// ==================== ORDER APIs ====================

export interface ConfirmOrderRequest {
  restro_id: string;
  user_id: string;
  cart_id: string;
  table_number?: string;
  floor_name?: string;
}

export interface ConfirmOrderResponse {
  success: boolean;
  order_id?: string;
  message?: string;
}

export const confirmOrder = async (
  data: ConfirmOrderRequest
): Promise<ConfirmOrderResponse> => {
  // Use query string values if present, else fallback to defaults
  const requestData = {
    ...data,
    table_number: data.table_number || getTableNumber() || 'FF-1',
    floor_name: data.floor_name || getFloorName() || 'First floor'
  };


  return apiCall<ConfirmOrderResponse>('order', {
    method: 'POST',
    body: JSON.stringify(requestData),
  });
};

// ==================== PDF APIs ====================

export interface GeneratePDFRequest {
  restaurant_id: string;
  dish_id: string;
  is_restaurant?: boolean;
}

export interface GeneratePDFResponse {
  success: boolean;
  pdf_url?: string;
  message?: string;
}

export const generatePDF = async (
  data: GeneratePDFRequest
): Promise<GeneratePDFResponse> => {
  return apiCall<GeneratePDFResponse>('generate-pdf', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};

