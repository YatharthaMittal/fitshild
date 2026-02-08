// Menu Page Component
import React, { useState, useMemo } from 'react';
import { MenuItem, CartItem } from '../types';
import { CATEGORIES } from '../constants';
import { useMenu } from '../hooks/useMenu';

/**
 * Get current meal time based on current hour
 * meal_times = {
 *   "Breakfast": (3, 11),   # 3:00 AM - 10:59 AM
 *   "Lunch": (11, 16),      # 11:00 AM - 3:59 PM
 *   "Snacks": (16, 17),     # 4:00 PM - 4:59 PM
 *   "Dinner": (17, 3),      # 5:00 PM - 02:59 AM (wraps around midnight)
 * }
 */
const getCurrentMealTime = (): string => {
  const now = new Date();
  const currentHour = now.getHours();

  // Breakfast: 3:00 AM - 10:59 AM (hours 3-10)
  if (currentHour >= 3 && currentHour < 11) {
    return 'Breakfast';
  }

  // Lunch: 11:00 AM - 3:59 PM (hours 11-15)
  if (currentHour >= 11 && currentHour < 16) {
    return 'Lunch';
  }

  // Snacks: 4:00 PM - 4:59 PM (hours 16-16)
  if (currentHour >= 16 && currentHour < 17) {
    return 'Snacks';
  }

  // Dinner: 5:00 PM - 2:59 AM (hours 17-23 or 0-2, wraps around midnight)
  return 'Dinner';
};

/**
 * Get the goal label text based on current meal time
 */
const getMealGoalLabel = (): string => {
  const mealTime = getCurrentMealTime();
  return `Your ${mealTime} Goal`;
};

interface MenuPageProps {
  cart: CartItem[];
  onSelectItem: (item: MenuItem) => void;
  onAddToCart: (item: MenuItem) => void;
  onUpdateQuantity: (id: string, delta: number) => void;
  onCheckout: () => void;
  onEditGoal: () => void;
  onLogin: () => void;
  onProfile: () => void;
  nutritionGoal: any;
  cartNutrition: any;
}

