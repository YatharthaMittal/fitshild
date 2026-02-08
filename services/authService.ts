// Authentication Flow Service
// Flow: Send OTP -> Verify OTP (creates user + gets token) -> Ready for API calls

import * as apiService from './apiService';
import { setUserId, getUserId, setRestroId, getRestroId } from '../config';

export interface AuthFlowResult {
  success: boolean;
  userId?: string;
  token?: string;
  message?: string;
}

/**
 * Step 1: Send OTP to user's phone/email
 */
export const sendOTP = async (phone?: string, email?: string): Promise<{ success: boolean; user_id?: string; message?: string }> => {
  console.log('🔥🔥🔥🔥🔥 AUTH SERVICE: sendOTP CALLED 🔥🔥🔥🔥🔥');
  console.log('📱 Parameters:', { phone, email });
  console.log('📱 apiService object:', apiService);
  console.log('📱 apiService.sendOTP function:', apiService.sendOTP);

  if (!phone && !email) {
    console.error('❌ No phone or email provided!');
    return { success: false, message: 'Phone or email required' };
  }

  try {
    const requestData = {
      ...(phone && { country_code: '+91', phone_number: phone }),
      ...(email && { email }),
    };

    console.log('📤 About to call apiService.sendOTP with:', requestData);
    console.log('📤 apiService.sendOTP type:', typeof apiService.sendOTP);

    if (typeof apiService.sendOTP !== 'function') {
      console.error('❌ apiService.sendOTP is not a function!', apiService);
      return { success: false, message: 'API service not properly loaded' };
    }

    const response = await apiService.sendOTP(requestData);
    console.log('📥 apiService.sendOTP returned:', response);

    if (response.success && response.user_id) {
      setUserId(response.user_id);
      console.log('✅ User ID saved:', response.user_id);
      return { success: true, user_id: response.user_id };
    }

    console.warn('⚠️ OTP send failed:', response.message);
    return { success: false, message: response.message || 'Failed to send OTP' };
  } catch (error: any) {
    console.error('❌❌❌ AUTH SERVICE ERROR ❌❌❌', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    });
    return { success: false, message: error.message || 'Failed to send OTP' };
  }
};

/**
 * Step 2: Verify OTP - This creates the web user and returns token
 */
export const verifyOTP = async (
  otp: string,
  phone?: string,
  email?: string,
  isRegister: boolean = false
): Promise<AuthFlowResult> => {
  const userId = getUserId();
  console.log('🔐 AuthService: Verifying OTP', { userId, phone, email, isRegister });

  if (!userId) {
    console.error('❌ AuthService: No user ID found');
    return { success: false, message: 'User ID not found. Please send OTP first.' };
  }

  try {
    const response = await apiService.verifyUserIdentity({
      user_id: userId,
      ...(phone && { phone_number: phone, country_code: '+91' }),
      ...(email && { email }),
      is_register: isRegister,
      otp: otp,
    });

    console.log('🔐 AuthService: Verify Response', { success: response.success });

    const token = (response as any).web_token || response.token || response.data?.web_token || response.data?.token;

    if (response.success && token) {
      // Token is automatically stored by apiService
      console.log('✅ AuthService: Authentication successful');
      return {
        success: true,
        userId: response.user_id || userId,
        token: token,
      };
    }

    return { success: false, message: response.message || 'Invalid OTP' };
  } catch (error: any) {
    console.error('❌ AuthService: Verify Error', error);
    return { success: false, message: error.message || 'Verification failed' };
  }
};

/**
 * Step 3: Load menu after authentication
 */
export const loadMenu = async (): Promise<any[]> => {
  const userId = getUserId();
  const restroId = getRestroId();
  const token = apiService.getAuthToken();

  console.log('🍽️ AuthService: Loading menu', { userId, restroId, hasToken: !!token });

  if (!userId || !restroId) {
    console.warn('❌ Cannot load menu: Missing userId or restroId', { userId, restroId });
    return [];
  }

  if (!token) {
    console.warn('ℹ️ AuthService: Loading menu without authentication token');
  }

  try {
    // Check if user has personalized selection
    let isPersonalized = false;
    try {
      const userDataResponse = await apiService.getUserData({ user_id: userId });
      const userData = (userDataResponse as any).user || (userDataResponse as any).data || userDataResponse;
      if (userData) {
        isPersonalized =
          userData.is_personalized === true ||
          userData.is_profile_completed === true ||
          (!!userData.goal && !!userData.dob);
      }
    } catch (userDataError) {
      console.warn('⚠️ AuthService: Could not fetch user data for personalization check', userDataError);
      // Continue without personalization if user data fetch fails
    }

    const response = await apiService.getMenu({
      restro_id: restroId,
      user_id: userId,
      qr_scan: true,
      ...(isPersonalized && { is_personalized: true })
    });

    console.log('🍽️ AuthService: Menu Response', { success: response.success, menuCount: response.menu?.length || 0, isPersonalized });

    if (response.success && response.menu && Array.isArray(response.menu)) {
      return response.menu;
    }

    return [];
  } catch (error) {
    console.error('❌ AuthService: Failed to load menu', error);
    return [];
  }
};

