export interface InstitutionStat {
  id: string;
  name: string;
  count: string;
  icon?: string;
  color?: string;
}

export interface SuccessBannerData {
  enabled: boolean;
  instituteName: string;
  badge: string;
  title: string;
  subtitle: string;
  sessionYear: string;
  
  // Core Statistics
  totalExaminees: string;
  totalChances: string;
  successRate: string;
  topRanksHighlight: string;
  
  // Institution breakdown
  institutions: InstitutionStat[];
  
  // Highlights / Ticker
  highlights: string[];
  
  // Call to action
  ctaText: string;
  ctaLink: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
  
  // Theme styling
  themeStyle: 'navy' | 'emerald' | 'royal' | 'darkGradient';
  
  updatedAt?: any;
}

export const DEFAULT_BANNER_DATA: SuccessBannerData = {
  enabled: true,
  instituteName: 'পরীক্ষাঘর একাডেমি',
  sessionYear: '২০২৩ - ২০২৫',
  badge: 'সাফল্যের খতিয়ান',
  title: 'আমাদের শিক্ষার্থীদের গৌরবোজ্জ্বল সাফল্য',
  subtitle: '',
  
  totalExaminees: '৪৫০+',
  totalChances: '২৮০+',
  successRate: '৮১.৮%',
  topRanksHighlight: '',
  
  institutions: [
    { id: '1', name: 'মেডিকেল', count: '৫২+ জন', icon: 'stethoscope', color: 'emerald' },
    { id: '2', name: 'বুয়েট ও ইঞ্জি.', count: '২৬+ জন', icon: 'cpu', color: 'blue' },
    { id: '3', name: 'ঢাকা বিশ্ববিদ্যালয়', count: '৮৩+ জন', icon: 'landmark', color: 'purple' },
    { id: '4', name: 'জিএসটি গুচ্ছ', count: '৪৫+ জন', icon: 'school', color: 'amber' },
    { id: '5', name: 'অন্যান্য পাবলিক', count: '৬০+ জন', icon: 'award', color: 'rose' },
  ],
  
  highlights: [
    'মেডিকেল ভর্তি পরীক্ষা ২০২৩-২৪: মেধা তালিকায় ৫ম ও ১২তম স্থান',
    'বুয়েট ভর্তি পরীক্ষা ২০২৩: মেধা তালিকায় ১ম ও ৮ম স্থান',
    'ঢাকা বিশ্ববিদ্যালয় "ক" ইউনিট: শীর্ষ ২০-এ ৭ জন শিক্ষার্থী',
    'জিএসটি গুচ্ছ ভর্তি পরীক্ষায় রেকর্ড সংখ্যক সর্বোচ্চ চান্স'
  ],
  
  ctaText: 'ভর্তি পরীক্ষা ব্যাচে যুক্ত হন',
  ctaLink: '/exams',
  secondaryCtaText: 'কোর্স প্যাকেজসমূহ দেখুন',
  secondaryCtaLink: '/courses',
  themeStyle: 'navy'
};
