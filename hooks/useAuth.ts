// Authentication Hook
import { useState } from 'react';
import * as authService from '../services/authService';
import { getUserId, setUserId } from '../config';
import * as apiService from '../services/apiService';

export const useAuth = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const sendOTP = async (phone: string) => {
    console.log('📱📱📱 useAuth.sendOTP CALLED 📱📱📱');
    console.log('Phone parameter:', phone);
    console.log('authService:', authService);
    
    setLoading(true);
    setError('');
    
    try {
      console.log('📱 useAuth: About to call authService.sendOTP...');
      const result = await authService.sendOTP(phone);
      console.log('📱 useAuth: authService.sendOTP returned:', result);
      
      if (result.success && result.user_id) {
        return { success: true, user_id: result.user_id };
      }
      
      setError(result.message || 'Failed to send OTP');
      return { success: false, message: result.message };
    } catch (err: any) {
      console.error('📱❌ useAuth.sendOTP ERROR:', err);
      console.error('Error stack:', err.stack);
      const errorMsg = err.message || 'Failed to send OTP';
      setError(errorMsg);
      return { success: false, message: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async (otp: string, phone: string) => {
    setLoading(true);
    setError('');
    
    try {
      console.log('🔐 useAuth: Verifying OTP');
      const result = await authService.verifyOTP(otp, phone, undefined, false);
      
      if (result.success && result.token) {
        return { success: true, userId: result.userId, token: result.token };
      }
      
      setError(result.message || 'Invalid OTP');
      return { success: false, message: result.message };
    } catch (err: any) {
      const errorMsg = err.message || 'Verification failed';
      setError(errorMsg);
      return { success: false, message: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const isAuthenticated = () => {
    const userId = getUserId();
    const token = apiService.getAuthToken();
    return !!(userId && token);
  };

  return {
    sendOTP,
    verifyOTP,
    isAuthenticated,
    loading,
    error,
  };
};

