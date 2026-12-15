import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, LayoutGrid, X, AlertCircle, CheckCircle2, AlertTriangle, LogIn, UserCircle, ArrowRight, ArrowLeft } from 'lucide-react';
import { ADMISSION_PRESETS, isSubjectAllowed } from '../lib/admissionRules';
import { MathText } from '../components/MathText';
import { getCorrectAnswerIndex } from '../lib/questionUtils';
import { isExamUnlocked, type PackageAccessItem } from '../lib/accessControl';
import { useLanguage } from '../context/LanguageContext';

interface Question {
  id: string;
  text: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  subject?: string;
}

interface Choice {
  label: string;
  subjects: string[];
}

interface OptionalRule {
  id: string;
  title: string;
  choices: Choice[];
}

interface GroupRule {
  id: string;
  title: string;
  totalRequired: number;
  groups: {
    label: string;
    subjects: string[];
    minSelect: number;
    maxSelect: number;
  }[];
}

interface ExamData {
  title: string;
  timeLimit: number;
  questions: Question[];
  marksPerQuestion: number;
  negativeMarking: number;
  isPaid?: boolean;
  hasSections?: boolean;
  admissionPattern?: string;
  compulsorySubjects?: string[];
  simpleOptionalSubjects?: string[];
  optionalSelectionCount?: number;
  groupRules?: GroupRule[];
  optionalRules?: OptionalRule[];
}

