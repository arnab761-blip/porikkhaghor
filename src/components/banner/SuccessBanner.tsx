import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { 
  Trophy, 
  Users, 
  TrendingUp, 
  Award, 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  ArrowRight, 
  Edit3, 
  Stethoscope,
  Cpu,
  Landmark,
  School
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { DEFAULT_BANNER_DATA, type SuccessBannerData } from '../../lib/bannerTypes';

interface SuccessBannerProps {
  previewData?: SuccessBannerData;
  isDashboardPreview?: boolean;
}

export default function SuccessBanner({ previewData, isDashboardPreview = false }: SuccessBannerProps) {
  const { role } = useAuth();
  const { language, toLangNumber } = useLanguage();
  const [data, setData] = useState<SuccessBannerData>(previewData || DEFAULT_BANNER_DATA);
  const [isMinimized, setIsMinimized] = useState(() => {
    if (isDashboardPreview) return false;
    return localStorage.getItem('success_banner_minimized') === 'true';
  });

  const isTeacher = role === 'owner' || role === 'assistant';

  useEffect(() => {
    if (previewData) {
      setData(previewData);
      return;
    }

    const unsub = onSnapshot(doc(db, 'settings', 'successBanner'), (docSnap) => {
      if (docSnap.exists()) {
        const fetched = docSnap.data() as SuccessBannerData;
        setData({
          ...DEFAULT_BANNER_DATA,
          ...fetched,
          institutions: fetched.institutions && fetched.institutions.length > 0 
            ? fetched.institutions 
            : DEFAULT_BANNER_DATA.institutions
        });
      }
    }, (err) => {
      console.warn("Could not load banner settings, using defaults:", err);
    });

    return () => unsub();
  }, [previewData]);

  const toggleMinimize = () => {
    const nextState = !isMinimized;
    setIsMinimized(nextState);
    if (!isDashboardPreview) {
      localStorage.setItem('success_banner_minimized', nextState ? 'true' : 'false');
    }
  };

  if (!data.enabled && !isDashboardPreview) {
    return null;
  }

  const getInstIcon = (iconName?: string) => {
    switch (iconName) {
      case 'stethoscope':
        return <Stethoscope size={13} className="text-emerald-400" />;
      case 'cpu':
        return <Cpu size={13} className="text-blue-400" />;
      case 'landmark':
        return <Landmark size={13} className="text-purple-400" />;
      case 'school':
        return <School size={13} className="text-amber-400" />;
      default:
        return <Award size={13} className="text-yellow-400" />;
    }
  };

  const getThemeClasses = () => {
    switch (data.themeStyle) {
      case 'emerald':
        return {
          cardBg: 'bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white border-emerald-500/30',
          glow: 'from-emerald-500/15 via-teal-500/10 to-transparent',
          statCard: 'bg-emerald-900/30 border-emerald-600/30 hover:border-emerald-400/50',
          badgeBg: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-gray-950',
          btnPrimary: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-gray-950 hover:brightness-105',
          chipBg: 'bg-emerald-950/50 border-emerald-500/30 text-emerald-200'
        };
      case 'royal':
        return {
          cardBg: 'bg-gradient-to-r from-indigo-950 via-purple-950 to-slate-950 text-white border-purple-500/30',
          glow: 'from-purple-500/15 via-pink-500/10 to-transparent',
          statCard: 'bg-purple-900/30 border-purple-600/30 hover:border-purple-400/50',
          badgeBg: 'bg-gradient-to-r from-amber-300 to-yellow-400 text-gray-950',
          btnPrimary: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-gray-950 hover:brightness-105',
          chipBg: 'bg-purple-950/50 border-purple-500/30 text-purple-200'
        };
      case 'darkGradient':
        return {
          cardBg: 'bg-gradient-to-r from-gray-950 via-slate-900 to-zinc-950 text-white border-yellow-500/30',
          glow: 'from-yellow-500/15 via-amber-500/10 to-transparent',
          statCard: 'bg-gray-900/50 border-gray-700/60 hover:border-yellow-500/50',
          badgeBg: 'bg-gradient-to-r from-yellow-400 to-amber-500 text-gray-950',
          btnPrimary: 'bg-gradient-to-r from-yellow-400 to-amber-500 text-gray-950 hover:brightness-105',
          chipBg: 'bg-gray-900/70 border-gray-700/50 text-gray-200'
        };
      case 'navy':
      default:
        return {
          cardBg: 'bg-gradient-to-r from-[#0c1a30] via-[#13294B] to-[#0f213d] text-white border-amber-500/30',
          glow: 'from-blue-600/15 via-amber-500/10 to-transparent',
          statCard: 'bg-white/5 backdrop-blur-sm border-white/10 hover:border-amber-400/40',
          badgeBg: 'bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-gray-950',
          btnPrimary: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-gray-950 hover:brightness-105',
          chipBg: 'bg-white/5 border-white/10 text-gray-200'
        };
    }
  };

  const theme = getThemeClasses();

  return (
    <div className={`w-full transition-all duration-300 ${isDashboardPreview ? 'my-3' : 'mb-6'}`}>
      <div className={`relative rounded-2xl overflow-hidden border shadow-lg transition-all ${theme.cardBg}`}>
        
        {/* Subtle decorative glow */}
        <div className={`absolute -top-20 -left-20 w-72 h-72 rounded-full bg-gradient-to-br ${theme.glow} blur-2xl pointer-events-none opacity-60`} />
        
        {/* Top compact header bar */}
        <div className="relative z-10 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 border-b border-white/10">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide shadow-xs shrink-0 ${theme.badgeBg}`}>
              <Sparkles size={12} />
              {data.badge || 'সাফল্যের খতিয়ান'}
            </span>
            <h2 className="text-xs sm:text-sm md:text-base font-bold text-white tracking-tight truncate">
              {data.title || 'আমাদের শিক্ষার্থীদের ঈর্ষণীয় সাফল্য'}
            </h2>
            {data.sessionYear && (
              <span className="hidden md:inline text-xs text-gray-300/80">
                • {data.sessionYear}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isTeacher && !isDashboardPreview && (
              <Link
                to="/manage-banner"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-all border border-white/15"
                title="টিচার ড্যাশবোর্ড থেকে এডিট করুন"
              >
                <Edit3 size={12} className="text-amber-400" />
                <span>এডিট</span>
              </Link>
            )}

            {!isDashboardPreview && (
              <button
                onClick={toggleMinimize}
                className="p-1 rounded-lg bg-black/20 hover:bg-black/40 text-gray-300 hover:text-white transition-colors"
                title={isMinimized ? "সাইনবোর্ড বড় করুন" : "মিনিমাইজ করুন"}
              >
                {isMinimized ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
              </button>
            )}
          </div>
        </div>

        {/* Minimized slim bar */}
        {isMinimized && !isDashboardPreview && (
          <div className="relative z-10 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 bg-black/20 text-xs">
            <div className="flex items-center gap-4">
              <span>পরীক্ষার্থী: <strong className="text-white">{toLangNumber(data.totalExaminees)}</strong></span>
              <span>মোট চান্স: <strong className="text-amber-300">{toLangNumber(data.totalChances)}</strong></span>
              <span>সাফল্যের হার: <strong className="text-emerald-300">{toLangNumber(data.successRate)}</strong></span>
            </div>
            <button
              onClick={toggleMinimize}
              className="text-[11px] font-bold text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              বিস্তারিত দেখুন <ChevronDown size={13} />
            </button>
          </div>
        )}

        {/* Compact Balanced Body */}
        <AnimatePresence>
          {(!isMinimized || isDashboardPreview) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 p-3.5 sm:p-4 md:p-5 space-y-3.5"
            >
              {/* Three Main Stats Cards (Compact Row) */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                
                {/* 1. Total Examinees */}
                <div className={`p-2.5 sm:p-3 rounded-xl border text-center transition-all ${theme.statCard}`}>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-blue-200 mb-0.5">
                    <Users size={14} className="text-blue-400 shrink-0" />
                    <span className="font-semibold text-[11px] sm:text-xs">
                      {language === 'bn' ? 'মোট পরীক্ষার্থী' : 'Total Examinees'}
                    </span>
                  </div>
                  <div className="text-lg sm:text-2xl md:text-3xl font-black text-white font-heading">
                    {toLangNumber(data.totalExaminees)}
                  </div>
                </div>

                {/* 2. Total Chances */}
                <div className={`p-2.5 sm:p-3 rounded-xl border text-center transition-all bg-amber-500/10 ${theme.statCard}`}>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-amber-200 mb-0.5">
                    <Trophy size={14} className="text-amber-400 shrink-0" />
                    <span className="font-semibold text-[11px] sm:text-xs">
                      {language === 'bn' ? 'মোট চান্স পেয়েছে' : 'Total Chances'}
                    </span>
                  </div>
                  <div className="text-lg sm:text-2xl md:text-3xl font-black text-amber-300 font-heading">
                    {toLangNumber(data.totalChances)}
                  </div>
                </div>

                {/* 3. Success Rate */}
                <div className={`p-2.5 sm:p-3 rounded-xl border text-center transition-all ${theme.statCard}`}>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-200 mb-0.5">
                    <TrendingUp size={14} className="text-emerald-400 shrink-0" />
                    <span className="font-semibold text-[11px] sm:text-xs">
                      {language === 'bn' ? 'সাফল্যের হার' : 'Success Rate'}
                    </span>
                  </div>
                  <div className="text-lg sm:text-2xl md:text-3xl font-black text-emerald-400 font-heading">
                    {toLangNumber(data.successRate)}
                  </div>
                </div>

              </div>

              {/* Institution Breakdown Row (Sleek Compact Badges/Chips) */}
              {data.institutions && data.institutions.length > 0 && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-1 border-t border-white/10">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wider shrink-0 flex items-center gap-1">
                      <span>কোথায় চান্স:</span>
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {data.institutions.map((inst, idx) => (
                        <div
                          key={inst.id || idx}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors hover:border-amber-400/50 ${theme.chipBg}`}
                        >
                          {getInstIcon(inst.icon)}
                          <span className="text-gray-300 text-[11px] sm:text-xs">{inst.name}:</span>
                          <span className="font-extrabold text-amber-400 text-[11px] sm:text-xs">
                            {toLangNumber(inst.count)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Compact CTA button on right */}
                  {data.ctaText && (
                    <Link
                      to={data.ctaLink || '/exams'}
                      className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-md transition-transform hover:scale-105 shrink-0 self-end sm:self-auto ${theme.btnPrimary}`}
                    >
                      <span>{data.ctaText}</span>
                      <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              )}

            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
