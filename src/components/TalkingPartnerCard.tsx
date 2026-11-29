import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RolePlayScenario } from '../types';
import { 
  MessageSquare, 
  Heart, 
  Plane, 
  Briefcase, 
  Users, 
  Compass, 
  Home, 
  Sparkles, 
  Mic, 
  Trash2 
} from 'lucide-react';
import { cn } from '../lib/utils';

interface TalkingPartnerCardProps {
  scenario: RolePlayScenario;
  onSelect: (scenario: RolePlayScenario) => void;
  isCustom?: boolean;
  onDeleteCustom?: () => void;
  disabled?: boolean;
}

interface ThemeConfig {
  iconBadgeBg: string;
  iconBadgeBorder: string;
  icon: React.ReactNode;
  cardBaseBg: string;
  gradientOverlay: string;
  borderClass: string;
  glowColor: string;
  fallbackImage: string;
}

const getPartnerTheme = (scenario: RolePlayScenario): ThemeConfig => {
  const text = `${scenario.id} ${scenario.title} ${scenario.description} ${scenario.category || ''}`.toLowerCase();

  // 1. Café / Barista / Restaurant
  if (text.includes('café') || text.includes('cafe') || text.includes('coffee') || text.includes('barista') || text.includes('restaurant')) {
    return {
      iconBadgeBg: 'bg-amber-100/90 dark:bg-[#2d1b11]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-amber-400/35 dark:border-[#b45309]/30',
      icon: <MessageSquare className="w-5 h-5 text-amber-700 dark:text-[#f59e0b]" strokeWidth={2.4} />,
      cardBaseBg: 'bg-[#FBF3E8] dark:bg-[#15100c]',
      gradientOverlay: 'from-[#FBF3E8] via-[#FBF3E8]/94 dark:from-[#140e0a] dark:via-[#140e0a]/92 via-52% to-transparent',
      borderClass: 'border-amber-900/10 hover:border-amber-500/45 dark:border-white/[0.08] dark:hover:border-amber-500/40',
      glowColor: 'bg-amber-400/15 dark:bg-amber-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 2. Romantic Partner / Girlfriend / Date
  if (text.includes('romantic') || text.includes('girlfriend') || text.includes('partner') || text.includes('love') || text.includes('date')) {
    return {
      iconBadgeBg: 'bg-rose-100/90 dark:bg-[#351121]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-rose-400/35 dark:border-[#e11d48]/30',
      icon: <Heart className="w-5 h-5 text-rose-600 fill-rose-600 dark:text-[#f43f5e] dark:fill-[#f43f5e]" strokeWidth={2} />,
      cardBaseBg: 'bg-[#FBF0F4] dark:bg-[#180d16]',
      gradientOverlay: 'from-[#FBF0F4] via-[#FBF0F4]/94 dark:from-[#180c14] dark:via-[#180c14]/92 via-52% to-transparent',
      borderClass: 'border-rose-900/10 hover:border-rose-500/45 dark:border-white/[0.08] dark:hover:border-rose-500/40',
      glowColor: 'bg-rose-400/15 dark:bg-rose-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 3. Airport Travel / Flight / Gate Check
  if (text.includes('airport') || text.includes('travel') || text.includes('gate') || text.includes('flight') || text.includes('hotel')) {
    return {
      iconBadgeBg: 'bg-sky-100/90 dark:bg-[#122338]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-sky-400/35 dark:border-[#0284c7]/30',
      icon: <Plane className="w-5 h-5 text-sky-600 fill-sky-600 dark:text-white dark:fill-white" strokeWidth={1.8} />,
      cardBaseBg: 'bg-[#EDF5FC] dark:bg-[#0d1522]',
      gradientOverlay: 'from-[#EDF5FC] via-[#EDF5FC]/94 dark:from-[#0b1420] dark:via-[#0b1420]/92 via-52% to-transparent',
      borderClass: 'border-sky-900/10 hover:border-sky-500/45 dark:border-white/[0.08] dark:hover:border-sky-500/40',
      glowColor: 'bg-sky-400/15 dark:bg-sky-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 4. Office / Colleague / Work
  if (text.includes('office') || text.includes('colleague') || text.includes('teammate') || text.includes('work') || text.includes('career')) {
    return {
      iconBadgeBg: 'bg-teal-100/90 dark:bg-[#0c2226]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-teal-500/30 dark:border-[#0d9488]/30',
      icon: <Briefcase className="w-5 h-5 text-teal-700 dark:text-[#2dd4bf]" strokeWidth={2.2} />,
      cardBaseBg: 'bg-[#ECF8F6] dark:bg-[#0b171a]',
      gradientOverlay: 'from-[#ECF8F6] via-[#ECF8F6]/94 dark:from-[#0a1518] dark:via-[#0a1518]/92 via-52% to-transparent',
      borderClass: 'border-teal-900/10 hover:border-teal-500/45 dark:border-white/[0.08] dark:hover:border-teal-500/40',
      glowColor: 'bg-teal-400/15 dark:bg-teal-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 5. Best Friend / Social
  if (text.includes('bestfriend') || text.includes('friend') || text.includes('buddy') || text.includes('social')) {
    return {
      iconBadgeBg: 'bg-indigo-100/90 dark:bg-[#161536]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-indigo-400/35 dark:border-[#6366f1]/30',
      icon: <Users className="w-5 h-5 text-indigo-600 dark:text-[#818cf8]" strokeWidth={2.2} />,
      cardBaseBg: 'bg-[#F1F1FC] dark:bg-[#111022]',
      gradientOverlay: 'from-[#F1F1FC] via-[#F1F1FC]/94 dark:from-[#100f20] dark:via-[#100f20]/92 via-52% to-transparent',
      borderClass: 'border-indigo-900/10 hover:border-indigo-500/45 dark:border-white/[0.08] dark:hover:border-indigo-500/40',
      glowColor: 'bg-indigo-400/15 dark:bg-indigo-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 6. Mentor / Wisdom
  if (text.includes('mentor') || text.includes('parent') || text.includes('guide')) {
    return {
      iconBadgeBg: 'bg-amber-100/90 dark:bg-[#281d0f]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-amber-500/35 dark:border-[#d97706]/30',
      icon: <Compass className="w-5 h-5 text-amber-700 dark:text-[#fbbf24]" strokeWidth={2.2} />,
      cardBaseBg: 'bg-[#FAF4E8] dark:bg-[#17130b]',
      gradientOverlay: 'from-[#FAF4E8] via-[#FAF4E8]/94 dark:from-[#15110a] dark:via-[#15110a]/92 via-52% to-transparent',
      borderClass: 'border-amber-900/10 hover:border-amber-500/45 dark:border-white/[0.08] dark:hover:border-amber-500/40',
      glowColor: 'bg-amber-400/15 dark:bg-amber-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // 7. Roommate / Chores / Home
  if (text.includes('roommate') || text.includes('chore') || text.includes('home') || text.includes('household')) {
    return {
      iconBadgeBg: 'bg-emerald-100/90 dark:bg-[#0f2419]/80 backdrop-blur-md',
      iconBadgeBorder: 'border-emerald-500/30 dark:border-[#059669]/30',
      icon: <Home className="w-5 h-5 text-emerald-700 dark:text-[#34d399]" strokeWidth={2.2} />,
      cardBaseBg: 'bg-[#EDF8F2] dark:bg-[#0b1712]',
      gradientOverlay: 'from-[#EDF8F2] via-[#EDF8F2]/94 dark:from-[#091510] dark:via-[#091510]/92 via-52% to-transparent',
      borderClass: 'border-emerald-900/10 hover:border-emerald-500/45 dark:border-white/[0.08] dark:hover:border-emerald-500/40',
      glowColor: 'bg-emerald-400/15 dark:bg-emerald-500/10',
      fallbackImage: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1200&q=80'
    };
  }

  // Default / Custom Scenario
  return {
    iconBadgeBg: 'bg-purple-100/90 dark:bg-[#221633]/80 backdrop-blur-md',
    iconBadgeBorder: 'border-purple-400/35 dark:border-[#a855f7]/30',
    icon: <Sparkles className="w-5 h-5 text-purple-600 dark:text-[#c084fc]" strokeWidth={2.2} />,
    cardBaseBg: 'bg-[#F5F0FC] dark:bg-[#130f1c]',
    gradientOverlay: 'from-[#F5F0FC] via-[#F5F0FC]/94 dark:from-[#120e1a] dark:via-[#120e1a]/92 via-52% to-transparent',
    borderClass: 'border-purple-900/10 hover:border-purple-500/45 dark:border-white/[0.08] dark:hover:border-purple-500/40',
    glowColor: 'bg-purple-400/15 dark:bg-purple-500/10',
    fallbackImage: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80'
  };
};

export function TalkingPartnerCard({
  scenario,
  onSelect,
  isCustom = false,
  onDeleteCustom,
  disabled = false
}: TalkingPartnerCardProps) {
  const [imageError, setImageError] = useState(false);
  const theme = getPartnerTheme(scenario);
  const imageSource = (!imageError && scenario.imageUrl) ? scenario.imageUrl : theme.fallbackImage;

  return (
    <motion.div
      whileHover={disabled ? undefined : { y: -3, scale: 1.008 }}
      whileTap={disabled ? undefined : { scale: 0.99 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => {
        if (!disabled) onSelect(scenario);
      }}
      className={cn(
        "group relative w-full overflow-hidden rounded-[26px] sm:rounded-[30px] border",
        "min-h-[175px] sm:min-h-[195px] text-left transition-all duration-300 shadow-[0_4px_20px_-4px_rgba(40,25,10,0.08)] dark:shadow-md",
        "cursor-pointer select-none",
        theme.cardBaseBg,
        theme.borderClass,
        disabled && "opacity-60 cursor-not-allowed"
      )}
    >
      {/* Scenic Right-Half Photography */}
      <div className="absolute right-0 top-0 bottom-0 w-[55%] sm:w-[50%] overflow-hidden pointer-events-none">
        <img
          src={imageSource}
          alt={scenario.title}
          onError={() => setImageError(true)}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
          loading="lazy"
        />
        {/* Soft edge tinting to harmonize image borders in light and dark mode */}
        <div className="absolute inset-0 bg-white/10 dark:bg-black/10" />
      </div>

      {/* Atmospheric Left-to-Right Theme-Aware Gradient Wash for Pristine Text Contrast */}
      <div 
        className={cn(
          "absolute inset-0 bg-gradient-to-r pointer-events-none z-0",
          theme.gradientOverlay
        )} 
      />

      {/* Ambient Radial Corner Glow */}
      <div 
        className={cn(
          "w-48 h-48 rounded-full blur-3xl opacity-30 absolute -left-12 -bottom-12 pointer-events-none group-hover:opacity-50 transition-opacity",
          theme.glowColor
        )} 
      />

      {/* Top Right Custom Delete Button (if custom) */}
      {isCustom && onDeleteCustom && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDeleteCustom();
          }}
          className="absolute top-4 right-4 z-30 p-2 rounded-xl bg-white/80 hover:bg-red-50 text-stone-600 hover:text-red-600 border border-stone-200/80 dark:bg-black/50 dark:hover:bg-red-500/20 dark:text-white/60 dark:hover:text-red-400 dark:border-white/10 backdrop-blur-md transition-all cursor-pointer"
          title="Delete custom partner"
        >
          <Trash2 size={16} />
        </button>
      )}

      {/* Left Content Area */}
      <div className="relative z-10 p-5 sm:p-6 flex flex-col justify-between h-full max-w-[68%] sm:max-w-[72%]">
        {/* Top-Left Squircle Badge */}
        <div 
          className={cn(
            "w-12 h-12 rounded-[18px] border flex items-center justify-center shadow-sm",
            "group-hover:scale-105 group-hover:rotate-1 transition-transform duration-300",
            theme.iconBadgeBg,
            theme.iconBadgeBorder
          )}
        >
          {theme.icon}
        </div>

        {/* Middle Typography: Title & Subtitle */}
        <div className="mt-3 sm:mt-4 mb-2">
          <h3 className="text-lg sm:text-xl md:text-2xl font-bold text-stone-900 dark:text-white tracking-tight leading-snug group-hover:text-orange-700 dark:group-hover:text-amber-100 transition-colors">
            {scenario.title}
          </h3>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-white/75 font-normal leading-relaxed mt-1 sm:mt-1.5 line-clamp-2">
            {scenario.description}
          </p>
        </div>
      </div>

      {/* Bottom-Right "Talk" Pill Button */}
      <div className="absolute bottom-4 right-4 sm:bottom-5 sm:right-5 z-20 pointer-events-none">
        <div 
          className={cn(
            "bg-[#f95716] group-hover:bg-[#ff6726] text-white font-bold text-xs sm:text-sm",
            "px-4 sm:px-5 py-2 sm:py-2.5 rounded-full",
            "flex items-center gap-1.5 shadow-lg shadow-orange-600/20 dark:shadow-black/40 group-hover:shadow-orange-500/25",
            "transition-all duration-300 group-hover:scale-105"
          )}
        >
          <Mic size={16} className="text-white shrink-0" strokeWidth={2.4} />
          <span className="tracking-wide">Talk</span>
        </div>
      </div>
    </motion.div>
  );
}