export default function TakeExam() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, userData, role, loading: authLoading, signInAsGuest } = useAuth();
  const [guestLoading, setGuestLoading] = useState(false);
  const { t, language, toLangNumber } = useLanguage();
  
  const [exam, setExam] = useState<ExamData | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Exam State
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [showRuleAlert, setShowRuleAlert] = useState(true);
  
  // Section State (Custom)
  const [selectedOptionals, setSelectedOptionals] = useState<Record<string, number>>({});
  const [selectedSimpleOptionals, setSelectedSimpleOptionals] = useState<string[]>([]);
  const [selectedGroupSubjects, setSelectedGroupSubjects] = useState<Record<string, string[]>>({});

  // Admission Preset States
  const [selectedDuGstOptionals, setSelectedDuGstOptionals] = useState<string[]>(['math', 'biology']);
  const [selectedRuBlock, setSelectedRuBlock] = useState<'both' | 'math_only' | 'bio_only'>('both');
  const [selectedCuOptionals, setSelectedCuOptionals] = useState<string[]>(['physics', 'chemistry', 'math']);

  const [activeQuestions, setActiveQuestions] = useState<Question[]>([]);

  // Fetch Exam
  useEffect(() => {
    if (!id || authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    
    const fetchExam = async () => {
      try {
        const docRef = doc(db, 'exams', id);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data() as ExamData;

          // Check Paid Access for students
          if (data.isPaid && role !== 'owner' && role !== 'assistant') {
            try {
              const pkgSnap = await getDocs(collection(db, 'packages'));
              const pkgs = pkgSnap.docs.map(d => ({
                id: d.id,
                includedExams: d.data().includedExams || [],
                includedResources: d.data().includedResources || []
              })) as PackageAccessItem[];

              if (!isExamUnlocked({ id, isPaid: true }, userData, pkgs)) {
                alert(language === 'bn' 
                  ? 'এই পরীক্ষাটি পেইড এবং আপনার জন্য এখনও আনলক করা হয়নি। পরীক্ষাটি দেওয়ার জন্য উপযুক্ত প্যাকেজ কিনুন অথবা শিক্ষকের সাথে যোগাযোগ করুন।' 
                  : 'This exam is paid and has not been unlocked for you yet. Please purchase a package or contact your teacher.');
                navigate('/exams');
                return;
              }
            } catch (err) {
              console.error("Access check error in TakeExam:", err);
            }
          }

          setExam(data);
          
          // Restore progress if available
          const savedProgress = localStorage.getItem(`exam_progress_${id}`);
          if (savedProgress) {
            const parsed = JSON.parse(savedProgress);
            setAnswers(parsed.answers || {});
            setShowRuleAlert(false); // Bypass rules if resuming
            
            // Restore progress if available
            if (parsed.selectedDuGstOptionals) setSelectedDuGstOptionals(parsed.selectedDuGstOptionals);
            if (parsed.selectedRuBlock) setSelectedRuBlock(parsed.selectedRuBlock);
            if (parsed.selectedCuOptionals) setSelectedCuOptionals(parsed.selectedCuOptionals);

            if (data.admissionPattern && data.admissionPattern !== 'custom') {
              let keys: string[] = [];
              const pattern = data.admissionPattern;
              if (pattern === 'du_a' || pattern === 'gst_a') {
                keys = ['physics', 'chemistry', ...(parsed.selectedDuGstOptionals || ['math', 'biology'])];
              } else if (pattern === 'ru_c') {
                const blk = parsed.selectedRuBlock || 'both';
                const base = ['physics', 'chemistry', 'ict'];
                keys = blk === 'math_only' ? [...base, 'math'] : blk === 'bio_only' ? [...base, 'biology'] : [...base, 'math', 'biology'];
              } else if (pattern === 'cu_a') {
                keys = ['english', ...(parsed.selectedCuOptionals || ['physics', 'chemistry', 'math'])];
              } else if (pattern === 'buet') {
                keys = ['math', 'physics', 'chemistry'];
              } else if (pattern === 'ckruet' || pattern === 'butex') {
                keys = ['math', 'physics', 'chemistry', 'english'];
              } else if (pattern === 'medical') {
                keys = ['biology', 'chemistry', 'physics', 'english', 'gk'];
              } else if (pattern === 'agri_gst') {
                keys = ['biology', 'chemistry', 'physics', 'math', 'english'];
              } else if (pattern === 'ju_a') {
                keys = ['math', 'physics', 'chemistry', 'ict', 'bangla', 'english'];
              } else if (pattern === 'ju_d') {
                keys = ['biology', 'chemistry', 'bangla', 'english', 'iq'];
              }

              const filtered = data.questions.filter(q => isSubjectAllowed(q.subject, keys));
              setActiveQuestions(filtered.length > 0 ? filtered : data.questions);
            } else if (parsed.selectedOptionals || parsed.selectedSimpleOptionals || parsed.selectedGroupSubjects) {
              if (parsed.selectedOptionals) setSelectedOptionals(parsed.selectedOptionals);
              if (parsed.selectedSimpleOptionals) setSelectedSimpleOptionals(parsed.selectedSimpleOptionals);
              if (parsed.selectedGroupSubjects) setSelectedGroupSubjects(parsed.selectedGroupSubjects);
              
              let allowed = [...(data.compulsorySubjects || [])];
              
              if (parsed.selectedOptionals && data.optionalRules) {
                const chosenSubjects = data.optionalRules.flatMap(rule => {
                  const choiceIdx = parsed.selectedOptionals[rule.id];
                  return choiceIdx !== undefined ? rule.choices[choiceIdx].subjects : [];
                });
                allowed = [...allowed, ...chosenSubjects];
              }
              
              if (parsed.selectedSimpleOptionals) {
                allowed = [...allowed, ...parsed.selectedSimpleOptionals];
              }

              if (parsed.selectedGroupSubjects) {
                Object.values(parsed.selectedGroupSubjects).forEach((subs: any) => {
                  allowed = [...allowed, ...subs];
                });
              }

              setActiveQuestions(data.questions.filter(q => !data.hasSections || allowed.includes(q.subject || '')));
            } else {
              if (data.hasSections && (!data.optionalRules?.length && !data.optionalSelectionCount && !data.groupRules?.length)) {
                setActiveQuestions(data.questions.filter(q => (data.compulsorySubjects || []).includes(q.subject || '')));
              } else if (!data.hasSections) {
                setActiveQuestions(data.questions);
              }
            }
            
            const remaining = Math.floor((parsed.endTime - Date.now()) / 1000);
            if (remaining > 0) {
              setTimeLeft(remaining);
            } else {
              localStorage.removeItem(`exam_progress_${id}`);
              alert(language === 'bn' ? 'পরীক্ষার নির্ধারিত সময়সীমা ইতোমধ্যে শেষ হয়ে গেছে!' : 'The exam time limit has expired!');
              navigate('/exams');
              return;
            }
          } else {
            // New attempt - active questions set when startExam is clicked
            setTimeLeft(data.timeLimit * 60);
          }
        } else {
          alert(language === 'bn' ? 'পরীক্ষাটি খুঁজে পাওয়া যায়নি!' : 'Exam not found!');
          navigate('/exams');
        }
      } catch (error) {
        console.error(error);
        alert(language === 'bn' ? 'সমস্যা হয়েছে!' : 'An unexpected error occurred!');
      } finally {
        setLoading(false);
      }
    };
    
    fetchExam();
  }, [id, user, navigate, userData, role, authLoading, language]);

  // Timer
  useEffect(() => {
    if (showRuleAlert || timeLeft <= 0 || !exam) return;
    
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          submitExam(); // Auto submit
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    
    return () => clearInterval(timer);
  }, [timeLeft, exam, showRuleAlert]);

  const startExam = () => {
    if (!exam || !id) return;
    
    // ================= OFFICIAL ADMISSION PRESET VALIDATION =================
    if (exam.admissionPattern && exam.admissionPattern !== 'custom') {
      const pattern = exam.admissionPattern;
      let allowedKeys: string[] = [];

      if (pattern === 'du_a' || pattern === 'gst_a') {
        if (selectedDuGstOptionals.length !== 2) {
          alert(language === 'bn' 
            ? 'অনুগ্রহ করে ঐচ্ছিক/বিকল্প তালিকা থেকে ঠিক ২টি বিষয় নির্বাচন করুন।' 
            : 'Please select exactly 2 subjects from the optional list.');
          return;
        }
        const hasScience = selectedDuGstOptionals.includes('math') || selectedDuGstOptionals.includes('biology');
        const languageCount = (selectedDuGstOptionals.includes('bangla') ? 1 : 0) + (selectedDuGstOptionals.includes('english') ? 1 : 0);
        
        if (!hasScience) {
          alert(language === 'bn' 
            ? 'গণিত বা জীববিজ্ঞানের অন্তত একটি বিষয় অবশ্যই নির্বাচন করতে হবে।' 
            : 'At least one of Mathematics or Biology must be selected.');
          return;
        }
        if (languageCount > 1) {
          alert(language === 'bn' 
            ? '৪র্থ বিষয়ের পরিবর্তে বাংলা অথবা ইংরেজি থেকে যেকোনো একটি বিষয় নির্বাচন করা যাবে। দুটি ভাষা একসাথে নেওয়া যাবে না।' 
            : 'You can take either Bangla or English in place of 4th subject, not both.');
          return;
        }
        allowedKeys = ['physics', 'chemistry', ...selectedDuGstOptionals];
      } else if (pattern === 'ru_c') {
        const base = ['physics', 'chemistry', 'ict'];
        if (selectedRuBlock === 'math_only') {
          allowedKeys = [...base, 'math'];
        } else if (selectedRuBlock === 'bio_only') {
          allowedKeys = [...base, 'biology'];
        } else {
          allowedKeys = [...base, 'math', 'biology'];
        }
      } else if (pattern === 'cu_a') {
        if (selectedCuOptionals.length !== 3) {
          alert(language === 'bn' 
            ? 'অনুগ্রহ করে ঐচ্ছিক ৪টি বিষয় থেকে ঠিক ৩টি বিষয় নির্বাচন করুন।' 
            : 'Please select exactly 3 subjects from the 4 optional subjects.');
          return;
        }
        allowedKeys = ['english', ...selectedCuOptionals];
      } else if (pattern === 'buet') {
        allowedKeys = ['math', 'physics', 'chemistry'];
      } else if (pattern === 'ckruet' || pattern === 'butex') {
        allowedKeys = ['math', 'physics', 'chemistry', 'english'];
      } else if (pattern === 'medical') {
        allowedKeys = ['biology', 'chemistry', 'physics', 'english', 'gk'];
      } else if (pattern === 'agri_gst') {
        allowedKeys = ['biology', 'chemistry', 'physics', 'math', 'english'];
      } else if (pattern === 'ju_a') {
        allowedKeys = ['math', 'physics', 'chemistry', 'ict', 'bangla', 'english'];
      } else if (pattern === 'ju_d') {
        allowedKeys = ['biology', 'chemistry', 'bangla', 'english', 'iq'];
      }

      // Filter questions using isSubjectAllowed
      const filteredQuestions = exam.questions.filter(q => isSubjectAllowed(q.subject, allowedKeys));
      setActiveQuestions(filteredQuestions.length > 0 ? filteredQuestions : exam.questions);

      setShowRuleAlert(false);
      const limit = exam.timeLimit * 60;
      setTimeLeft(limit);
      localStorage.setItem(`exam_progress_${id}`, JSON.stringify({
        answers: {},
        selectedDuGstOptionals,
        selectedRuBlock,
        selectedCuOptionals,
        endTime: Date.now() + limit * 1000
      }));
      return;
    }

    // ================= CUSTOM PATTERN VALIDATION =================
    let allowedSubjects = [...(exam.compulsorySubjects || [])];

    // Validate optional bundle selection
    if (exam.hasSections && exam.optionalRules && exam.optionalRules.length > 0) {
      if (Object.keys(selectedOptionals).length !== exam.optionalRules.length) {
        alert(language === 'bn' 
          ? `অনুগ্রহ করে প্রতিটি গুচ্ছ ঐচ্ছিক নিয়ম থেকে একটি করে অপশন বাছাই করুন।` 
          : 'Please select one option from each group of optional rules.');
        return;
      }
      const chosenSubjects = exam.optionalRules.flatMap(rule => {
        const choiceIdx = selectedOptionals[rule.id];
        return choiceIdx !== undefined ? rule.choices[choiceIdx].subjects : [];
      });
      allowedSubjects = [...allowedSubjects, ...chosenSubjects];
    }

    // Validate simple optional selection
    if (exam.hasSections && exam.optionalSelectionCount && exam.optionalSelectionCount > 0) {
      if (selectedSimpleOptionals.length !== exam.optionalSelectionCount) {
        alert(language === 'bn' 
          ? `অনুগ্রহ করে সরল ঐচ্ছিক বিষয় থেকে ঠিক ${exam.optionalSelectionCount} টি বিষয় সিলেক্ট করুন।` 
          : `Please select exactly ${exam.optionalSelectionCount} optional subjects.`);
        return;
      }
      allowedSubjects = [...allowedSubjects, ...selectedSimpleOptionals];
    }

    // Validate group optional selection
    if (exam.hasSections && exam.groupRules && exam.groupRules.length > 0) {
      for (const rule of exam.groupRules) {
        const selected = selectedGroupSubjects[rule.id] || [];
        if (selected.length !== rule.totalRequired) {
          alert(language === 'bn' 
            ? `"${rule.title}" নিয়মের জন্য মোট ${rule.totalRequired}টি বিষয় সিলেক্ট করতে হবে।` 
            : `Please select ${rule.totalRequired} subjects for rule "${rule.title}".`);
          return;
        }
        for (const group of rule.groups) {
          const groupSelected = selected.filter(s => group.subjects.includes(s));
          if (groupSelected.length < group.minSelect || groupSelected.length > group.maxSelect) {
            alert(language === 'bn' 
              ? `"${group.label}" থেকে সর্বনিম্ন ${group.minSelect}টি এবং সর্বোচ্চ ${group.maxSelect}টি বিষয় সিলেক্ট করা যাবে।` 
              : `Between ${group.minSelect} and ${group.maxSelect} subjects can be selected from "${group.label}".`);
            return;
          }
        }
        allowedSubjects = [...allowedSubjects, ...selected];
      }
    }

    if (exam.hasSections) {
      setActiveQuestions(exam.questions.filter(q => allowedSubjects.includes(q.subject || '')));
    } else {
      setActiveQuestions(exam.questions);
    }

    setShowRuleAlert(false);
    const limit = exam.timeLimit * 60;
    setTimeLeft(limit);
    localStorage.setItem(`exam_progress_${id}`, JSON.stringify({
      answers: {},
      selectedOptionals,
      selectedSimpleOptionals,
      selectedGroupSubjects,
      endTime: Date.now() + limit * 1000
    }));
  };

  const handleSelectAnswer = (qIndex: number, optIndex: number) => {
    if (answers[qIndex] !== undefined) return; // Prevent changing answer
    
    setAnswers(prev => {
      const newAnswers = { ...prev, [qIndex]: optIndex };
      
      // Update local storage
      const current = localStorage.getItem(`exam_progress_${id}`);
      if (current) {
        const parsed = JSON.parse(current);
        localStorage.setItem(`exam_progress_${id}`, JSON.stringify({
          ...parsed,
          answers: newAnswers
        }));
      }
      
      return newAnswers;
    });
  };

  const submitExam = async () => {
    if (!exam || !id) return;
    
    // Clear local storage progress
    localStorage.removeItem(`exam_progress_${id}`);
    
    // Calculate score locally for immediate result (or server-side in a real app)
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    
    activeQuestions.forEach((q) => {
      // Find the index of this question in the original exam.questions array
      const originalIndex = exam.questions.findIndex(eq => eq.id === q.id);
      const correctIdx = getCorrectAnswerIndex(q);
      
      if (answers[originalIndex] === undefined) {
        skipped++;
      } else if (answers[originalIndex] === correctIdx) {
        correct++;
      } else {
        wrong++;
      }
    });

    const marks = Number(exam.marksPerQuestion) || 1;
    const neg = (exam.negativeMarking !== undefined && exam.negativeMarking !== null && !isNaN(Number(exam.negativeMarking))) 
      ? Number(exam.negativeMarking) 
      : (exam.admissionPattern === 'du_7college' ? 0 : 0.25);
    const totalScore = Number(((correct * marks) - (wrong * neg)).toFixed(2));
    const outOf = (activeQuestions.length || exam.questions.length || 1) * marks;

    const activeQuestionIndices = activeQuestions.map(q => exam.questions.findIndex(eq => eq.id === q.id));

    const resultData = {
      examId: id,
      examTitle: exam.title,
      userId: user?.uid || 'guest',
      userName: user?.displayName || user?.email?.split('@')[0] || (language === 'bn' ? 'শিক্ষার্থী' : 'Student'),
      userEmail: user?.email || '',
      answers,
      negativeMarking: neg,
      marksPerQuestion: marks,
      activeQuestionIndices,
      activeQuestionIds: activeQuestions.map(q => q.id),
      totalExamQuestions: activeQuestions.length,
      stats: { correct, wrong, skipped, totalScore, outOf },
      submittedAt: serverTimestamp()
    };

    try {
      setIsSubmitting(true);
      // Save result to global results collection (or user subcollection)
      const resultRef = await addDoc(collection(db, 'results'), resultData);
      
      // Navigate to result page
      navigate(`/result/${resultRef.id}`);
    } catch (error) {
      console.error(error);
      alert(language === 'bn' ? 'রেজাল্ট সেভ করতে সমস্যা হয়েছে।' : 'Failed to save exam results.');
      setIsSubmitting(false);
    }
  };

  const confirmSubmit = () => {
    if (window.confirm(language === 'bn' ? 'আপনি কি নিশ্চিত যে পরীক্ষাটি জমা দিতে চান?' : 'Are you sure you want to submit the exam?')) {
      submitExam();
    }
  };

  if (authLoading || loading) return <div className="p-8 text-center">{t('loading')}</div>;

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white dark:bg-gray-900 p-6 sm:p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-800 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-5">
          <LogIn size={30} />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
          {language === 'bn' ? 'পরীক্ষা দেওয়ার জন্য লগইন প্রয়োজন' : 'Login Required to Take Exam'}
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-6">
          {language === 'bn'
            ? 'এই পরীক্ষায় অংশগ্রহণ করতে এবং আপনার ফলাফল সংরক্ষণ করতে অনুগ্রহ করে লগইন করুন অথবা গেস্ট হিসেবে প্রবেশ করুন।'
            : 'Please sign in to your account or continue as a guest to take this exam and save your results.'}
        </p>
        <div className="space-y-3">
          <button
            onClick={() => navigate(`/login?redirect=${encodeURIComponent(`/take-exam/${id}`)}`)}
            className="w-full py-3.5 px-4 bg-primary-light hover:bg-primary-dark text-white rounded-2xl font-bold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all text-sm"
          >
            <LogIn size={18} />
            {language === 'bn' ? 'লগইন সেকশনে যান' : 'Go to Login Page'}
            <ArrowRight size={16} />
          </button>
          <button
            disabled={guestLoading}
            onClick={async () => {
              try {
                setGuestLoading(true);
                await signInAsGuest();
              } catch (err) {
                console.error('Guest sign-in failed:', err);
              } finally {
                setGuestLoading(false);
              }
            }}
            className="w-full py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-2xl font-semibold flex items-center justify-center gap-2 transition-all text-sm disabled:opacity-60"
          >
            <UserCircle size={18} />
            {guestLoading
              ? (language === 'bn' ? 'প্রবেশ করা হচ্ছে...' : 'Signing in as Guest...')
              : (language === 'bn' ? 'গেস্ট হিসেবে প্রবেশ করুন' : 'Continue as Guest')}
          </button>
          <button
            onClick={() => navigate('/exams')}
            className="w-full py-2 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowLeft size={14} />
            {language === 'bn' ? 'পরীক্ষাসমূহে ফিরে যান' : 'Back to Exams'}
          </button>
        </div>
      </div>
    );
  }

  if (!exam) return null;

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const currentNeg = (exam.negativeMarking !== undefined && exam.negativeMarking !== null && !isNaN(Number(exam.negativeMarking))) 
    ? Number(exam.negativeMarking) 
    : (exam.admissionPattern === 'du_7college' ? 0 : 0.25);

  return (
    <div className="max-w-4xl mx-auto pb-24">
      {/* Rule Alert Modal */}
      <AnimatePresence>
        {showRuleAlert && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-gray-900 p-6 sm:p-8 rounded-3xl shadow-2xl max-w-xl w-full border border-gray-100 dark:border-gray-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <AlertCircle size={32} />
              </div>
              <h2 className="text-2xl font-bold text-center mb-4 text-gray-900 dark:text-white">
                {language === 'bn' ? 'সতর্কতা!' : 'Attention!'}
              </h2>
              <p className="text-gray-600 dark:text-gray-400 text-center mb-4 text-lg">
                {language === 'bn' 
                  ? 'প্রতিটি প্রশ্নের উত্তর মাত্র একবারই দেওয়া যাবে। একবার কোনো অপশন সিলেক্ট করলে তা আর পরিবর্তন করা যাবে না। তাই সাবধানে উত্তর দিন।' 
                  : 'You can answer each question only once. Once selected, options cannot be changed. Please choose carefully.'}
              </p>

              {/* Negative Marking Badge Notice */}
              <div className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between mb-6 ${
                currentNeg === 0 
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold' 
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium'
              }`}>
                <span>
                  {currentNeg === 0 
                    ? (language === 'bn' ? '🛡️ নেগেটিভ মার্কিং: এই পরীক্ষায় কোনো নেগেটিভ মার্কিং নেই (০)।' : '🛡️ Negative Marking: No negative marking for this exam (0).') 
                    : (language === 'bn' ? `⚠️ নেগেটিভ মার্কিং: প্রতি ভুল উত্তরের জন্য -${toLangNumber(currentNeg)} নম্বর কাটা যাবে।` : `⚠️ Negative Marking: -${toLangNumber(currentNeg)} marks deducted for each wrong answer.`)}
                </span>
                <span className="text-[11px] opacity-75">
                  {language === 'bn' ? `প্রতি প্রশ্নের মান: ${toLangNumber(exam.marksPerQuestion || 1)}` : `Marks/Question: ${toLangNumber(exam.marksPerQuestion || 1)}`}
                </span>
              </div>
              
              {/* OFFICIAL ADMISSION PRESET SELECTION MODAL */}
              {exam.admissionPattern && exam.admissionPattern !== 'custom' ? (
                <div className="mb-6 space-y-4 text-left">
                  {/* Preset Header Badge */}
                  <div className="bg-blue-50 dark:bg-blue-950/30 p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                        {language === 'bn' ? 'অফিসিয়াল ভর্তি পরীক্ষা নিয়ম' : 'Official Admission Exam Pattern'}
                      </span>
                      <h4 className="font-bold text-sm text-gray-900 dark:text-white">
                        {ADMISSION_PRESETS.find(p => p.id === exam.admissionPattern)?.name || (language === 'bn' ? 'ভর্তি পরীক্ষা' : 'Admission Exam')}
                      </h4>
                    </div>
                  </div>

                  {/* DU A, 7 COLLEGE & GST A UNIT */}
                  {(exam.admissionPattern === 'du_a' || exam.admissionPattern === 'du_7college' || exam.admissionPattern === 'gst_a') && (
                    <div className="space-y-4">
                      {/* Compulsory */}
                      <div className="bg-gray-50 dark:bg-gray-800 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-bold text-gray-500 uppercase mb-2">
                          {language === 'bn' ? 'বাধ্যতামূলক বিষয় (ডিফল্ট সিলেক্টেড):' : 'Compulsory Subjects (Selected by Default):'}
                        </p>
                        <div className="flex gap-2">
                          <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {language === 'bn' ? 'পদার্থবিজ্ঞান' : 'Physics'}
                          </span>
                          <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {language === 'bn' ? 'রসায়ন' : 'Chemistry'}
                          </span>
                        </div>
                      </div>

                      {/* SUST Warning if GST */}
                      {exam.admissionPattern === 'gst_a' && (
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
                          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                          <div>
                            <strong>{language === 'bn' ? 'বিশেষ শর্ত (SUST):' : 'Special Condition (SUST):'}</strong>{' '}
                            {language === 'bn' 
                              ? 'সাস্টের ইঞ্জিনিয়ারিং বা ফিজিক্যাল সায়েন্সের বিষয় পেতে হলে গণিত এবং বায়োলজিক্যাল সায়েন্স পেতে হলে জীববিজ্ঞান বাধ্যতামূলক।' 
                              : 'Mathematics is mandatory for SUST Engineering/Physical Science, and Biology for Biological Science.'}
                          </div>
                        </div>
                      )}

                      {/* Optionals & Alternatives */}
                      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <div className="flex justify-between items-center mb-2">
                          <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                            {language === 'bn' ? 'ঐচ্ছিক ও বিকল্প বিষয় (যেকোনো ২টি নির্বাচন করুন):' : 'Optional & Alternative Subjects (Select any 2):'}
                          </p>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${selectedDuGstOptionals.length === 2 ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}>
                            {toLangNumber(selectedDuGstOptionals.length)}/{toLangNumber(2)} {language === 'bn' ? 'টি নির্বাচিত' : 'Selected'}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 mb-3">
                          {language === 'bn' 
                            ? '* ৪র্থ বিষয়ের পরিবর্তে বাংলা অথবা ইংরেজি থেকে যেকোনো ১টি নিতে পারেন। গণিত বা জীববিজ্ঞানের অন্তত ১টি থাকতে হবে।' 
                            : '* You can select either Bangla or English in place of 4th subject. At least one of Math or Biology is required.'}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {[
                            { key: 'math', label: language === 'bn' ? 'উচ্চতর গণিত (Higher Math)' : 'Higher Mathematics', isAlt: false },
                            { key: 'biology', label: language === 'bn' ? 'জীববিজ্ঞান (Biology)' : 'Biology', isAlt: false },
                            { key: 'bangla', label: language === 'bn' ? 'বাংলা (বিকল্প বিষয়)' : 'Bangla (Alternative)', isAlt: true },
                            { key: 'english', label: language === 'bn' ? 'ইংরেজি (বিকল্প বিষয়)' : 'English (Alternative)', isAlt: true }
                          ].map(opt => {
                            const isChecked = selectedDuGstOptionals.includes(opt.key);
                            return (
                              <label
                                key={opt.key}
                                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                                  isChecked 
                                    ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 text-blue-900 dark:text-blue-200' 
                                    : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      // Can only select up to 2
                                      if (selectedDuGstOptionals.length < 2) {
                                        // If selecting language and other language already selected
                                        if (opt.isAlt && (selectedDuGstOptionals.includes('bangla') || selectedDuGstOptionals.includes('english'))) {
                                          alert(language === 'bn' ? 'বাংলা এবং ইংরেজি দুটি একসাথে নেওয়া যাবে না। যেকোনো একটি ভাষা নির্বাচন করুন।' : 'Bangla and English cannot be selected together. Choose one.');
                                          return;
                                        }
                                        setSelectedDuGstOptionals([...selectedDuGstOptionals, opt.key]);
                                      } else {
                                        alert(language === 'bn' ? 'আপনি ইতিমধ্যে ২টি বিষয় নির্বাচন করেছেন। অন্য বিষয় নিতে চাইলে আগে একটি আনচেক করুন।' : 'You have already selected 2 subjects. Uncheck one to change.');
                                      }
                                    } else {
                                      setSelectedDuGstOptionals(selectedDuGstOptionals.filter(k => k !== opt.key));
                                    }
                                  }}
                                  className="w-4 h-4 accent-blue-600 rounded"
                                />
                                <span>{opt.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* RU C UNIT (Science) */}
                  {exam.admissionPattern === 'ru_c' && (
                    <div className="space-y-4">
                      <div className="bg-gray-50 dark:bg-gray-800 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-bold text-gray-500 uppercase mb-2">
                          {language === 'bn' ? 'বাধ্যতামূলক বিষয়:' : 'Compulsory Subjects:'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {language === 'bn' ? 'পদার্থবিজ্ঞান' : 'Physics'}
                          </span>
                          <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {language === 'bn' ? 'রসায়ন' : 'Chemistry'}
                          </span>
                          <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {language === 'bn' ? 'আইসিটি (ICT)' : 'ICT'}
                          </span>
                        </div>
                      </div>

                      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                          {language === 'bn' ? 'ঐচ্ছিক ব্লক (যেকোনো ১টি নির্বাচন করুন):' : 'Optional Block (Select any 1):'}
                        </p>
                        <p className="text-[11px] text-gray-500 mb-3">
                          {language === 'bn' ? '* বিজ্ঞান ইউনিটে বাংলা বা ইংরেজি নির্বাচনের কোনো সুযোগ নেই।' : '* No language alternative is allowed in Science unit.'}
                        </p>

                        <div className="space-y-2">
                          {[
                            { value: 'both', label: language === 'bn' ? 'গণিত + জীববিজ্ঞান (উভয় বিষয়)' : 'Mathematics + Biology (Both)' },
                            { value: 'math_only', label: language === 'bn' ? 'শুধুমাত্র গণিত' : 'Mathematics Only' },
                            { value: 'bio_only', label: language === 'bn' ? 'শুধুমাত্র জীববিজ্ঞান' : 'Biology Only' }
                          ].map(block => (
                            <label
                              key={block.value}
                              className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                                selectedRuBlock === block.value
                                  ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 text-blue-900 dark:text-blue-200'
                                  : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name="ru_block"
                                value={block.value}
                                checked={selectedRuBlock === block.value}
                                onChange={() => setSelectedRuBlock(block.value as any)}
                                className="w-4 h-4 accent-blue-600"
                              />
                              <span>{block.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CU A UNIT */}
                  {exam.admissionPattern === 'cu_a' && (
                    <div className="space-y-4">
                      <div className="bg-gray-50 dark:bg-gray-800 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-bold text-gray-500 uppercase mb-2">
                          {language === 'bn' ? 'বাধ্যতামূলক বিষয়:' : 'Compulsory Subject:'}
                        </p>
                        <span className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs inline-flex">
                          <CheckCircle2 size={13} /> {language === 'bn' ? 'ইংরেজি (English)' : 'English'}
                        </span>
                      </div>

                      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <div className="flex justify-between items-center mb-2">
                          <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                            {language === 'bn' ? 'ঐচ্ছিক বিষয় (যেকোনো ৩টি নির্বাচন করুন):' : 'Optional Subjects (Select any 3):'}
                          </p>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${selectedCuOptionals.length === 3 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                            {toLangNumber(selectedCuOptionals.length)}/{toLangNumber(3)} {language === 'bn' ? 'টি নির্বাচিত' : 'Selected'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {[
                            { key: 'physics', label: language === 'bn' ? 'পদার্থবিজ্ঞান' : 'Physics' },
                            { key: 'chemistry', label: language === 'bn' ? 'রসায়ন' : 'Chemistry' },
                            { key: 'math', label: language === 'bn' ? 'গণিত' : 'Mathematics' },
                            { key: 'biology', label: language === 'bn' ? 'জীববিজ্ঞান' : 'Biology' }
                          ].map(opt => {
                            const isChecked = selectedCuOptionals.includes(opt.key);
                            return (
                              <label
                                key={opt.key}
                                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                                  isChecked 
                                    ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 text-blue-900 dark:text-blue-200' 
                                    : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      if (selectedCuOptionals.length < 3) {
                                        setSelectedCuOptionals([...selectedCuOptionals, opt.key]);
                                      } else {
                                        alert(language === 'bn' ? 'আপনি ইতিমধ্যে ৩টি বিষয় নির্বাচন করেছেন।' : 'You have already selected 3 subjects.');
                                      }
                                    } else {
                                      setSelectedCuOptionals(selectedCuOptionals.filter(k => k !== opt.key));
                                    }
                                  }}
                                  className="w-4 h-4 accent-blue-600 rounded"
                                />
                                <span>{opt.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ALL-COMPULSORY PRESETS */}
                  {['buet', 'ckruet', 'butex', 'medical', 'agri_gst', 'ju_a', 'ju_d'].includes(exam.admissionPattern) && (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 space-y-3">
                      <p className="text-xs font-bold text-gray-500 uppercase">
                        {language === 'bn' ? 'সকল বিষয় বাধ্যতামূলক:' : 'All Subjects Compulsory:'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {ADMISSION_PRESETS.find(p => p.id === exam.admissionPattern)?.compulsoryDisplay.map(sub => (
                          <span key={sub} className="text-xs px-2.5 py-1 bg-white dark:bg-gray-700 text-green-700 dark:text-green-300 font-semibold rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 size={13} /> {sub}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-gray-500 pt-1">
                        {language === 'bn' ? 'ℹ️ এই পরীক্ষায় কোনো ঐচ্ছিক বিষয় নেই। পরীক্ষায় অন্তর্ভুক্ত সকল বিষয়ের উত্তর দেওয়া বাধ্যতামূলক।' : 'ℹ️ There are no optional subjects in this exam. Answering all subjects is mandatory.'}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                /* ================= CUSTOM OPTIONAL RULES FALLBACK ================= */
                <>
                  {exam.hasSections && exam.simpleOptionalSubjects && exam.simpleOptionalSubjects.length > 0 && exam.optionalSelectionCount && exam.optionalSelectionCount > 0 && (
                    <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-xl">
                      <p className="font-bold mb-3 text-sm">
                        {language === 'bn' 
                          ? `সরল ঐচ্ছিক বিষয় (যেকোনো ${toLangNumber(exam.optionalSelectionCount)} টি সিলেক্ট করুন):` 
                          : `Optional Subjects (Select any ${toLangNumber(exam.optionalSelectionCount)}):`}
                      </p>
                      <div className="flex flex-col gap-2">
                        {exam.simpleOptionalSubjects.map((subj) => (
                          <label key={subj} className="flex items-center gap-2 text-sm cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={selectedSimpleOptionals.includes(subj)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  if (selectedSimpleOptionals.length < (exam.optionalSelectionCount || 1)) {
                                    setSelectedSimpleOptionals([...selectedSimpleOptionals, subj]);
                                  }
                                } else {
                                  setSelectedSimpleOptionals(selectedSimpleOptionals.filter(s => s !== subj));
                                }
                              }}
                              className="w-4 h-4 accent-primary-light"
                            />
                            {subj}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {exam.hasSections && exam.groupRules && exam.groupRules.length > 0 && (
                    <div className="mb-6 space-y-4">
                      {exam.groupRules.map((rule) => (
                        <div key={rule.id} className="p-4 bg-gray-50 dark:bg-gray-800 rounded-xl">
                          <p className="font-bold mb-3 text-sm">{rule.title} ({language === 'bn' ? `মোট ${toLangNumber(rule.totalRequired)}টি সিলেক্ট করুন` : `Select total ${toLangNumber(rule.totalRequired)}`}):</p>
                          <div className="space-y-4">
                            {rule.groups.map((group, groupIdx) => (
                              <div key={groupIdx} className="border border-gray-200 dark:border-gray-700 p-3 rounded-lg bg-white dark:bg-gray-900">
                                <p className="text-xs font-semibold text-gray-500 mb-2">
                                  {group.label} ({language === 'bn' ? `সর্বনিম্ন ${toLangNumber(group.minSelect)}টি, সর্বোচ্চ ${toLangNumber(group.maxSelect)}টি` : `Min ${toLangNumber(group.minSelect)}, Max ${toLangNumber(group.maxSelect)}`})
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {group.subjects.map(subj => {
                                    const selectedInRule = selectedGroupSubjects[rule.id] || [];
                                    const isSelected = selectedInRule.includes(subj);
                                    const groupSelectedCount = selectedInRule.filter(s => group.subjects.includes(s)).length;
                                    const isMaxReached = groupSelectedCount >= group.maxSelect;
                                    const isTotalReached = selectedInRule.length >= rule.totalRequired;
                                    
                                    const disabled = !isSelected && (isMaxReached || isTotalReached);
                                    
                                    return (
                                      <label key={subj} className={`flex items-center gap-2 text-sm px-2 py-1.5 border rounded-md transition-colors ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800'} ${isSelected ? 'border-primary-light bg-primary-light/10 text-primary-light dark:text-primary-dark dark:bg-primary-dark/20 dark:border-primary-dark' : 'border-gray-200 dark:border-gray-700'}`}>
                                        <input 
                                          type="checkbox" 
                                          disabled={disabled}
                                          checked={isSelected}
                                          onChange={(e) => {
                                            let current = [...selectedInRule];
                                            if (e.target.checked) {
                                              current.push(subj);
                                            } else {
                                              current = current.filter(s => s !== subj);
                                            }
                                            setSelectedGroupSubjects(prev => ({
                                              ...prev,
                                              [rule.id]: current
                                            }));
                                          }}
                                          className="w-4 h-4 accent-primary-light"
                                        />
                                        {subj}
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {exam.hasSections && exam.optionalRules && exam.optionalRules.length > 0 && (
                    <div className="mb-6 space-y-4">
                      {exam.optionalRules.map((rule) => (
                        <div key={rule.id} className="p-4 bg-gray-50 dark:bg-gray-800 rounded-xl">
                          <p className="font-bold mb-3 text-sm">{rule.title}:</p>
                          <div className="flex flex-col gap-3">
                            {rule.choices.map((choice, choiceIdx) => (
                              <label key={choiceIdx} className="flex items-start gap-2 text-sm cursor-pointer">
                                <input 
                                  type="radio" 
                                  name={`optional_rule_${rule.id}`}
                                  checked={selectedOptionals[rule.id] === choiceIdx}
                                  onChange={() => {
                                    setSelectedOptionals(prev => ({
                                      ...prev,
                                      [rule.id]: choiceIdx
                                    }));
                                  }}
                                  className="w-4 h-4 mt-0.5 accent-primary-light"
                                />
                                <div className="flex flex-col">
                                  <span className="font-medium">{choice.label}</span>
                                  {choice.subjects && choice.subjects.length > 0 && (
                                    <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                      {language === 'bn' ? 'বিষয়:' : 'Subjects:'} {choice.subjects.join(' + ')}
                                    </span>
                                  )}
                                </div>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
              
              <button 
                onClick={startExam}
                className="w-full py-3 bg-primary-light text-white rounded-xl font-bold text-lg hover:bg-primary-dark transition-colors"
              >
                {language === 'bn' ? 'বুঝতে পেরেছি এবং শুরু করুন' : 'I Understand & Start Exam'}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sticky Top Bar for Timer and Submission */}
      <div className="sticky top-[64px] z-40 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 p-4 mb-6 flex justify-between items-center shadow-sm -mx-4 px-4 sm:mx-0 sm:rounded-b-2xl">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-lg hidden sm:block">{exam.title}</h2>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              currentNeg === 0 
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
            }`}>
              {currentNeg === 0 ? t('noNegative') : `${t('negative')} -${toLangNumber(currentNeg)}`}
            </span>
          </div>
          <div className="flex gap-2 mt-1">
            <button 
              onClick={() => setViewMode('all')} 
              className={`text-xs px-3 py-1 rounded-full ${viewMode === 'all' ? 'bg-primary-light text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}
            >
              {language === 'bn' ? 'সব প্রশ্ন একসাথে' : 'All Questions'}
            </button>
            <button 
              onClick={() => setViewMode('single')} 
              className={`text-xs px-3 py-1 rounded-full ${viewMode === 'single' ? 'bg-primary-light text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}
            >
              {language === 'bn' ? 'একটি একটি করে' : 'One by One'}
            </button>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 font-mono text-xl font-bold ${timeLeft < 60 ? 'text-error-light animate-pulse' : 'text-primary-light dark:text-primary-dark'}`}>
            <Clock size={24} />
            {formatTime(timeLeft)}
          </div>
          <button 
            onClick={confirmSubmit}
            disabled={isSubmitting}
            className="px-6 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors"
          >
            {isSubmitting ? (language === 'bn' ? 'জমা হচ্ছে...' : 'Submitting...') : t('submitExamBtn')}
          </button>
        </div>
      </div>

      {/* Floating Progress Grid */}
      <div className="fixed bottom-32 md:bottom-8 right-4 md:right-8 z-[70] flex flex-col items-end">
        <AnimatePresence>
          {isGridOpen && (
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="mb-4 bg-white dark:bg-gray-900 p-4 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-72 md:w-80 max-h-[60vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4 sticky top-0 bg-white dark:bg-gray-900 pb-2 border-b border-gray-100 dark:border-gray-800 z-10">
                <h3 className="font-bold text-gray-800 dark:text-gray-200">
                  {language === 'bn' ? 'প্রশ্ন তালিকা' : 'Question Grid'}
                </h3>
                <button 
                  onClick={() => setIsGridOpen(false)} 
                  className="p-1.5 hover:bg-gray-100 rounded-full dark:hover:bg-gray-800 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeQuestions.map((q, activeIdx) => {
                  const originalIdx = exam.questions.findIndex(eq => eq.id === q.id);
                  return (
                    <button 
                      key={originalIdx}
                      onClick={() => { 
                        setCurrentQuestionIndex(activeIdx);
                        if (viewMode === 'all') {
                          const element = document.getElementById(`q-${originalIdx}`);
                          if (element) {
                            const yOffset = -120; // Offset for sticky header
                            const y = element.getBoundingClientRect().top + window.scrollY + yOffset;
                            window.scrollTo({ top: y, behavior: 'smooth' });
                          }
                        }
                        // Auto-close on smaller screens
                        if (window.innerWidth < 768) {
                          setIsGridOpen(false);
                        }
                      }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-medium transition-colors
                        ${answers[originalIdx] !== undefined 
                          ? 'bg-accent-light text-white shadow-sm' 
                          : currentQuestionIndex === activeIdx
                            ? 'border-2 border-primary-light text-primary-light dark:border-primary-dark dark:text-primary-dark'
                            : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                        }`}
                    >
                      {toLangNumber(activeIdx + 1)}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button 
          onClick={() => setIsGridOpen(!isGridOpen)}
          className="w-14 h-14 bg-primary-light text-white rounded-full flex items-center justify-center shadow-lg hover:bg-primary-dark hover:scale-105 transition-all focus:outline-none focus:ring-4 focus:ring-primary-light/30"
          title={language === 'bn' ? 'প্রশ্ন তালিকা দেখুন' : 'View Question Grid'}
        >
          {isGridOpen ? <X size={24} /> : <LayoutGrid size={24} />}
        </button>
      </div>

      {/* Questions Display */}
      {viewMode === 'all' ? (
        <div className="space-y-8">
          {activeQuestions.map((q, activeIdx) => {
            const originalIdx = exam.questions.findIndex(eq => eq.id === q.id);
            const prevQ = activeIdx > 0 ? activeQuestions[activeIdx - 1] : null;
            const showSubjectHeader = exam.hasSections && (!prevQ || prevQ.subject !== q.subject);

            return (
              <div key={originalIdx} id={`q-${originalIdx}`}>
                {showSubjectHeader && (
                  <div className="bg-primary-light/10 dark:bg-primary-dark/20 text-primary-light dark:text-primary-dark font-bold text-xl px-6 py-3 rounded-lg mb-4 mt-8 first:mt-0">
                    {q.subject || (language === 'bn' ? 'সাধারণ' : 'General')}
                  </div>
                )}
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800"
                >
                  <h3 className="text-lg font-medium mb-4 flex gap-3">
                    <span className="font-bold text-gray-400">{toLangNumber(activeIdx + 1)}.</span>
                    <span className="flex-1"><MathText text={q.text} /></span>
                  </h3>
                  <div className="flex flex-col gap-3 pl-7">
                    {q.options.map((opt, optIndex) => {
                      const isAnswered = answers[originalIdx] !== undefined;
                      const isSelected = answers[originalIdx] === optIndex;
                      return (
                        <label 
                          key={optIndex} 
                          className={`flex items-center gap-3 p-3 rounded-xl border transition-all
                            ${isAnswered ? 'cursor-default' : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800'}
                            ${isSelected 
                              ? 'border-accent-light bg-accent-light/5 dark:bg-accent-dark/10' 
                              : 'border-gray-200 dark:border-gray-700'}`}
                        >
                          <input 
                            type="radio" 
                            name={`q-${originalIdx}`} 
                            checked={isSelected}
                            onChange={() => handleSelectAnswer(originalIdx, optIndex)}
                            disabled={isAnswered}
                            className="w-5 h-5 accent-accent-light"
                          />
                          <span className="flex-1"><MathText text={opt} /></span>
                        </label>
                      );
                    })}
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
      ) : (
        activeQuestions.length > 0 && (
          <motion.div 
            key={currentQuestionIndex}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white dark:bg-gray-900 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 min-h-[400px] flex flex-col"
          >
            <div className="flex-grow">
              {exam.hasSections && activeQuestions[currentQuestionIndex].subject && (
                <div className="bg-primary-light/10 dark:bg-primary-dark/20 text-primary-light dark:text-primary-dark font-bold text-sm px-3 py-1 rounded-full mb-4 inline-block">
                  {activeQuestions[currentQuestionIndex].subject}
                </div>
              )}
              <h3 className="text-xl font-medium mb-6 flex gap-3">
                <span className="font-bold text-gray-400">{toLangNumber(currentQuestionIndex + 1)}.</span>
                <span className="flex-1"><MathText text={activeQuestions[currentQuestionIndex].text} /></span>
              </h3>
              <div className="flex flex-col gap-4 pl-7">
                {activeQuestions[currentQuestionIndex].options.map((opt, optIndex) => {
                  const originalIdx = exam.questions.findIndex(eq => eq.id === activeQuestions[currentQuestionIndex].id);
                  const isAnswered = answers[originalIdx] !== undefined;
                  const isSelected = answers[originalIdx] === optIndex;
                  return (
                    <label 
                      key={optIndex} 
                      className={`flex items-center gap-3 p-4 rounded-xl border transition-all text-lg
                        ${isAnswered ? 'cursor-default' : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800'}
                        ${isSelected 
                          ? 'border-accent-light bg-accent-light/5 dark:bg-accent-dark/10' 
                          : 'border-gray-200 dark:border-gray-700'}`}
                    >
                      <input 
                        type="radio" 
                        name={`single-q-${originalIdx}`} 
                        checked={isSelected}
                        onChange={() => handleSelectAnswer(originalIdx, optIndex)}
                        disabled={isAnswered}
                        className="w-5 h-5 accent-accent-light"
                      />
                      <span className="flex-1"><MathText text={opt} /></span>
                    </label>
                  );
                })}
              </div>
            </div>
            
            {/* Navigation for Single Mode */}
            <div className="flex justify-between mt-8 pt-6 border-t border-gray-100 dark:border-gray-800">
              <button 
                onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                disabled={currentQuestionIndex === 0}
                className="px-6 py-2 border border-gray-300 rounded-lg disabled:opacity-30"
              >
                {language === 'bn' ? 'আগেরটি' : 'Previous'}
              </button>
              {currentQuestionIndex < activeQuestions.length - 1 ? (
                <button 
                  onClick={() => setCurrentQuestionIndex(prev => Math.min(activeQuestions.length - 1, prev + 1))}
                  className="px-6 py-2 bg-primary-light text-white rounded-lg"
                >
                  {language === 'bn' ? 'পরেরটি' : 'Next'}
                </button>
              ) : (
                <button 
                  onClick={confirmSubmit}
                  className="px-6 py-2 bg-green-600 text-white rounded-lg"
                >
                  {t('submitExamBtn')}
                </button>
              )}
            </div>
          </motion.div>
        )
      )}
    </div>
  );
}
