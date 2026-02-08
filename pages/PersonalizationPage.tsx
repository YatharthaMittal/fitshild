import React, { useState } from 'react';
import { UserProfile, HungerLevel } from '../types';
import * as apiService from '../services/apiService';
import { getUserId } from '../config';

interface PersonalizationPageProps {
    onComplete: () => void;
}

export const PersonalizationPage: React.FC<PersonalizationPageProps> = ({ onComplete }) => {
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<Partial<UserProfile>>({
        gender: 'Male',
        goal: 'Fat loss',
        activity: 'Sedentary'
    });

    const goals = ['Fat loss', 'Muscle gain', 'Maintenance', 'Endurance'];
    const activities = ['Sedentary', 'Lightly active', 'Moderately active', 'Very active'];

    const handleFinish = async () => {
        const userId = getUserId();
        if (!userId) {
            onComplete();
            return;
        }

        setLoading(true);
        try {
            await apiService.updateUserPersonalization({
                user_id: userId,
                gender: data.gender,
                goal: data.goal,
                life_routine: data.activity,
                // Mocking some defaults for required fields if needed
                dob: '1995-10-12',
                height: 175,
                weight: 70
            });
            onComplete();
        } catch (err) {
            console.error('Personalization failed:', err);
            onComplete(); // Continue anyway for demo
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-black flex flex-col p-8 animate-fade-in text-white">
            <div className="mb-8">
                <div className="flex space-x-2">
                    {[1, 2, 3].map(s => (
                        <div key={s} className={`h-1 flex-1 rounded-full ${s <= step ? 'bg-green-500' : 'bg-zinc-800'}`} />
                    ))}
                </div>
            </div>

            {step === 1 && (
                <div className="space-y-8 animate-slide-up">
                    <h1 className="text-3xl font-black">About you</h1>
                    <div className="space-y-4">
                        <p className="text-zinc-500 font-medium">Select Gender</p>
                        <div className="grid grid-cols-2 gap-4">
                            {['Male', 'Female'].map(g => (
                                <button
                                    key={g}
                                    onClick={() => setData({ ...data, gender: g as any })}
                                    className={`p-5 rounded-2xl border-2 font-bold transition-all ${data.gender === g ? 'border-green-500 bg-green-500/10' : 'border-zinc-800 bg-zinc-900'}`}
                                >
                                    {g}
                                </button>
                            ))}
                        </div>
                    </div>
                    <button onClick={() => setStep(2)} className="w-full bg-green-500 text-black py-5 rounded-full font-black text-lg mt-auto">Next</button>
                </div>
            )}

            {step === 2 && (
                <div className="space-y-8 animate-slide-up">
                    <h1 className="text-3xl font-black">Your Goal</h1>
                    <div className="space-y-3">
                        {goals.map(g => (
                            <button
                                key={g}
                                onClick={() => setData({ ...data, goal: g })}
                                className={`w-full p-5 rounded-2xl border-2 font-bold text-left transition-all ${data.goal === g ? 'border-green-500 bg-green-500/10' : 'border-zinc-800 bg-zinc-900'}`}
                            >
                                {g}
                            </button>
                        ))}
                    </div>
                    <div className="flex space-x-4">
                        <button onClick={() => setStep(1)} className="flex-1 bg-zinc-900 border border-zinc-800 py-5 rounded-full font-black">Back</button>
                        <button onClick={() => setStep(3)} className="flex-1 bg-green-500 text-black py-5 rounded-full font-black">Next</button>
                    </div>
                </div>
            )}

            {step === 3 && (
                <div className="space-y-8 animate-slide-up">
                    <h1 className="text-3xl font-black">Activity Level</h1>
                    <div className="space-y-3">
                        {activities.map(a => (
                            <button
                                key={a}
                                onClick={() => setData({ ...data, activity: a })}
                                className={`w-full p-5 rounded-2xl border-2 font-bold text-left transition-all ${data.activity === a ? 'border-green-500 bg-green-500/10' : 'border-zinc-800 bg-zinc-900'}`}
                            >
                                {a}
                            </button>
                        ))}
                    </div>
                    <div className="flex space-x-4">
                        <button onClick={() => setStep(2)} className="flex-1 bg-zinc-900 border border-zinc-800 py-5 rounded-full font-black">Back</button>
                        <button onClick={handleFinish} disabled={loading} className="flex-1 bg-green-500 text-black py-5 rounded-full font-black">
                            {loading ? 'Saving...' : 'Finish'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
