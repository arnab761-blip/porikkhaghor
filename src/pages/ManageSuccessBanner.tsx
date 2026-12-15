import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { 
  Trophy, 
  Save, 
  RotateCcw, 
  Plus, 
  Trash2, 
  Eye, 
  AlertCircle, 
  CheckCircle2, 
  Calculator, 
  Palette, 
  ArrowLeft,
  Sparkles,
  School
} from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { DEFAULT_BANNER_DATA, type SuccessBannerData, type InstitutionStat } from '../lib/bannerTypes';
import SuccessBanner from '../components/banner/SuccessBanner';

export default function ManageSuccessBanner() {
  const { role } = useAuth();
  const { language, toLangNumber } = useLanguage();
  
  const [formData, setFormData] = useState<SuccessBannerData>(DEFAULT_BANNER_DATA);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');

  // Load existing data from Firestore
  useEffect(() => {
    const fetchBannerData = async () => {
      try {
        const docRef = doc(db, 'settings', 'successBanner');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const remoteData = docSnap.data() as SuccessBannerData;
          setFormData({
            ...DEFAULT_BANNER_DATA,
            ...remoteData,
            institutions: remoteData.institutions && remoteData.institutions.length > 0 
              ? remoteData.institutions 
              : DEFAULT_BANNER_DATA.institutions,
            highlights: remoteData.highlights && remoteData.highlights.length > 0 
              ? remoteData.highlights 
              : DEFAULT_BANNER_DATA.highlights
          });
        }
      } catch (err) {
        console.error("Error loading banner data:", err);
      } finally {
        setFetching(false);
      }
    };
    fetchBannerData();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target as any;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  // Auto-calculate success rate from examinees and chances numbers
  const handleAutoCalculateRate = () => {
    // Strip non-digit characters except decimal point
    const parseNumber = (val: string) => {
      // Map bengali numerals to english
      const bn = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
      let s = val;
      bn.forEach((d, i) => { s = s.replaceAll(d, i.toString()); });
      const clean = s.replace(/[^0-9.]/g, '');
      return parseFloat(clean);
    };

    const exNum = parseNumber(formData.totalExaminees);
    const chNum = parseNumber(formData.totalChances);

    if (!isNaN(exNum) && !isNaN(chNum) && exNum > 0) {
      const rate = ((chNum / exNum) * 100);
      const capped = Math.min(rate, 100).toFixed(1);
      const formatted = language === 'bn' ? `${toLangNumber(capped)}%` : `${capped}%`;
      setFormData(prev => ({ ...prev, successRate: formatted }));
    } else {
      alert(language === 'bn' ? 'সঠিক সংখ্যা পাওয়া যায়নি। অনুগ্রহ করে মোট পরীক্ষার্থী ও মোট চান্স চেক করুন।' : 'Please enter valid numbers for examinees and chances.');
    }
  };

  // Institution handlers
  const handleInstitutionChange = (index: number, field: keyof InstitutionStat, val: string) => {
    const updated = [...formData.institutions];
    updated[index] = { ...updated[index], [field]: val };
    setFormData(prev => ({ ...prev, institutions: updated }));
  };

  const handleAddInstitution = (presetName = '', presetCount = '', presetIcon = 'award') => {
    const newInst: InstitutionStat = {
      id: Date.now().toString(),
      name: presetName || 'নতুন বিশ্ববিদ্যালয়/প্রতিষ্ঠান',
      count: presetCount || '৫০+ জন',
      icon: presetIcon || 'award',
      color: 'blue'
    };
    setFormData(prev => ({ ...prev, institutions: [...prev.institutions, newInst] }));
  };

  const handleRemoveInstitution = (index: number) => {
    const updated = formData.institutions.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, institutions: updated }));
  };

  // Highlights handlers
  const handleHighlightChange = (index: number, val: string) => {
    const updated = [...formData.highlights];
    updated[index] = val;
    setFormData(prev => ({ ...prev, highlights: updated }));
  };

  const handleAddHighlight = () => {
    setFormData(prev => ({ ...prev, highlights: [...prev.highlights, 'নতুন বিশেষ সাফল্যের তথ্য'] }));
  };

  const handleRemoveHighlight = (index: number) => {
    const updated = formData.highlights.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, highlights: updated }));
  };

  // Reset to defaults
  const handleResetDefaults = () => {
    if (window.confirm(language === 'bn' ? 'আপনি কি নিশ্চিত যে সকল তথ্য স্ট্যান্ডার্ড ডিফল্ট মানে রিসেট করতে চান?' : 'Reset all banner data to defaults?')) {
      setFormData(DEFAULT_BANNER_DATA);
    }
  };

  // Save to Firestore
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSaveSuccess(false);

    try {
      await setDoc(doc(db, 'settings', 'successBanner'), {
        ...formData,
        updatedAt: new Date().toISOString()
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 5000);
    } catch (err) {
      console.error("Error saving banner:", err);
      alert(language === 'bn' ? 'সেভ করতে সমস্যা হয়েছে!' : 'Failed to save banner settings.');
    } finally {
      setLoading(false);
    }
  };

  if (role !== 'owner' && role !== 'assistant') {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <AlertCircle size={64} className="text-red-500 mb-4" />
        <h2 className="text-2xl font-bold mb-2">অনুমতি নেই</h2>
        <p className="text-gray-600 dark:text-gray-400">এই পেজটি শুধুমাত্র শিক্ষক ও অ্যাডমিনদের জন্য।</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-6 sm:py-10 px-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-light dark:hover:text-primary-dark mb-2">
            <ArrowLeft size={16} /> ড্যাশবোর্ডে ফিরে যান
          </Link>
          <h1 className="text-2xl sm:text-3xl font-heading font-black flex items-center gap-3 text-gray-900 dark:text-white">
            <Trophy className="text-amber-500" size={32} /> সাফল্যের সাইনবোর্ড ও ব্যানার পরিচালনা
          </h1>
          <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">
            ওয়েবসাইটের সবার উপরে প্রদর্শিত সাফল্যের পরিসংখ্যান, মোট পরীক্ষার্থী, চান্সপ্রাপ্ত সংখ্যা ও প্রতিষ্ঠানের তালিকা কাস্টমাইজ করুন।
          </p>
        </div>

        {/* Action Tabs */}
        <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 p-1.5 rounded-2xl w-full sm:w-auto justify-center">
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'editor' 
                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' 
                : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            কাস্টমাইজ ফর্ম
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'preview' 
                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' 
                : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Eye size={15} /> লাইভ প্রিভিউ
          </button>
        </div>
      </div>

      {/* Live Preview Bar (Always shown on top for immediate feedback) */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Eye size={14} className="text-amber-500" /> লাইভ প্রিভিউ (ওয়েবসাইটে যেমন দেখাবে)
          </span>
          <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${formData.enabled ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
            {formData.enabled ? '● ব্যানার চালু আছে' : '○ ব্যানার বন্ধ আছে'}
          </span>
        </div>

        <SuccessBanner previewData={formData} isDashboardPreview={true} />
      </div>

      {fetching ? (
        <div className="text-center py-12 text-gray-500">লোড হচ্ছে...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-8">
          
          {/* Main Controls Card */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            
            {/* Enable/Disable Toggle */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700">
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white text-base">ওয়েবসাইটে ব্যানার প্রদর্শন করুন</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">এই সুইচটি বন্ধ রাখলে হোমপেজের শীর্ষে কোনো সাইনবোর্ড দেখানো হবে না।</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  name="enabled"
                  checked={formData.enabled}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className="w-12 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-light dark:peer-checked:bg-amber-500"></div>
              </label>
            </div>

            {/* Theme & Identity Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Palette size={16} className="text-amber-500" /> কালার ও ডিজাইন থিম
                </label>
                <select
                  name="themeStyle"
                  value={formData.themeStyle}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
                >
                  <option value="navy">রয়্যাল নেভি ও গোল্ড (Royal Navy & Gold)</option>
                  <option value="emerald">এমারেল্ড গ্রিন ও গোল্ড (Emerald Green & Gold)</option>
                  <option value="royal">রয়্যাল পার্পল (Royal Purple)</option>
                  <option value="darkGradient">মডার্ন ডার্ক সাইবার গোল্ড (Modern Dark Gradient)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                  প্রতিষ্ঠান বা শিক্ষকের নাম
                </label>
                <input
                  type="text"
                  name="instituteName"
                  value={formData.instituteName}
                  onChange={handleChange}
                  placeholder="যেমন: পরীক্ষাঘর একাডেমি / মোঃ আব্দুল্লাহ স্যারের ব্যাচ"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                  শিক্ষাবর্ষ বা সিজন
                </label>
                <input
                  type="text"
                  name="sessionYear"
                  value={formData.sessionYear}
                  onChange={handleChange}
                  placeholder="যেমন: ২০২৩ - ২০২৫"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
                />
              </div>
            </div>

            {/* Banner Titles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                  শীর্ষ ব্যাজ বা ফিতা টেক্সট (Top Ribbon Badge)
                </label>
                <input
                  type="text"
                  name="badge"
                  value={formData.badge}
                  onChange={handleChange}
                  placeholder="যেমন: গৌরবোজ্জ্বল সাফল্যের খতিয়ান • আলহামদুলিল্লাহ!"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                  ব্যানারের মূল শিরোনাম (Title)
                </label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  placeholder="যেমন: বিগত বছরগুলোতে আমাদের কৃতি শিক্ষার্থীদের ঈর্ষণীয় সাফল্য"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white font-bold"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                সাবটাইটেল বা অনুপ্রেরণামূলক বিবরণ (Subtitle)
              </label>
              <textarea
                name="subtitle"
                rows={2}
                value={formData.subtitle}
                onChange={handleChange}
                placeholder="যেমন: সঠিক দিকনির্দেশনা, নিয়মিত পরীক্ষা ও কঠোর অনুশীলনের মাধ্যমে হাজারো শিক্ষার্থী গড়েছে স্বপ্নের ভবিষ্যৎ।"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">
                টপ র‍্যাংক অর্জন হাইলাইট (Top Ranks Highlight)
              </label>
              <input
                type="text"
                name="topRanksHighlight"
                value={formData.topRanksHighlight}
                onChange={handleChange}
                placeholder="যেমন: জাতীয় মেধা তালিকায় সেরা ৫০-এ ৩৮ জন কৃতি শিক্ষার্থী!"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary-light dark:text-white"
              />
            </div>

          </div>

          {/* Core Numerical Stats Input Card */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
              <div>
                <h2 className="text-xl font-bold font-heading text-gray-900 dark:text-white flex items-center gap-2">
                  <Sparkles size={20} className="text-amber-500" /> মূল পরিসংখ্যান ইনপুট (Core Numbers)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  কতজন পরীক্ষা দিয়েছে, কতজন চান্স পেয়েছে এবং সাফল্যের শতকরা হার এখানে লিখুন।
                </p>
              </div>

              <button
                type="button"
                onClick={handleAutoCalculateRate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-light/10 dark:bg-primary-dark/20 text-primary-light dark:text-primary-dark font-bold text-xs hover:bg-primary-light hover:text-white dark:hover:bg-primary-dark dark:hover:text-white transition-all cursor-pointer shadow-xs"
                title="পরীক্ষার্থী ও চান্সপ্রাপ্ত সংখ্যা থেকে স্বয়ংক্রিয়ভাবে শতকরা হার গণনা করুন"
              >
                <Calculator size={15} /> অটো শতকরা হার হিসেব করুন
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Total Examinees */}
              <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30">
                <label className="block text-sm font-bold mb-1.5 text-blue-900 dark:text-blue-300">
                  মোট পরীক্ষার্থী (Examinees)
                </label>
                <input
                  type="text"
                  name="totalExaminees"
                  value={formData.totalExaminees}
                  onChange={handleChange}
                  placeholder="যেমন: ১২,৪৫০+ বা 12450"
                  className="w-full px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-800 text-lg font-bold text-blue-950 dark:text-white focus:ring-2 focus:ring-blue-500"
                  required
                />
                <span className="text-[11px] text-blue-600 dark:text-blue-400 mt-1 block">
                  কতজন শিক্ষার্থী আপনার কোচিং বা প্ল্যাটফর্মে পরীক্ষা দিয়েছে।
                </span>
              </div>

              {/* Total Chances */}
              <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30">
                <label className="block text-sm font-bold mb-1.5 text-amber-900 dark:text-amber-300">
                  মোট চান্স পেয়েছে (Chances / Success)
                </label>
                <input
                  type="text"
                  name="totalChances"
                  value={formData.totalChances}
                  onChange={handleChange}
                  placeholder="যেমন: ১০,১৮০+ বা 10180"
                  className="w-full px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-gray-800 text-lg font-bold text-amber-950 dark:text-white focus:ring-2 focus:ring-amber-500"
                  required
                />
                <span className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 block">
                  মোট কতজন শিক্ষার্থী বিভিন্ন জায়গায় সফল বা চান্স পেয়েছে।
                </span>
              </div>

              {/* Success Rate */}
              <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                <label className="block text-sm font-bold mb-1.5 text-emerald-900 dark:text-emerald-300">
                  সাফল্যের হার % (Success Rate)
                </label>
                <input
                  type="text"
                  name="successRate"
                  value={formData.successRate}
                  onChange={handleChange}
                  placeholder="যেমন: ৮১.৮% বা 81.8%"
                  className="w-full px-4 py-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 text-lg font-bold text-emerald-950 dark:text-white focus:ring-2 focus:ring-emerald-500"
                  required
                />
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 block">
                  হাতে লিখুন অথবা উপরের 'অটো শতকরা হার' বাটনে ক্লিক করুন।
                </span>
              </div>
            </div>
          </div>

          {/* Where They Got Chance (Institution Breakdown) */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <div>
                <h2 className="text-xl font-bold font-heading text-gray-900 dark:text-white flex items-center gap-2">
                  <School size={20} className="text-amber-500" /> কোথায় কোথায় চান্স পেয়েছে (প্রতিষ্ঠানভিত্তিক পরিসংখ্যান)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  মেডিকেল, বুয়েট, ঢাবি বা যেকোনো বিশ্ববিদ্যালয়ের নাম ও চান্স সংখ্যা যোগ বা পরিবর্তন করুন।
                </p>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddInstitution('মেডিকেল ও ডেন্টাল', '২১০+ জন', 'stethoscope')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 hover:bg-emerald-100"
                >
                  + মেডিকেল
                </button>
                <button
                  type="button"
                  onClick={() => handleAddInstitution('বুয়েট ও ইঞ্জিনিয়ারিং', '১৪০+ জন', 'cpu')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:bg-blue-100"
                >
                  + বুয়েট
                </button>
                <button
                  type="button"
                  onClick={() => handleAddInstitution('ঢাকা বিশ্ববিদ্যালয় (DU)', '৫৫০+ জন', 'landmark')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 hover:bg-purple-100"
                >
                  + ঢাবি
                </button>
                <button
                  type="button"
                  onClick={() => handleAddInstitution('', '', 'award')}
                  className="px-3 py-1.5 rounded-xl bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs font-bold flex items-center gap-1 hover:opacity-90 cursor-pointer shadow-xs"
                >
                  <Plus size={14} /> নতুন প্রতিষ্ঠান যোগ করুন
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {formData.institutions.map((inst, index) => (
                <div 
                  key={inst.id || index}
                  className="flex flex-col sm:flex-row items-center gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700"
                >
                  <span className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center justify-center text-xs font-bold shrink-0">
                    {index + 1}
                  </span>

                  <div className="w-full sm:w-1/3">
                    <input
                      type="text"
                      value={inst.name}
                      onChange={(e) => handleInstitutionChange(index, 'name', e.target.value)}
                      placeholder="প্রতিষ্ঠানের নাম (যেমন: মেডিকেল, বুয়েট)"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-semibold dark:text-white"
                      required
                    />
                  </div>

                  <div className="w-full sm:w-1/4">
                    <input
                      type="text"
                      value={inst.count}
                      onChange={(e) => handleInstitutionChange(index, 'count', e.target.value)}
                      placeholder="চান্স সংখ্যা (যেমন: ৩৫০+ জন)"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-bold text-amber-600 dark:text-amber-400"
                      required
                    />
                  </div>

                  <div className="w-full sm:w-1/4">
                    <select
                      value={inst.icon || 'award'}
                      onChange={(e) => handleInstitutionChange(index, 'icon', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs dark:text-white"
                    >
                      <option value="award">আইকন: পদক (Award)</option>
                      <option value="stethoscope">আইকন: স্টেথোস্কোপ (Medical)</option>
                      <option value="cpu">আইকন: প্রসেসর/প্রকৌশল (Engineering)</option>
                      <option value="landmark">আইকন: ভার্সিটি ভবন (University)</option>
                      <option value="school">আইকন: শিক্ষা প্রতিষ্ঠান (Campus)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveInstitution(index)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors cursor-pointer shrink-0"
                    title="মুছে ফেলুন"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Highlights & Achievement Bullets */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold font-heading text-gray-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 size={20} className="text-emerald-500" /> বিশেষ অর্জন ও হাইলাইটস (Achievement Points)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  ব্যানারের নিচে ছোট ব্যাজ বা টিকার আকারে এই অর্জনগুলো প্রদর্শিত হবে।
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddHighlight}
                className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1 cursor-pointer"
              >
                <Plus size={14} /> পয়েন্ট যোগ করুন
              </button>
            </div>

            <div className="space-y-3">
              {formData.highlights.map((hl, index) => (
                <div key={index} className="flex items-center gap-3">
                  <input
                    type="text"
                    value={hl}
                    onChange={(e) => handleHighlightChange(index, e.target.value)}
                    placeholder="যেমন: মেডিকেল ভর্তি পরীক্ষায় মেধা তালিকায় ৫ম স্থান"
                    className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm dark:text-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveHighlight(index)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Call-to-Action Buttons Setup */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            <h2 className="text-xl font-bold font-heading text-gray-900 dark:text-white">
              কল-টু-অ্যাকশন বাটন (Buttons on Banner)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold mb-1.5 text-gray-700 dark:text-gray-300">
                  প্রধান বাটন টেক্সট
                </label>
                <input
                  type="text"
                  name="ctaText"
                  value={formData.ctaText}
                  onChange={handleChange}
                  placeholder="যেমন: ভর্তি পরীক্ষা ব্যাচে যুক্ত হন"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 dark:text-white"
                />
                <input
                  type="text"
                  name="ctaLink"
                  value={formData.ctaLink}
                  onChange={handleChange}
                  placeholder="লিংক: /exams"
                  className="w-full px-4 py-2 mt-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5 text-gray-700 dark:text-gray-300">
                  দ্বিতীয় বাটন টেক্সট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  name="secondaryCtaText"
                  value={formData.secondaryCtaText || ''}
                  onChange={handleChange}
                  placeholder="যেমন: কোর্স প্যাকেজসমূহ দেখুন"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 dark:text-white"
                />
                <input
                  type="text"
                  name="secondaryCtaLink"
                  value={formData.secondaryCtaLink || ''}
                  onChange={handleChange}
                  placeholder="লিংক: /courses"
                  className="w-full px-4 py-2 mt-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs dark:text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Success Alert */}
          {saveSuccess && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-2xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 flex items-center gap-3 font-bold"
            >
              <CheckCircle2 size={24} className="text-green-600 dark:text-green-400 shrink-0" />
              <span>সাফল্যের সাইনবোর্ড ও ব্যানারের তথ্য সফলভাবে সেভ হয়েছে! হোমপেজে এখন আপডেটটি প্রদর্শিত হচ্ছে।</span>
            </motion.div>
          )}

          {/* Bottom Sticky Action Bar */}
          <div className="sticky bottom-6 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md p-4 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 font-bold text-sm transition-colors cursor-pointer w-full sm:w-auto justify-center"
            >
              <RotateCcw size={16} /> স্ট্যান্ডার্ড ডিফল্ট ডাটা লোড করুন
            </button>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Link
                to="/"
                target="_blank"
                className="px-5 py-3 rounded-2xl border border-primary-light/30 text-primary-light dark:text-primary-dark hover:bg-primary-light/5 text-sm font-bold transition-colors w-full sm:w-auto text-center"
              >
                হোমপেজ দেখুন
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-primary-light text-white font-black text-base hover:bg-primary-dark transition-all hover:scale-105 shadow-lg shadow-primary-light/20 cursor-pointer disabled:opacity-50 w-full sm:w-auto justify-center"
              >
                <Save size={18} /> {loading ? 'সংরক্ষণ হচ্ছে...' : 'সাইনবোর্ড সেভ করুন'}
              </button>
            </div>
          </div>

        </form>
      )}
    </div>
  );
}
