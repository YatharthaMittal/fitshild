
import { MenuItem } from './types';

export const MENU_ITEMS: MenuItem[] = [
  {
    id: '1',
    name: 'Grilled Paneer Tikka',
    description: 'Grilled paneer tikka is a popular Indian vegetarian starter featuring marinated cubes of paneer and vegetables, skewered and grilled to perfection.',
    price: 240,
    kcal: 634,
    protein: '25g',
    carb: '13g',
    fat: '52g',
    fiber: '1g',
    image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c175f0?auto=format&fit=crop&q=80&w=400',
    category: 'Signature',
    tags: ['Rich Calcium'],
    isVeg: true,
    isBestSeller: true,
    isMatch: 'Best Match',
    verified: true,
    isCustomizable: false,
    ingredients: [
      { name: 'Amul fresh paneer', amount: '115g' },
      { name: 'Yogurt', amount: '29g' },
      { name: 'Bell pappers green', amount: '14g' },
      { name: 'Onions', amount: '14g' },
      { name: 'Spices turmeric', amount: '1g' },
      { name: 'Vegetable oil', amount: '10ml' }
    ]
  },
  {
    id: '2',
    name: 'Veggie Paradise Cheese Burst',
    description: 'A delight for veggie lovers! Loaded with premium vegetables and our signature cheese burst crust.',
    price: 250,
    kcal: 622,
    protein: '24g',
    carb: '24g',
    fat: '24g',
    fiber: '24g',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&q=80&w=400',
    category: 'Signature',
    tags: ['Best Match'],
    isVeg: true,
    isMatch: 'Good Match',
    isCustomizable: true,
    ingredients: [
      { name: 'Pizza Dough', amount: '150g' },
      { name: 'Mozzarella', amount: '80g' },
      { name: 'Capsicum', amount: '20g' },
      { name: 'Olives', amount: '10g' }
    ]
  },
  {
    id: '3',
    name: 'Burger With Meat',
    description: 'Classic meat burger with succulent patty.',
    price: 190,
    kcal: 340,
    protein: '24g',
    carb: '24g',
    fat: '24g',
    fiber: '1g',
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&q=80&w=400',
    category: 'Burgers & Wraps',
    tags: ['Value Meal'],
    isVeg: false,
    isCustomizable: true,
    ingredients: [{ name: 'Patty', amount: '100g' }]
  },
  {
    id: '4',
    name: 'Broccoli Almond Soup',
    description: 'Creamy and nutritious soup.',
    price: 280,
    kcal: 180,
    protein: '8g',
    carb: '12g',
    fat: '10g',
    fiber: '5g',
    image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&q=80&w=400',
    category: 'Fries & Sides',
    tags: ['Healthy'],
    isVeg: true,
    isCustomizable: false,
    ingredients: [{ name: 'Broccoli', amount: '150g' }]
  }
];

export const CATEGORIES = [
  'All',
  'Signature',
  'Recommended for you',
  'Newly Launched',
  'Burgers With Milet Bun',
  'Group Sharing Combos',
  'McSaver Combos (2 Pc Meals)',
  'Burger Combos (3 Pc Meals)',
  'Burgers & Wraps',
  'Fries & Sides',
  'Coffee & Beverages (Hot and Cold)',
  'Cakes Brownies and Cookies',
  'Desserts'
];

export const AVOID_LIST = ['Peanuts', 'Milk', 'Onion', 'Garlic', 'Refined flour', 'Potato', 'Soy', 'Mushroom'];
