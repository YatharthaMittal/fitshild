// Menu Hook
import { useState, useEffect } from 'react';
import * as authService from '../services/authService';
import { getUserId, getRestroId } from '../config';
import * as apiService from '../services/apiService';
import { MenuItem } from '../types';

export const useMenu = () => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadMenu = async () => {
    const userId = getUserId();
    const token = apiService.getAuthToken();

    if (!userId) {
      console.warn('⚠️ Cannot load menu: Missing userId');
      setMenuItems([]);
      return;
    }

    if (!token) {
      console.warn('ℹ️ Loading menu without authentication token (anonymous session)');
    }

    setLoading(true);
    setError('');

    try {
      console.log('🍽️ useMenu: Loading menu...');
      const apiMenuItems = await authService.loadMenu();

      if (apiMenuItems.length > 0) {
        const transformedMenu = apiMenuItems.map((item: any) => ({
          id: item.dish_id || item.id,
          name: item.name || item.dish_name || 'Unknown',
          description: item.description || '',
          price: item.price || 0,
          kcal: item.kcal || 0,
          protein: item.protein || '0g',
          carb: item.carb || item.carbs || '0g',
          fat: item.fat || '0g',
          fiber: item.fiber || '0g',
          image: item.image || item.image_url || '',
          category: item.category || item.category_name || 'All',
          tags: item.tags || [],
          isVeg: item.is_veg !== undefined ? item.is_veg : (item.veg || false),
          food_category: item.food_category || (item.is_veg || item.veg ? 'Vegetarian' : 'Non-Vegetarian'),
          isCustomizable: item.is_customizable !== undefined ? item.is_customizable : (item.customizable || false),
          ingredients: item.ingredients || [],
          match: item.match || item.match_tag || null,
          verified: item.verified || false,
          food_claims: item.food_claims || [],
        }));
        setMenuItems(transformedMenu);
        console.log('✅ Menu loaded:', transformedMenu.length, 'items');
      } else {
        setMenuItems([]);
        console.log('⚠️ No menu items returned from API');
      }
    } catch (err: any) {
      console.error('❌ Failed to load menu:', err);
      setError(err.message || 'Failed to load menu');
      setMenuItems([]);
    } finally {
      setLoading(false);
    }
  };

  return {
    menuItems,
    loading,
    error,
    loadMenu,
    setMenuItems,
  };
};

