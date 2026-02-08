import React, { useState, useEffect, useMemo } from 'react';
import { MENU_ITEMS } from './constants';

const parseVal = (val: any) => {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') {
    const rounded = Math.round(val);
    return isNaN(rounded) ? 0 : rounded;
  }
  if (typeof val === 'string') return parseInt(val.replace(/\D/g, '')) || 0;
  return 0;
};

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

function ViewMenu(props: any) {
  const { onSelect, onAdd, updateQuantity, cart, cartCount, onCheckout, onEditGoal, onTapHere, onProfile, nutritionGoal, cartNutrition, searchQuery, setSearchQuery, selectedCategory, setSelectedCategory, categories, userName } = props;
  const [vegOnly, setVegOnly] = useState(true);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const kcalProgress = Math.min(100, (cartNutrition.kcal / nutritionGoal.kcal) * 100);

  const filteredItems = useMemo(() => {
    const hasApiData = props.menuItems && props.menuItems.length > 0;
    const sourceItems = hasApiData ? props.menuItems : MENU_ITEMS;

    let items = sourceItems;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      items = items.filter((item: any) => {
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const descMatch = (item.description || '').toLowerCase().includes(q);
        const tagMatch = item.tags?.some((t: string) => t.toLowerCase().includes(q));
        const ingredientMatch = item.ingredients?.some((ig: any) => (ig.name || '').toLowerCase().includes(q));

        // Exact or partial numeric matches for macros/kcal
        const kcalMatch = String(item.kcal || '').includes(q);
        const proteinMatch = String(item.protein || '').includes(q);
        const carbMatch = String(item.carb || '').includes(q);
        const fatMatch = String(item.fat || '').includes(q);
        const fiberMatch = String(item.fiber || '').includes(q);

        return nameMatch || descMatch || tagMatch || ingredientMatch || kcalMatch || proteinMatch || carbMatch || fatMatch || fiberMatch;
      });
    } else if (selectedCategory !== 'All') {
      if (selectedCategory === 'For You') {
        // For "For You" category, only show items with match values (Best Match or Good Match)
        items = items.filter((item: any) => {
          const matchValue = item.match || item.match_tag;
          return matchValue === 'Best Match' || matchValue === 'Good Match';
        });
      } else {
        items = items.filter((item: any) => item.category === selectedCategory);
      }
    }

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

    // FINAL SAFETY: De-duplicate to prevent React key errors
    const seenIds = new Set();
    let finalItems = items.filter(item => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });

    // Unified sorting logic
    const metric = (selectedCategory === 'Low Kcal' || selectedCategory === 'Gluten Free') ? 'kcal' : 'protein';
    let effectiveOrder = sortOrder;

    if (!effectiveOrder) {
      if (selectedCategory === 'High Protein') effectiveOrder = 'desc';
      else if (selectedCategory === 'Low Kcal' || selectedCategory === 'Gluten Free') effectiveOrder = 'asc';
    }

    if (effectiveOrder) {
      finalItems = [...finalItems].sort((a, b) => {
        const valA = parseVal(a[metric]);
        const valB = parseVal(b[metric]);
        return effectiveOrder === 'asc' ? valA - valB : valB - valA;
      });
    }

    return finalItems;
  }, [props.menuItems, selectedCategory, vegOnly, searchQuery, sortOrder]);

  const totalGrams = (nutritionGoal.protein || 0) + (nutritionGoal.carb || 0) + (nutritionGoal.fat || 0) + (nutritionGoal.fiber || 18);
  const circ = 264;
  const pRatio = (nutritionGoal.protein || 0) / totalGrams;
  const cRatio = (nutritionGoal.carb || 0) / totalGrams;
  const fRatio = (nutritionGoal.fat || 0) / totalGrams;
  const fiRatio = (nutritionGoal.fiber || 18) / totalGrams;

  return (
    <div className={`min-h-screen bg-black ${cartCount > 0 && !searchQuery ? 'pb-48' : 'pb-32'} animate-fade-in relative`}>
      <div className="fixed top-0 left-0 right-0 max-w-md mx-auto z-50 bg-black/95 backdrop-blur-3xl border-b border-white/[0.05]">
        <header className="flex items-center justify-between p-3">
          <div className="flex-1 flex items-center space-x-1.5 overflow-hidden">
            <span className="text-lg font-bold text-white truncate">{props.restaurantInfo?.name || 'Fitshield'}</span>
            {props.restaurantInfo?.verified && (
              <div className="flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#8FFC86]">
                <svg width="8" height="8" viewBox="0 0 16 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M8 0L1 3V8.1C1 12.078 3.982 15.786 8 18C12.018 15.786 15 12.078 15 8.1V3L8 0Z" fill="black" />
                  <path d="M11 7L7 11L5 9" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </div>
          <div className="flex-shrink-0 flex justify-end">
            <button onClick={onProfile} className="w-8 h-8 backdrop-blur-md rounded-full flex items-center justify-center font-bold text-white overflow-hidden text-[10px] uppercase border border-white/10" style={{ backgroundColor: '#86A788' }}>
              {userName?.charAt(0) || 'U'}
            </button>
          </div>
        </header>

        <div className="px-4 pb-3 space-y-4">
          <div className="flex items-center space-x-3">
            <div className="relative flex-1 group">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#222328] h-[46px] rounded-full pl-11 pr-11 outline-none text-sm font-medium transition-all text-white placeholder-zinc-600"
                placeholder="Search..."
              />
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.5" y2="16.5" />
                </svg>
              </div>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-black text-zinc-500 mb-1 uppercase tracking-widest">VEG</span>
              <button
                onClick={() => setVegOnly(!vegOnly)}
                className={`w-9 h-5 rounded-full transition-all flex items-center relative border-2 ${vegOnly ? 'bg-[#22c55e] border-[#22c55e]' : 'bg-zinc-600 border-zinc-600'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full absolute right-[1px] border-2 transition-all ${vegOnly ? 'border-[#22c55e]' : 'border-zinc-600'}`} />
              </button>
            </div>
          </div>

          {!searchQuery && props.showGoalCard && (
            isScrolled ? (
              <div
                onClick={props.isPersonalized ? onEditGoal : onTapHere}
                className="w-full h-[48px] bg-gradient-to-r from-[#B5FF9F] to-[#8FFC86] rounded-2xl flex items-center justify-between px-5 cursor-pointer mx-auto shadow-lg animate-fade-in border border-white/10"
              >
                <span className="text-black font-bold text-[15px] tracking-tight">
                  {props.isPersonalized ? "“Your nutrition goal is ready”" : '“Tap to see what\'s best for you ”'}
                </span>
                <div className="flex items-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            ) : (
              <div
                className="w-full h-[119px] bg-[#1c1c1e] rounded-[12px] p-3 overflow-hidden transition-all duration-300 cursor-pointer border border-white/5 relative mx-auto"
                onClick={props.isPersonalized ? onEditGoal : props.onTapHere}
              >
                <div className={`transition-all duration-500 ${!props.isPersonalized ? 'opacity-20 blur-[2px] grayscale-[0.5]' : 'opacity-100'}`}>
                  <div className="flex justify-between items-center px-2 mb-[7px]">
                    <h2 className="text-[18px] font-medium text-white/90">{getMealGoalLabel()}</h2>
                    <button
                      onClick={(e) => { e.stopPropagation(); onEditGoal(); }}
                      className="text-[#8FFC86] text-[16px] font-bold underline underline-offset-4 decoration-2"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="flex items-center gap-[7px]">
                    {/* Multicolored Calorie Ring - 67x67px */}
                    <div className="relative w-[67px] h-[67px] flex items-center justify-center shrink-0">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="42" fill="none" stroke="#27272a" strokeWidth="8" />
                        {/* Protein - Yellow */}
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#FDFD96" strokeWidth="8"
                          strokeDasharray={circ} strokeDashoffset={circ - (circ * pRatio)}
                          strokeLinecap="round" transform="rotate(0 50 50)"
                        />
                        {/* Carb - Cyan */}
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#90E0EF" strokeWidth="8"
                          strokeDasharray={circ} strokeDashoffset={circ - (circ * cRatio)}
                          strokeLinecap="round" transform={`rotate(${pRatio * 360} 50 50)`}
                        />
                        {/* Fat - Purple */}
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#B794F4" strokeWidth="8"
                          strokeDasharray={circ} strokeDashoffset={circ - (circ * fRatio)}
                          strokeLinecap="round" transform={`rotate(${(pRatio + cRatio) * 360} 50 50)`}
                        />
                        {/* Fiber - Pink */}
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#F687B3" strokeWidth="8"
                          strokeDasharray={circ} strokeDashoffset={circ - (circ * fiRatio)}
                          strokeLinecap="round" transform={`rotate(${(pRatio + cRatio + fRatio) * 360} 50 50)`}
                        />
                      </svg>
                      <div className="absolute flex flex-col items-center">
                        <span className="text-[14px] font-black text-white leading-none tracking-tight">{Math.round(nutritionGoal.kcal)}</span>
                        <span className="text-[8px] text-zinc-400 font-bold mt-0.5">Kcal</span>
                      </div>
                    </div>

                    {/* Macro Details Panel - Figma Specs adjusted for responsiveness */}
                    <div className="flex-1 h-[65px] bg-[#18171C] rounded-[12px] p-3 flex items-center justify-between border-[0.6px]" style={{ borderColor: '#2F2F2F' }}>
                      {[
                        { label: 'Protein', value: Math.round(nutritionGoal.protein), dot: '#FDFD96' },
                        { label: 'Carb', value: Math.round(nutritionGoal.carb), dot: '#90E0EF' },
                        { label: 'Fat', value: Math.round(nutritionGoal.fat), dot: '#B794F4' },
                        { label: 'Fiber', value: Math.round(nutritionGoal.fiber || 18), dot: '#F687B3' }
                      ].map((item, idx, arr) => (
                        <React.Fragment key={item.label}>
                          <div className="flex flex-col items-center justify-center space-y-1">
                            <div className="flex items-center space-x-1 justify-center h-[18px]">
                              <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.dot }} />
                              <div className="w-[29px] flex justify-center items-center">
                                <span className="text-[12px] text-white text-center" style={{ fontFamily: 'Lexend', fontWeight: 500, lineHeight: '100%' }}>{item.value}<span className="text-[8px] opacity-70 ml-0.5">gm</span></span>
                              </div>
                            </div>
                            <div className="w-[42px] h-[15px] flex justify-center items-center">
                              <span className="text-[12px] font-normal text-zinc-500 leading-none text-center">{item.label}</span>
                            </div>
                          </div>
                          {idx < arr.length - 1 && (
                            <div className="w-[1px] h-6 bg-white/5 shrink-0" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Non-personalized Overlay */}
                {!props.isPersonalized && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[1px]">
                    <h3 className="text-white text-[22px] font-bold tracking-tight mb-2">
                      “See what’s best for you”
                    </h3>
                    <button
                      onClick={(e) => { e.stopPropagation(); props.onTapHere(); }}
                      className="text-[#8FFC86] text-[18px] font-bold underline underline-offset-4 decoration-2"
                    >
                      Tap here
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          <div className="flex space-x-3 overflow-x-auto no-scrollbar py-1">
            {categories.map((cat: string) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-5 h-[42px] rounded-full text-[14px] font-medium border transition-all whitespace-nowrap flex items-center space-x-2 ${selectedCategory === cat ? 'bg-black text-white border-[#8FFC86]' : 'bg-[#222328] text-zinc-400 border-transparent'}`}
              >
                {cat === 'For You' && <span className="text-yellow-400 text-lg">⭐</span>}
                <span>{cat}</span>
              </button>
            ))}
          </div>
          <div className="flex justify-between items-center pt-2">
            <div className="space-y-0.5">
              <h2 className="text-[20px] font-black text-white tracking-tight">
                {selectedCategory === 'All' ? 'Recommended for you' : selectedCategory}
              </h2>
              <div className="flex items-center space-x-1.5 opacity-60">
                <span className="text-[10px] border border-white/40 rounded-full w-3 h-3 flex items-center justify-center text-[7px] font-bold italic">i</span>
                <span className="text-[10px] font-medium text-white italic">
                  {sortOrder === 'desc' ? 'Sorted by highest protein' : sortOrder === 'asc' ? 'Sorted by lowest protein' : 'Personalized for your goal'}
                </span>
              </div>
            </div>
            <div className="relative">
              <button
                onClick={(e) => { e.stopPropagation(); setIsSortOpen(!isSortOpen); }}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${isSortOpen ? 'bg-zinc-800' : 'active:bg-zinc-800'}`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-white/90">
                  <path d="M7 4v16M10 17l-3 3-3-3M17 20V4M14 7l3-3 3 3" />
                </svg>
              </button>

              {isSortOpen && (
                <>
                  <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[100]" onClick={() => setIsSortOpen(false)} />
                  <div className="absolute right-0 top-12 w-[180px] bg-[#1c1c1e] border border-zinc-800 rounded-[20px] p-1.5 shadow-2xl z-[101] animate-fade-in origin-top-right">
                    <div className="absolute -top-[7px] right-6 w-3 h-3 bg-[#1c1c1e] rotate-45 border-t border-l border-zinc-800" />
                    <div className="p-3 pb-1.5 text-white/50 font-bold text-[13px] tracking-wide font-quicksand">Sort</div>
                    <div className="space-y-0.5">
                      <button
                        onClick={() => { setSortOrder('asc'); setIsSortOpen(false); }}
                        className="w-full text-left p-3 flex items-center space-x-3 transition-colors group"
                      >
                        <div className="w-4 h-4 rounded-full border border-[#8FFC86] flex items-center justify-center shrink-0">
                          {sortOrder === 'asc' && <div className="w-2 h-2 rounded-full bg-[#8FFC86]" />}
                        </div>
                        <span className="text-[14px] font-medium text-white font-quicksand leading-none">Low to High</span>
                      </button>
                      <button
                        onClick={() => { setSortOrder('desc'); setIsSortOpen(false); }}
                        className="w-full text-left p-3 flex items-center space-x-3 transition-colors group"
                      >
                        <div className="w-4 h-4 rounded-full border border-[#8FFC86] flex items-center justify-center shrink-0">
                          {sortOrder === 'desc' && <div className="w-2 h-2 rounded-full bg-[#8FFC86]" />}
                        </div>
                        <span className="text-[14px] font-medium text-white font-quicksand leading-none">High to Low</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Spacer to push product list below the fixed header */}
      <div className={`transition-all duration-300 ${!searchQuery && props.showGoalCard ? (isScrolled ? 'h-[310px]' : (['High Protein', 'Low Kcal', 'Gluten Free', 'For You'].includes(selectedCategory) ? 'h-[365px]' : 'h-[333px]')) : 'h-[140px]'}`} />

      <div className="flex flex-col pb-12">

        <div className="flex flex-col" style={{ gap: '12px', backgroundColor: '#000000' }}>

          {filteredItems.map(item => {
            const q = cart.filter((c: any) => c.id === item.id).reduce((sum: number, c: any) => sum + c.quantity, 0);
            return (
              <div key={item.id} className="w-full px-4 py-3" style={{ backgroundColor: 'rgba(24, 25, 27, 1)' }}>
                <div className="w-full h-[155px] flex gap-3 cursor-pointer" onClick={() => onSelect(item)}>
                  {/* Left Side - Flexible width */}
                  <div className="flex-1 h-[155px] flex flex-col gap-3">
                    <div className="flex flex-col gap-2">
                      {/* Shield Icon */}
                      <div className="flex items-center">
                        <svg width="22" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12 2L4 5V11C4 16.19 7.41 21.05 12 22.5C16.59 21.05 20 16.19 20 11V5L12 2Z" fill="#A4F133" />
                          <path d="M9 12L11 14L15 10" stroke="#000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>

                      {/* Macros Row */}
                      <div className="flex items-center space-x-4 flex-wrap gap-y-1">
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-[#E8C872]" />
                          <span className="text-white font-black text-[18px] leading-none" style={{ fontFamily: 'Quicksand' }}>{parseVal(item.protein)}<span className="text-[12px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-300 font-light text-[15px] leading-none ml-1" style={{ fontFamily: 'Quicksand' }}>Protein</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-[#8fb6ff]" />
                          <span className="text-white font-black text-[18px] leading-none" style={{ fontFamily: 'Quicksand' }}>{parseVal(item.carb)}<span className="text-[12px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-300 font-light text-[15px] leading-none ml-1" style={{ fontFamily: 'Quicksand' }}>Carb</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-[#9d4edd]" />
                          <span className="text-white font-black text-[18px] leading-none" style={{ fontFamily: 'Quicksand' }}>{parseVal(item.fat)}<span className="text-[12px] font-medium ml-0.5">g</span></span>
                          <span className="text-zinc-300 font-light text-[15px] leading-none ml-1" style={{ fontFamily: 'Quicksand' }}>Fat</span>
                        </div>
                      </div>

                      {/* Kcal */}
                      <div className="text-[18px] font-bold text-[#8FFC86] tracking-tight pt-1" style={{ fontFamily: 'Quicksand' }}>
                        {item.kcal} Kcal
                      </div>

                      {/* Food Claims / Tags Badge - Don't show "No Match" */}
                      {(() => {
                        const matchValue = item.match || item.match_tag;
                        const foodClaimOrTag = item.food_claims?.[0] || item.tags?.[0];
                        // Only show if it's not "No Match"
                        if (foodClaimOrTag && foodClaimOrTag !== 'No Match' && matchValue !== 'No Match') {
                          return (
                            <div className="flex items-center pt-2">
                              <span className="px-3 py-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 text-[#D4AF37] text-[13px] font-bold tracking-wide uppercase">
                                {foodClaimOrTag}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}

                      {/* Name and Price */}
                      <div className="pt-3">
                        <h3 className="text-[22px] font-black text-white leading-tight tracking-tight font-quicksand">{item.name}</h3>
                        <p className="text-zinc-400 text-[18px] font-medium mt-1 font-quicksand">₹{item.price}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      {/* Image Container - Only show if image exists */}
                      {item.image && item.image.trim() !== '' && (
                        <div className="relative w-[80px] h-[80px]">
                          <img src={item.image} className="w-full h-full rounded-[16px] object-cover shadow-2xl" alt="" />

                          {/* Image Overlays - Figma Style Top Bar */}
                          <div
                            className="absolute top-0 left-0 w-[80px] h-[27px] flex items-center justify-center gap-1.5 px-2 rounded-tl-[12px] rounded-tr-[12px] z-10"
                            style={{ background: 'linear-gradient(180deg, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0) 100%)' }}
                          >
                            <img src="/assets/best_seller.png" className="w-[14px] h-[14px] object-contain opacity-90" alt="Best Seller" />
                            <img src="/assets/trending.png" className="w-[14px] h-[14px] object-contain opacity-90" alt="Trending" />
                            <img
                              src={(item.food_category === 'Non-Vegetarian') ? "/assets/non_veg_indicator_fs2025.png" : "/assets/veg.png"}
                              className="w-[14px] h-[14px] object-contain opacity-90"
                              alt={(item.food_category === 'Non-Vegetarian') ? "Non-Veg" : "Veg"}
                            />
                          </div>
                        </div>
                      )}

                      {/* Button Section - Below Image */}
                      <div className="mt-2 w-[70px] h-[28px]">
                        {q === 0 ? (
                          <button
                            onClick={(e) => { e.stopPropagation(); onAdd(item); }}
                            className="w-full h-full bg-[#222328] text-[#8FFC86] rounded-[10px] text-[12px] font-bold active:scale-95 transition-all shadow-lg flex items-center justify-center"
                          >
                            Add
                          </button>
                        ) : (
                          <div className="w-full h-full bg-white text-black rounded-[10px] flex items-center justify-between px-2 shadow-lg" onClick={e => e.stopPropagation()}>
                            <button onClick={() => updateQuantity(item.id, -1)} className="text-zinc-400 font-bold px-1 text-base leading-none">−</button>
                            <span className="font-bold text-[12px] text-black leading-none">{q}</span>
                            <button onClick={() => updateQuantity(item.id, 1)} className="text-black font-bold px-1 text-base leading-none">＋</button>
                          </div>
                        )}
                      </div>

                      {/* Customisable Text */}
                      {item.isCustomizable && (
                        <p className="text-[10px] font-normal text-white/50 mt-1 uppercase tracking-tight font-quicksand text-center w-full">
                          Customisable
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {
        cartCount > 0 && !searchQuery && (
          <div className="fixed bottom-0 left-0 right-0 z-[100] animate-slide-up bg-[#4C4C4C] rounded-t-[32px] shadow-[0_-10px_40px_rgba(0,0,0,0.4)] border-t border-white/5">
            <div className="max-w-md mx-auto p-4 pb-4 flex items-center justify-between px-8">
              <span className="text-white font-medium text-[16px] tracking-tight">{cartCount} Items</span>
              <div className="flex items-center space-x-6">
                <div className="w-px h-10 bg-white/10" />
                <button
                  onClick={onCheckout}
                  className="bg-[#8FFC86] text-black px-8 py-3 rounded-[20px] font-bold text-[15px] active:scale-95 transition-all shadow-lg"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
}
