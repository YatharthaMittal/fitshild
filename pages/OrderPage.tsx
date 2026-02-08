import React, { useState } from 'react';
import { CartItem } from '../types';
import * as apiService from '../services/apiService';
import { getUserId, getRestroId, getCartId } from '../config';

interface OrderPageProps {
    cart: CartItem[];
    cartNutrition: any;
    onBack: () => void;
    onSuccess: (orderId: string) => void;
}

export const OrderPage: React.FC<OrderPageProps> = ({ cart, cartNutrition, onBack, onSuccess }) => {
    const [loading, setLoading] = useState(false);
    const total = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

    const handleConfirmOrder = async () => {
        const userId = getUserId();
        const restroId = getRestroId();
        const cartId = getCartId();

        if (!userId || !restroId || !cartId) {
            alert('Missing order information');
            return;
        }

        setLoading(true);
        try {
            const response = await apiService.confirmOrder({
                user_id: userId,
                restro_id: restroId,
                cart_id: cartId,
                table_number: '12',
                floor_name: 'Ground Floor'
            });

            if (response.success && response.order_id) {
                onSuccess(response.order_id);
            } else {
                alert(response.message || 'Failed to place order');
            }
        } catch (err: any) {
            alert(err.message || 'Order failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-black flex flex-col p-6 animate-fade-in text-white pb-32">
            <header className="flex items-center mb-8">
                <button onClick={onBack} className="text-2xl mr-4 text-zinc-400">‹</button>
                <h1 className="text-2xl font-black">Your Order</h1>
            </header>

            <div className="flex-1 space-y-6">
                <div className="bg-[#121212] rounded-3xl p-6 border border-zinc-900">
                    <h2 className="text-zinc-500 font-black text-[10px] uppercase tracking-widest mb-4">Items</h2>
                    <div className="space-y-4">
                        {cart.map(item => (
                            <div key={item.uid} className="flex justify-between items-center">
                                <div>
                                    <p className="font-bold">{item.name}</p>
                                    <p className="text-zinc-500 text-xs">{item.quantity} x ₹{item.price}</p>
                                </div>
                                <p className="font-black">₹{item.price * item.quantity}</p>
                            </div>
                        ))}
                    </div>
                    <div className="h-px bg-zinc-800 my-4" />
                    <div className="flex justify-between items-center">
                        <span className="text-zinc-400 font-bold">Total Bill</span>
                        <span className="text-2xl font-black text-green-500">₹{total}</span>
                    </div>
                </div>

                <div className="bg-[#121212] rounded-3xl p-6 border border-zinc-900">
                    <h2 className="text-zinc-500 font-black text-[10px] uppercase tracking-widest mb-4">Nutrition Summary</h2>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-3 bg-zinc-900 rounded-xl">
                            <p className="text-zinc-500 text-[10px] font-black uppercase">Calories</p>
                            <p className="text-lg font-black text-white">{cartNutrition.kcal} <span className="text-[10px] text-zinc-600">kcal</span></p>
                        </div>
                        <div className="p-3 bg-zinc-900 rounded-xl">
                            <p className="text-zinc-500 text-[10px] font-black uppercase">Protein</p>
                            <p className="text-lg font-black text-white">{cartNutrition.protein} <span className="text-[10px] text-zinc-600">g</span></p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="fixed bottom-0 left-0 right-0 p-6 bg-black/80 backdrop-blur-md">
                <button
                    onClick={handleConfirmOrder}
                    disabled={loading}
                    className="w-full bg-[#26D326] text-black py-5.5 rounded-full font-black text-lg active:scale-95 transition-all shadow-xl disabled:opacity-50"
                >
                    {loading ? 'Placing Order...' : 'Confirm Order'}
                </button>
            </div>
        </div>
    );
};
