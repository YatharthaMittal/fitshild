// OTP Verification Page Component
import React, { useState, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getUserId } from '../config';

interface OTPPageProps {
  phone: string;
  onSuccess: () => void;
  onBack: () => void;
}

export const OTPPage: React.FC<OTPPageProps> = ({ phone, onSuccess, onBack }) => {
  const [otp, setOtp] = useState(['', '', '', '']);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([null, null, null, null]);
  const { verifyOTP, loading, error } = useAuth();

  const handleInputChange = (index: number, value: string) => {
    if (value.length > 1) return; // Only allow single digit
    
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    
    // Auto-focus next input
    if (value && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleInputKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const otpString = otp.join('');
    if (otpString.length < 4) {
      alert('Please enter 4-digit OTP');
      return;
    }
    
    console.log('🔐 OTPPage: Verify button clicked');
    const result = await verifyOTP(otpString, phone);
    
    if (result.success && result.token) {
      console.log('✅ OTP verified successfully');
      onSuccess();
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col p-8 animate-fade-in">
      <button onClick={onBack} className="self-start text-3xl mb-12 text-zinc-400">‹</button>
      <h1 className="text-4xl font-black mb-4">Verify OTP</h1>
      <p className="text-zinc-500 font-medium mb-12">We sent a 4-digit code to your phone</p>
      <div className="flex justify-between space-x-4 mb-12">
        {[0,1,2,3].map(i => (
          <div key={i} className="relative flex-1 h-20 bg-[#121212] rounded-2xl border border-zinc-800 flex items-center justify-center">
            {otp[i] ? <span className="text-3xl font-black text-white">{otp[i]}</span> : <div className="w-2.5 h-2.5 rounded-full bg-zinc-800" />}
            <input
              ref={el => inputRefs.current[i] = el}
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={1}
              className="absolute inset-0 w-full h-full bg-transparent border-none outline-none text-transparent caret-transparent"
              value={otp[i]}
              onChange={e => handleInputChange(i, e.target.value)}
              onKeyDown={e => handleInputKeyDown(i, e)}
            />
          </div>
        ))}
      </div>
      {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
      <button 
        onClick={handleVerify} 
        disabled={otp.length < 4 || loading}
        className="bg-[#26D326] text-black py-5.5 rounded-full font-black text-lg disabled:opacity-50 transition-all active:scale-95 mt-auto"
      >
        {loading ? 'Verifying...' : 'Verify'}
      </button>
    </div>
  );
};