export const MenuPage: React.FC<MenuPageProps> = ({
  cart,
  onSelectItem,
  onAddToCart,
  onUpdateQuantity,
  onCheckout,
  onEditGoal,
  onLogin,
  onProfile,
  nutritionGoal,
  cartNutrition,
}) => {
  const { menuItems, loading, loadMenu } = useMenu();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [vegOnly, setVegOnly] = useState(true);

  // Load menu when component mounts if authenticated
  React.useEffect(() => {
    loadMenu();
  }, []);

  const parseVal = (str: string | undefined) => {
    if (!str) return 0;
    return parseInt(str.replace(/\D/g, '')) || 0;
  };

  const kcalProgress = Math.min(100, (cartNutrition.kcal / nutritionGoal.kcal) * 100);

  const filteredItems = useMemo(() => {
    if (!menuItems || menuItems.length === 0) return [];
    let items = [...menuItems];
    if (searchQuery) items = items.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()));
    else if (selectedCategory !== 'All') items = items.filter(item => item.category === selectedCategory);
    if (vegOnly) {
      items = items.filter((i: any) => {
        // Use food_category as primary source of truth
        const foodCategory = (i.food_category || '').trim();

        // If food_category is explicitly set, use it
        if (foodCategory === 'Vegetarian') {
          return true; // Include vegetarian items
        }
        if (foodCategory === 'Non-Vegetarian' || foodCategory === 'Non-vegetarian') {
          return false; // Exclude non-vegetarian items
        }

        // Fallback to isVeg flags only if food_category is not set
        if (!foodCategory || foodCategory === '') {
          // If isVeg is explicitly true, include it
          if (i.isVeg === true || i.is_veg === true || i.veg === true) {
            return true;
          }
          // If isVeg is explicitly false, exclude it
          if (i.isVeg === false || i.is_veg === false) {
            return false;
          }
        }

        // If we can't determine, exclude it (be safe)
        return false;
      });
    }
    // NOTE: We don't filter out "No Match" items - they should still appear in the list
    // We just don't display the "No Match" badge on the item cards
    return items;
  }, [selectedCategory, vegOnly, searchQuery, menuItems]);

  return (
    <div className={`min-h-screen bg-black ${cart.length > 0 && !searchQuery ? 'pb-48' : 'pb-32'} animate-fade-in`}>
      <header className="flex items-center justify-between p-4 bg-black sticky top-0 z-50">
        <h1 className="text-xl font-black flex items-center">Boketto <span className="ml-1.5 flex items-center justify-center w-4 h-4 rounded-full bg-green-500 text-[10px] text-black font-bold">✓</span></h1>
        <button onClick={onProfile} className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center font-bold text-zinc-400 overflow-hidden text-xs">K</button>
      </header>

      <div className="px-4 py-2 space-y-6">
        <div className="flex items-center space-x-3">
          <div className="relative flex-1 group">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#121212] border border-zinc-800 p-3.5 rounded-2xl pl-11 pr-11 outline-none text-sm font-medium focus:border-green-500 transition-all text-white placeholder-zinc-600"
              placeholder="Search menu..."
            />
            <span className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60">🔍</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-black text-zinc-500 mb-1 uppercase tracking-widest">VEG</span>
            <button
              onClick={() => setVegOnly(!vegOnly)}
              className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${vegOnly ? 'bg-green-500' : 'bg-zinc-700'}`}
            >
              <div className={`w-4 h-4 bg-white rounded-full transition-transform ${vegOnly ? 'translate-x-4' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>

        {!searchQuery && (
          <>
            <div
              className="p-5 bg-zinc-900/40 backdrop-blur-2xl border border-zinc-800/50 rounded-[32px] space-y-4 relative overflow-hidden transition-all duration-300 group cursor-pointer"
              onClick={onEditGoal}
            >
              {/* The Overlay - shown when not personalized (using a simple check for now based on context) */}
              <div
                className="absolute inset-0 z-20 bg-black/40 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center transition-all duration-500 hover:bg-black/30"
                onClick={(e) => { e.stopPropagation(); onLogin(); }}
              >
                <p className="text-[19px] font-black italic mb-3 tracking-tight text-white leading-tight drop-shadow-2xl">“See what's best for you”</p>
                <button
                  onClick={(e) => { e.stopPropagation(); onLogin(); }}
                  className="text-[#26D326] text-[14px] font-black underline uppercase tracking-widest decoration-2 underline-offset-8 drop-shadow-lg active:scale-95 transition-transform"
                >
                  Tap here
                </button>
              </div>

              <div className="flex justify-between items-center px-2 relative z-10">
                <h3 className="text-[11px] font-black text-zinc-500 uppercase tracking-widest">{getMealGoalLabel()}</h3>
                <button onClick={(e) => { e.stopPropagation(); onEditGoal(); }} className="text-zinc-500 text-xs font-black underline uppercase tracking-tight hover:text-green-500 transition-colors">Edit</button>
              </div>

              <div className="flex items-center space-x-6 relative z-10">
                {/* Multi-segmented Progress Ring */}
                <div className="relative w-20 h-20 flex items-center justify-center scale-110">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#27272a" strokeWidth="10" />
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#26D326" strokeWidth="10" strokeDasharray="264" strokeDashoffset={264 - (264 * 0.25)} strokeLinecap="round" className="opacity-80" />
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#ffde34" strokeWidth="10" strokeDasharray="264" strokeDashoffset={264 - (264 * 0.15)} transform="rotate(90 50 50)" strokeLinecap="round" className="opacity-70" />
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#7209b7" strokeWidth="10" strokeDasharray="264" strokeDashoffset={264 - (264 * 0.20)} transform="rotate(160 50 50)" strokeLinecap="round" className="opacity-80" />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-xl font-black text-white leading-none">{nutritionGoal.kcal}</span>
                    <span className="text-[9px] text-zinc-500 font-black uppercase tracking-tighter mt-0.5">Kcal</span>
                  </div>
                </div>

                <div className="flex-1 grid grid-cols-2 gap-y-4 gap-x-2">
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-1.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#26D326]" />
                      <span className="text-[14px] font-black text-white">{nutritionGoal.protein || 25}gm</span>
                    </div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mt-0.5">Protein</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-1.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#ffde34]" />
                      <span className="text-[14px] font-black text-white">{nutritionGoal.carb || 90}gm</span>
                    </div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mt-0.5">Carbs</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-1.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#7209b7]" />
                      <span className="text-[14px] font-black text-white">{nutritionGoal.fat || 18}gm</span>
                    </div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mt-0.5">Fat</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-1.5">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#f72585]" />
                      <span className="text-[14px] font-black text-white">{nutritionGoal.fiber || 18}gm</span>
                    </div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mt-0.5">Fiber</span>
                  </div>
                </div>
              </div>

              <div className="mt-2 relative h-1.5 bg-zinc-800/50 rounded-full overflow-hidden z-10 w-full">
                <div
                  className="absolute top-0 left-0 h-full bg-green-500 rounded-full transition-all duration-1000 ease-out shadow-[0_0_10px_rgba(34,197,94,0.4)]"
                  style={{ width: `${kcalProgress}%` }}
                />
              </div>
            </div>

            <div className="flex space-x-3 overflow-x-auto no-scrollbar py-2">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-6 py-2 rounded-full text-[13px] font-bold border transition-all whitespace-nowrap ${selectedCategory === cat ? 'bg-black text-white border-green-500' : 'bg-[#121212] text-zinc-400 border-transparent'}`}
                >{cat}</button>
              ))}
            </div>

            <div className="space-y-12 pt-6">
              {loading && <div className="text-center text-zinc-500 py-8">Loading menu from API...</div>}
              {!loading && menuItems.length === 0 && <div className="text-center text-zinc-500 py-8 space-y-2">
                <p>No menu items available.</p>
                <p className="text-xs">Please login to see personalized menu.</p>
              </div>}
              {!loading && menuItems.length > 0 && filteredItems.length === 0 && <div className="text-center text-zinc-500 py-8">No items match your filters</div>}
              {!loading && filteredItems.map(item => {
                const q = cart.find((c: any) => c.id === item.id)?.quantity || 0;
                return (
                  <div key={item.id} className="relative flex justify-between items-start pb-10 last:pb-4 group cursor-pointer" onClick={() => onSelectItem(item)}>
                    <div className="flex-1 pr-4 space-y-2.5">
                      {/* Shield Icon */}
                      <div className="flex items-center mb-0.5">
                        <svg width="18" height="20" viewBox="0 0 16 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M8 0L1 3V8.1C1 12.078 3.982 15.786 8 18C12.018 15.786 15 12.078 15 8.1V3L8 0Z" fill="#26D326" />
                          <path d="M11 7L7 11L5 9" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>

                      {/* Macros Row */}
                      <div className="flex items-center space-x-3.5 flex-wrap gap-y-1">
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.3)]" />
                          <span className="text-white font-bold text-[16px] leading-none mb-0.5">{parseVal(item.protein)}<span className="text-[11px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-400 font-normal text-[14px] leading-none">Protein</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-[#8fb6ff] shadow-[0_0_8px_rgba(143,182,255,0.3)]" />
                          <span className="text-white font-bold text-[16px] leading-none mb-0.5">{parseVal(item.carb)}<span className="text-[11px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-400 font-normal text-[14px] leading-none">Carb</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-[#9d4edd] shadow-[0_0_8px_rgba(157,78,221,0.3)]" />
                          <span className="text-white font-bold text-[16px] leading-none mb-0.5">{parseVal(item.fat)}<span className="text-[11px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-400 font-normal text-[14px] leading-none">Fat</span>
                        </div>
                      </div>

                      {/* Kcal */}
                      <div className="text-[14px] font-bold text-[#26D326] tracking-tight">
                        {item.kcal} Kcal
                      </div>

                      {/* Tag */}
                      {item.tags && item.tags.length > 0 && (
                        <div className="flex items-center pt-1">
                          {item.tags.map(tag => (
                            <span key={tag} className="px-3 py-1.5 rounded-lg border border-[#3d2c17]/60 bg-[#1a140d] text-[#c5a363] text-[11px] font-bold tracking-wide">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Name and Price */}
                      <div className="pt-2">
                        <h3 className="text-[18px] font-medium text-white/90 leading-tight">{item.name}</h3>
                        <p className="text-zinc-500 text-[15px] font-medium mt-1">₹{item.price}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      {/* Only show image if it exists */}
                      {item.image && item.image.trim() !== '' && (
                        <div className="relative">
                          <img src={item.image} className="w-[120px] h-[120px] rounded-[24px] object-cover shadow-2xl border border-zinc-900/50" alt="" />

                          {/* Image Overlays */}
                          <div className="absolute top-2 right-2 flex items-center space-x-1.5 bg-black/40 backdrop-blur-md p-1.5 rounded-xl border border-white/5">
                            {item.isBestSeller && (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-yellow-500">
                                <path d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z" fill="currentColor" />
                                <path d="M19.62 10.5C19.82 10.03 20 9.52 20 9C20 6.79 18.21 5 16 5C14.79 5 13.71 5.54 13 6.39C12.29 5.54 11.21 5 10 5C7.79 5 6 6.79 6 9C6 9.52 6.18 10.03 6.38 10.5M4 12V14C4 18.42 7 22.54 11 25C15.01 22.54 18 18.42 18 14V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-orange-500">
                              <path d="M8.5 14.5C8.5 14.5 10 13 10 11.5C10 10.5 9.5 9.5 9.5 8.5C9.5 7 11 5.5 11 5.5C11 5.5 12.5 7 12.5 8.5C12.5 9.5 12 10.5 12 11.5C12 13 13.5 14.5 13.5 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                              <path d="M11 19C14.866 19 18 15.866 18 12C18 10.5 17.5 9.15 16.7 8.05C15.8 11.2 13.5 13.5 10.5 14.5C9.4 14.8 8.15 15 7 15C7 17.2091 8.79086 19 11 19Z" fill="currentColor" />
                            </svg>
                            {(() => {
                              const isNonVeg = item.food_category === 'Non-Vegetarian';
                              const isVegItem = item.food_category === 'Vegetarian' || (item.isVeg && !isNonVeg);
                              return isVegItem ? (
                                <div className="w-4 h-4 border-2 border-green-600 flex items-center justify-center rounded-sm bg-black/40">
                                  <div className="w-2 h-2 rounded-full bg-green-600" />
                                </div>
                              ) : (
                                <img src="/assets/non_veg_indicator_fs2025.png" className="w-4 h-4 object-contain" alt="Non-Veg" />
                              );
                            })()}
                          </div>

                          <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 w-[90px] h-[44px]">
                            {q === 0 ?
                              <button onClick={(e) => { e.stopPropagation(); onAddToCart(item); }} className="w-full h-full bg-[#1c1c1e] border border-zinc-800 text-[#26D326] rounded-2xl text-[16px] font-bold active:scale-95 transition-all shadow-2xl flex items-center justify-center">Add</button>
                              : <div className="w-full h-full bg-[#1c1c1e] text-white rounded-2xl flex items-center justify-between px-2.5 shadow-2xl border border-zinc-800" onClick={e => e.stopPropagation()}><button onClick={() => onUpdateQuantity(item.id, -1)} className="text-zinc-500 font-bold px-1.5 text-lg">－</button><span className="font-bold text-[15px] text-[#26D326]">{q}</span><button onClick={() => onUpdateQuantity(item.id, 1)} className="text-[#26D326] font-bold px-1.5 text-lg">＋</button></div>
                            }
                          </div>
                        </div>
                      )}
                      {/* Add button shown even if no image */}
                      {(!item.image || item.image.trim() === '') && (
                        <div className="w-[90px] h-[44px] mt-2">
                          {q === 0 ?
                            <button onClick={(e) => { e.stopPropagation(); onAddToCart(item); }} className="w-full h-full bg-[#1c1c1e] border border-zinc-800 text-[#26D326] rounded-2xl text-[16px] font-bold active:scale-95 transition-all shadow-2xl flex items-center justify-center">Add</button>
                            : <div className="w-full h-full bg-[#1c1c1e] text-white rounded-2xl flex items-center justify-between px-2.5 shadow-2xl border border-zinc-800" onClick={e => e.stopPropagation()}><button onClick={() => onUpdateQuantity(item.id, -1)} className="text-zinc-500 font-bold px-1.5 text-lg">－</button><span className="font-bold text-[15px] text-[#26D326]">{q}</span><button onClick={() => onUpdateQuantity(item.id, 1)} className="text-[#26D326] font-bold px-1.5 text-lg">＋</button></div>
                          }
                        </div>
                      )}
                      {item.isCustomizable && (
                        <p className="text-[11px] text-zinc-500 font-bold mt-10 uppercase tracking-widest opacity-60">Customisable</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {cart.length > 0 && !searchQuery && (
        <div className="fixed bottom-0 left-0 right-0 p-6 bg-black/80 backdrop-blur-md z-40 border-t border-zinc-900 animate-slide-up">
          <div className="max-w-md mx-auto bg-[#1a1a1a] rounded-[24px] p-2 flex items-center justify-between border border-zinc-800 shadow-2xl h-[70px]">
            <div className="flex-1 flex items-center px-4"><span className="text-white font-black text-sm">{cart.length} Items</span></div>
            <button onClick={onCheckout} className="bg-[#26D326] text-black px-10 py-4 rounded-full font-black text-sm active:scale-95 transition-all">Continue</button>
          </div>
        </div>
      )}
    </div>
  );
};

