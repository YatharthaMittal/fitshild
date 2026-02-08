// Login Page Component
import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

interface LoginPageProps {
  onSuccess: (phone: string, userId: string) => void;
  onBack: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onBack }) => {
  const [phone, setPhone] = useState('');
  const { sendOTP, loading, error } = useAuth();

  const handleSendOTP = async () => {
    console.log('🔥🔥🔥🔥🔥 BUTTON CLICKED IN LOGIN PAGE 🔥🔥🔥🔥🔥');
    console.log('Phone:', phone);
    console.log('Phone length:', phone.length);

    if (phone.length < 10) {
      alert('Please enter a valid 10-digit phone number');
      return;
    }

    console.log('🔥 LoginPage: Calling sendOTP function...');
    console.log('sendOTP function:', sendOTP);

    try {
      const result = await sendOTP(phone);
      console.log('🔥 LoginPage: sendOTP result:', result);

      if (result.success && result.user_id) {
        onSuccess(phone, result.user_id);
      }
    } catch (error) {
      console.error('🔥 LoginPage: ERROR in handleSendOTP:', error);
      alert('Error: ' + (error as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col p-8 animate-fade-in">
      <button onClick={onBack} className="self-start text-3xl mb-12 text-zinc-400">‹</button>
      <h1 className="text-4xl font-black mb-4">Welcome back</h1>
      <p className="text-zinc-500 font-medium mb-12">Enter your phone number to continue</p>
      <div className="bg-[#121212] rounded-2xl p-5 flex items-center space-x-4 border border-zinc-800 mb-8">
        <span className="text-zinc-400 font-bold text-lg">+91</span>
        <input
          autoFocus
          type="tel"
          placeholder="00000 00000"
          className="bg-transparent text-xl font-bold flex-1 outline-none text-white placeholder-zinc-800"
          value={phone}
          onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
        />
      </div>
      {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
      <button
        onClick={(e) => {
          e.preventDefault();
          handleSendOTP();
        }}
        disabled={phone.length < 10 || loading}
        className="bg-[#26D326] text-black py-5.5 rounded-full font-black text-lg disabled:opacity-50 transition-all active:scale-95 mt-auto"
      >
        {loading ? 'Sending...' : 'Send OTP'}
      </button>
    </div>
  );
};

