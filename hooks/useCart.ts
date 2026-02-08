import { useState, useCallback } from 'react';
import * as apiService from '../services/apiService';
import { getUserId, getRestroId, getCartId, setCartId } from '../config';
import { CartItem, MenuItem } from '../types';

export const useCart = () => {
    const [cart, setCart] = useState<CartItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const initCart = useCallback(async () => {
        const userId = getUserId();
        const restroId = getRestroId();
        if (!userId || !restroId) return;

        try {
            setLoading(true);
            // Create cart if it doesn't exist
            let cartId = getCartId();
            if (!cartId) {
                const response = await apiService.createCart({ user_id: userId, restro_id: restroId });
                if (response.success && response.cart_id) {
                    setCartId(response.cart_id);
                    cartId = response.cart_id;
                }
            }
            // Note: get-menu or cart APIs might reload cart state
        } catch (err: any) {
            console.error('Failed to init cart:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    const addToCart = async (item: MenuItem, quantity: number = 1) => {
        const userId = getUserId();
        const restroId = getRestroId();
        let cartId = getCartId();

        if (!userId || !restroId) return;

        try {
            setLoading(true);
            if (!cartId) {
                const createRes = await apiService.createCart({ user_id: userId, restro_id: restroId });
                if (createRes.success && createRes.cart_id) {
                    cartId = createRes.cart_id;
                    setCartId(cartId);
                }
            }

            if (cartId) {
                const response = await apiService.addToCart({
                    cart_id: cartId,
                    user_id: userId,
                    restro_id: restroId,
                    dish_id: item.dish_id || (item as any).id,
                    quantity,
                    dish_type: 'normal'
                });

                if (response.success) {
                    // Update local state - for simplicity in this demo we update manually
                    // In a real app we'd use the response.cart data
                    setCart(prev => {
                        const existing = prev.find(c => c.id === item.id);
                        if (existing) {
                            return prev.map(c => c.id === item.id ? { ...c, quantity: c.quantity + quantity } : c);
                        }
                        return [...prev, { ...item, uid: Math.random().toString(), quantity, extras: [] } as CartItem];
                    });
                }
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const updateQuantity = async (itemId: string, delta: number) => {
        const cartId = getCartId();
        if (!cartId) return;

        setCart(prev => {
            const existing = prev.find(c => c.id === itemId);
            if (!existing) return prev;

            const newQuantity = Math.max(0, existing.quantity + delta);
            if (newQuantity === 0) {
                return prev.filter(c => c.id !== itemId);
            }

            return prev.map(c => c.id === itemId ? { ...c, quantity: newQuantity } : c);
        });

        // Fire and forget API update or handle it properly
        try {
            const existingItem = cart.find(c => c.id === itemId);
            if (existingItem) {
                await apiService.updateCartQuantity({
                    cart_id: cartId,
                    dishes: [{
                        dish_id: itemId,
                        quantity: Math.max(0, existingItem.quantity + delta)
                    }]
                });
            }
        } catch (err) {
            console.error('Sync error:', err);
        }
    };

    return {
        cart,
        setCart,
        loading,
        error,
        addToCart,
        updateQuantity,
        initCart
    };
};
