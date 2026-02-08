// Configuration constants for the application

export const API_CONFIG = {
  BASE_URL: 'https://sandbox.fitshield.in/api',
  // Default restaurant ID - should be set based on QR scan or selection
  DEFAULT_RESTRO_ID: 'restro_Stuffer_395002_50164a1e-f7cc-48c8-8641-8a9f0a363809',
};

// Store user and cart IDs in memory/session
export const APP_STATE = {
  userId: null as string | null,
  cartId: null as string | null,
  restroId: null as string | null,
  tableNumber: null as string | null,
  floorName: null as string | null,
  regenerate: null as string | null,
  joinedGroup: null as string | null,
};

export const resetSession = () => {
  console.warn('🧹 [SESSION RESET]: Clearing all local session data');
  APP_STATE.userId = null;
  APP_STATE.cartId = null;
  APP_STATE.restroId = null;
  APP_STATE.tableNumber = null;
  APP_STATE.floorName = null;
  APP_STATE.regenerate = null;
  APP_STATE.joinedGroup = null;

  if (typeof window !== 'undefined') {
    localStorage.removeItem('fitshield_user_id');
    localStorage.removeItem('fitshield_cart_id');
    localStorage.removeItem('fitshield_restro_id');
    localStorage.removeItem('fitshield_token');
    localStorage.removeItem('fitshield_mobile_auth');
    localStorage.removeItem('fitshield_table_number');
    localStorage.removeItem('fitshield_floor_name');
    localStorage.removeItem('fitshield_regenerate');
    localStorage.removeItem('fitshield_joined_group');
  }
};

export const setUserId = (userId: string) => {
  APP_STATE.userId = userId;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_user_id', userId);
  }
};

export const getUserId = (): string | null => {
  if (!APP_STATE.userId && typeof window !== 'undefined') {
    APP_STATE.userId = localStorage.getItem('fitshield_user_id');
  }
  return APP_STATE.userId;
};

export const setCartId = (cartId: string) => {
  APP_STATE.cartId = cartId;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_cart_id', cartId);
  }
};

export const getCartId = (): string | null => {
  if (!APP_STATE.cartId && typeof window !== 'undefined') {
    APP_STATE.cartId = localStorage.getItem('fitshield_cart_id');
  }
  return APP_STATE.cartId;
};

export const setRestroId = (restroId: string) => {
  APP_STATE.restroId = restroId;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_restro_id', restroId);
  }
};

export const getRestroId = (): string => {
  if (!APP_STATE.restroId && typeof window !== 'undefined') {
    APP_STATE.restroId = localStorage.getItem('fitshield_restro_id') || API_CONFIG.DEFAULT_RESTRO_ID;
  }
  return APP_STATE.restroId || API_CONFIG.DEFAULT_RESTRO_ID;
};

export const setTableNumber = (tableNum: string) => {
  APP_STATE.tableNumber = tableNum;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_table_number', tableNum);
  }
};

export const getTableNumber = (): string | null => {
  if (!APP_STATE.tableNumber && typeof window !== 'undefined') {
    APP_STATE.tableNumber = localStorage.getItem('fitshield_table_number');
  }
  return APP_STATE.tableNumber;
};

export const setFloorName = (floor: string) => {
  APP_STATE.floorName = floor;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_floor_name', floor);
  }
};

export const getFloorName = (): string | null => {
  if (!APP_STATE.floorName && typeof window !== 'undefined') {
    APP_STATE.floorName = localStorage.getItem('fitshield_floor_name');
  }
  return APP_STATE.floorName;
};

export const setRegenerate = (val: string) => {
  APP_STATE.regenerate = val;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_regenerate', val);
  }
};

export const getRegenerate = (): string | null => {
  if (!APP_STATE.regenerate && typeof window !== 'undefined') {
    APP_STATE.regenerate = localStorage.getItem('fitshield_regenerate');
  }
  return APP_STATE.regenerate;
};

export const setJoinedGroup = (val: string) => {
  APP_STATE.joinedGroup = val;
  if (typeof window !== 'undefined') {
    localStorage.setItem('fitshield_joined_group', val);
  }
};

export const getJoinedGroup = (): string | null => {
  if (!APP_STATE.joinedGroup && typeof window !== 'undefined') {
    APP_STATE.joinedGroup = localStorage.getItem('fitshield_joined_group');
  }
  return APP_STATE.joinedGroup;
};

