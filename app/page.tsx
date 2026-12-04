'use client';
import { useState, useEffect, useRef, useMemo, useCallback, type CSSProperties } from 'react';
import { ArrowRight, Loader2, Upload, Play, CheckCircle2, XCircle, RefreshCcw, User, Save, List, Trophy, AlertTriangle, Settings, Crown, Gem, Shield, Swords, Flag, MessageSquare, ArrowLeft, Clock, Folder, Smartphone, Monitor, Eye, EyeOff, X, Heart, CreditCard, Calendar, Lightbulb, Ghost, Skull, Zap, ChevronUp, ChevronDown, Star, Moon, Sun, ChevronRight, ChevronLeft, Gift, Lock, LockOpen, Key, Reply, BookOpen, Copy, Search, HelpCircle, Sparkles, Bot, Send, MessageCircle, Users, Mic, MicOff, ClipboardPaste, Info, FileJson, Download, Pencil, Share2, ListPlus } from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import clsx from 'clsx';
import { useTheme } from 'next-themes';
import { ThemeToggle } from '@/components/theme-toggle';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/atom-one-dark.css';
import { sanitizeMarkdownText } from '@/lib/sanitize';
import CountryFlag from '@/components/CountryFlag';
import DeviceTierBadge from '@/components/DeviceTierBadge';
import { isAutoDetected, getStoredDeviceTier } from '@/lib/device-tier';

import JsonImageUploader from '@/components/JsonImageUploader';
import TestCreator from '@/components/TestCreator';
import LoadingScreen, { getStoredLoadingAnimation, setStoredLoadingAnimation, LOADING_ANIMATIONS } from '@/components/loading-screen';
import { LiquidGlass } from '@/components/liquid-glass';
import { createSafeAudio } from '@/lib/safe-audio';
import {
    GLASS_TRANSPARENCY_STORAGE_KEY,
    DEFAULT_GLASS_TRANSPARENCY,
    clampGlassTransparency,
    getStoredGlassTransparency,
    applyGlassTransparency,
} from '@/lib/glass-settings';
const LazyLiquidGlassClock = dynamic(
    () => import('@/components/liquid-clock').then((m) => m.LiquidGlassClock),
    { ssr: false, loading: () => null }
);
const LazyYandexCaptcha = dynamic(
    () => import('@/components/YandexCaptcha'),
    { ssr: false, loading: () => null }
);

const PROFILE_CACHE_TTL_MS = 2 * 60 * 1000;

const DIFFICULTIES = [
    { id: 'easy', name: 'Easy', hints: 3, icon: Lightbulb, color: 'text-green-500', bg: 'bg-green-100', border: 'border-green-200', timeLimit: null },
    { id: 'middle', name: 'Middle', hints: 1, icon: Zap, color: 'text-yellow-500', bg: 'bg-yellow-100', border: 'border-yellow-200', timeLimit: null },
    { id: 'hard', name: 'Hard', hints: 0, icon: Swords, color: 'text-orange-500', bg: 'bg-orange-100', border: 'border-orange-200', timeLimit: 30 },
    { id: 'insane', name: 'Insane', hints: 0, icon: Skull, color: 'text-red-500', bg: 'bg-red-100', border: 'border-red-200', timeLimit: 20 },
    { id: 'impossible', name: 'Impossible', hints: 0, icon: Ghost, color: 'text-purple-600', bg: 'bg-purple-100', border: 'border-purple-200', timeLimit: 8 },
    { id: 'study', name: 'Study', hints: 999, icon: BookOpen, color: 'text-blue-500', bg: 'bg-blue-100', border: 'border-blue-200', timeLimit: null }
];

const CAMERA_GUARD_MAX_ATTEMPTS = 3;
const CAMERA_GUARD_MODES = new Set(['insane', 'impossible']);
const PUBLIC_PROMO_CODES = new Set(['dontgiveup', 'haveluckyday']);
const DEV_PROMO_CODES = new Set(['godmode', 'showhidden', 'admin123', 'upload_privilege', 'copy_paste_privilege', 'show_correct', 'no_copy_paste', 'correct_answers', 'sudo_access']);
const ALLOWED_PROMO_CODES = new Set([...PUBLIC_PROMO_CODES, ...DEV_PROMO_CODES]);

function sanitizeActivatedCheats(codes) {
    if (!Array.isArray(codes)) return [];
    const allowed = new Set(ALLOWED_PROMO_CODES);
    return Array.from(new Set(codes.filter(code => typeof code === 'string' && allowed.has(code))));
}

const EXAM_SCHEDULE = [
    { isHeader: true, title: "Call 1" },
    { name: "Digitalization", day: "13", month: "Jan", time: "10:00", room: "Lab-403", teacher: "Abdurasul B." },
    { name: "Data Mining", day: "15", month: "Jan", time: "10:00", room: "Lab-403", teacher: "Abdurasul B." },
    { name: "Software Project Management", day: "17", month: "Jan", time: "12:00", room: "Lab-403", teacher: "Usmanov M." },
    { name: "Software for Sustainable Development", day: "20", month: "Jan", time: "10:00", room: "Lab-403", teacher: "Jamshid Y." },
    { name: "Mobile Apps (Native and web)", day: "22", month: "Jan", time: "10:00", room: "Lab-403", teacher: "Salokhiddinov M." },
    { isHeader: true, title: "Call 2" },
    { name: "Digitalization", day: "23", month: "Jan", time: "10:00", room: "Lab-403/407", teacher: "Abdurasul B." },
    { name: "Data Mining", day: "26", month: "Jan", time: "10:00", room: "Lab-403/407", teacher: "Abdurasul B." },
    { name: "Software Project Management", day: "27", month: "Jan", time: "12:00", room: "Lab-403/407", teacher: "Usmanov M." },
    { name: "Software for Sustainable Development", day: "30", month: "Jan", time: "09:00", room: "Lab-403/407", teacher: "Jamshid Y." },
    { name: "Mobile Apps (Native and web)", day: "31", month: "Jan", time: "10:00", room: "Lab-403/407", teacher: "Salokhiddinov M." },
];

function getLeague(score, total, difficulty, duration = 0, questions = [], answers = {}) {
    const percentage = (score / total) * 100;

    // --- MYTHIC LOGIC (Impossible Mode) ---
    // If questions < 30: Need 100% Streak (Correct == Total)
    // If questions >= 30: Need Streak of 30 consecutive correct answers
    let qualifiesForMythic = false;

    if (difficulty === 'impossible') {
        if (total < 30) {
            // Short test: Requires Perfection (100% score) - which implies full streak
            if (percentage === 100) qualifiesForMythic = true;
        } else {
            // Long test: Requires 30 consecutive correct answers
            let maxStreak = 0;
            // Best effort streak calculation (requires answers data)
            if (questions && questions.length > 0 && answers) {
                let currentStreak = 0;
                questions.forEach((q, idx) => {
                    if (answers[idx] === q.correct_answer) {
                        currentStreak++;
                        if (currentStreak > maxStreak) maxStreak = currentStreak;
                    } else {
                        currentStreak = 0;
                    }
                });
            } else {
                // Fallback if detailed data missing but Score is high enough to mathematically prove streak?
                // Hard to prove without data. Assume if Score == Total then Streak == Total >= 30.
                if (percentage === 100) maxStreak = total;
            }

            if (maxStreak >= 30) qualifiesForMythic = true;
        }
    }

    if (qualifiesForMythic) {
        return {
            name: 'Mythic',
            badgeClass: 'bg-gray-900/5 text-transparent bg-clip-text bg-gradient-to-r from-red-800 via-red-600 to-red-800 border-red-600 shadow-[0_0_15px_rgba(255,0,0,0.6)] font-extrabold',
            textClass: 'font-extrabold mythic-blood',
            rowClass: 'bg-gradient-to-r from-red-100/30 via-red-50/20 to-red-100/30 dark:from-red-900/20 dark:via-red-900/10 dark:to-red-900/20 border-l-4 border-l-[#ff0000]',
            icon: Trophy
        };
    }

    // --- LEGENDARY LOGIC (Insane Mode) ---
    // If questions < 50: Need 100% Score
    // If questions >= 50: Need >= 95% Score (Mercy rule for fatigue)
    let qualifiesForLegendary = false;

    if (difficulty === 'insane') {
        if (total < 50) {
            if (percentage === 100) qualifiesForLegendary = true;
        } else {
            if (percentage >= 95) qualifiesForLegendary = true;
        }
    }

    if (qualifiesForLegendary) {
        return {
            name: 'Legendary',
            badgeClass: 'legendary-border-tail border-transparent legendary-rgb-text font-bold',
            textClass: 'font-bold legendary-rgb-text drop-shadow-[0_1px_1px_rgba(251,191,36,0.3)]',
            rowClass: 'bg-gradient-to-r from-amber-50/50 to-transparent dark:from-amber-900/20 dark:to-transparent border-l-4 border-l-amber-400',
            icon: Crown
        };
    }

    // Hard Mode max cap: Epic (Or simply apply percentage rules below, but block Legendary/Mythic)
    // Actually, normal percentage rules apply, but we just ensured Legendary/Mythic are harder to get.
    // However, if someone gets 100% in Hard mode, they shouldn't get Legendary. They get Epic or Diamond?
    // User requested: "hard mode niki 30sek vaqti unda legendary dan pastlarni ochsa boladi (epic ruby shunga oxwawlarni)"
    // So 100% in Hard -> Epic.

    if (percentage >= 85) return {
        name: 'Epic',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 font-semibold',
        textClass: 'font-semibold text-purple-700',
        rowClass: 'hover:bg-purple-50/30 dark:hover:bg-purple-900/20 border-l-4 border-l-transparent hover:border-l-purple-300 dark:hover:border-l-purple-700',
        icon: Swords
    };

    if (percentage >= 70) return {
        name: 'Diamond',
        badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        textClass: 'font-medium text-cyan-700',
        rowClass: 'hover:bg-cyan-50/30 dark:hover:bg-cyan-900/20 transition-colors',
        icon: Gem
    };

    if (percentage >= 55) return {
        name: 'Ruby',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        textClass: 'text-rose-600',
        rowClass: 'hover:bg-rose-50/30 dark:hover:bg-rose-900/20 transition-colors',
        icon: Shield
    };

    if (percentage >= 40) return {
        name: 'Iron',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        textClass: 'text-slate-600',
        rowClass: 'hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors',
        icon: Shield
    };

    return {
        name: 'Copper',
        badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
        textClass: 'text-orange-900',
        rowClass: 'hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors',
        icon: Shield
    };
}

// Helper for Duration Formatting
function formatDuration(ms) {
    if (!ms) return "-";
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
}

// Helper for Score Formatting (rounds to 1 decimal place)
function formatScore(score) {
    if (score === undefined || score === null) return "0";
    // If it's a whole number, show without decimals
    if (Number.isInteger(score)) return score.toString();
    // Otherwise round to 1 decimal place
    return score.toFixed(1);
}

// Helper for relative time (simple version)
function timeAgo(dateString) {
    if (!dateString) return "-";
    const diff = (Date.now() - new Date(dateString).getTime()) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    return Math.floor(diff / 86400) + 'd ago';
}

function shuffleArray(array) {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
}

// Separate component or reused part for detailed review
function DetailedReview({ questions, answers }) {
    const [reportReason, setReportReason] = useState("");
    const [activeReportQuestion, setActiveReportQuestion] = useState(null);
    const [showReportModal, setShowReportModal] = useState(false);
    const [isReporting, setIsReporting] = useState(false);

    return (
        <div className="lg-panel rounded-2xl overflow-hidden">
            <div className="p-0">
                <div className="lg-subpanel px-6 py-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800 dark:text-gray-200">Detailed Review</h3>
                </div>
                <div className="divide-y divide-white/30 dark:divide-white/10 max-h-[500px] overflow-y-auto">
                    {questions.map((q, idx) => {
                        const userAnswer = answers[idx];
                        const isCorrect = userAnswer === q.correct_answer;
                        const userOption = q.shuffledOptions.find(o => o.id === userAnswer);
                        const correctOption = q.shuffledOptions.find(o => o.id === q.correct_answer);

                        return (
                            <div key={q.id || idx} className="p-6 hover:bg-white/40 dark:hover:bg-white/[0.04] transition-colors group">
                                <div className="flex gap-4">
                                    <div className="mt-1">
                                        {isCorrect ? (
                                            <CheckCircle2 className="text-green-500" size={24} />
                                        ) : (
                                            <XCircle className="text-red-500" size={24} />
                                        )}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex justify-between items-start mb-2">
                                            <p className="font-medium text-gray-900 dark:text-gray-100 pr-4">
                                                <span className="text-gray-400 mr-2">#{idx + 1}</span>
                                                {q.question}
                                            </p>
                                        </div>
                                        <div className="text-sm space-y-1">
                                            <div className={clsx("flex items-center gap-2", isCorrect ? "text-green-700" : "text-red-700")}>
                                                <span className="font-semibold w-24 flex-shrink-0">Your Answer:</span>
                                                <span>{userOption ? userOption.text : `Skipped or invalid (${userAnswer || 'None'})`}</span>
                                            </div>
                                            {!isCorrect && (
                                                <div className="flex items-center gap-2 text-green-700">
                                                    <span className="font-semibold w-24 flex-shrink-0">Correct:</span>
                                                    <span>{correctOption?.text || "Unknown"}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

// Device Detection
function getDeviceType() {
    if (typeof window === 'undefined') return 'desktop';
    const ua = navigator.userAgent;
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
        return 'mobile';
    }
    if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
        return 'mobile';
    }
    return 'desktop';
}



function validateJson(json) {
    if (!json || typeof json !== 'object') {
        return { valid: false, error: "Invalid JSON format. Root must be an object." };
    }
    // Check for common mistake: user uploaded array directly
    if (Array.isArray(json)) {
        return { valid: false, error: "Root must be an object { test_questions: [...] }, not an array." };
    }

    if (!json.test_questions || !Array.isArray(json.test_questions)) {
        return { valid: false, error: "Root object must contain 'test_questions' array." };
    }
    if (json.test_questions.length === 0) {
        return { valid: false, error: "'test_questions' array is empty." };
    }

    // Check structure of first 3 items or all
    for (let i = 0; i < Math.min(json.test_questions.length, 5); i++) {
        const q = json.test_questions[i];
        const questionType = q.type || 'choice';
        if (!q.question) return { valid: false, error: `Question #${i + 1} is missing 'question' field.` };

        if (questionType === 'text_input') {
            if (q.options) return { valid: false, error: `Question #${i + 1}: 'text_input' questions must not include 'options'.` };
            if (q.correct_answer && q.grading !== 'manual') {
                return { valid: false, error: `Question #${i + 1}: text input answers are manual for now. Use "grading": "manual" instead of "correct_answer".` };
            }
            continue;
        }

        if (!q.options) return { valid: false, error: `Question #${i + 1} is missing 'options' object.` };
        if (!q.correct_answer) return { valid: false, error: `Question #${i + 1} is missing 'correct_answer' field.` };

        // Check options is object
        if (typeof q.options !== 'object' || Array.isArray(q.options)) {
            return { valid: false, error: `Question #${i + 1}: 'options' must be an object { key: "value" }.` };
        }
    }

    return { valid: true };
}

function isTextInputQuestion(question) {
    return question?.type === 'text_input' || question?.answer_type === 'text';
}

function looksLikeCode(value = '') {
    const text = String(value).trim();
    if (!text) return false;
    if (/```[\s\S]*```/.test(text)) return true;
    if (/[{}();=<>]/.test(text) && /\b(function|const|let|var|return|if|else|class|import|export|SELECT|FROM|WHERE|def|print|public|static|void)\b/i.test(text)) return true;
    return text.split('\n').length > 1 && /[{}()[\];]/.test(text);
}

function normalizeManualAnswer(value) {
    return String(value || '').trim();
}

const SPINNER_ITEMS = [
    { id: 's20', label: '+20 Stars', type: 'star', amount: 20, color: 'bg-blue-100 text-blue-600', icon: Star, probability: 0.2 },
    { id: 'e1', label: 'Try Again', type: 'empty', color: 'bg-gray-100 text-gray-400', icon: XCircle, probability: 0.2 },
    { id: 'h5', label: '+5 Hints', type: 'hint', amount: 5, color: 'bg-orange-100 text-orange-600', icon: Lightbulb, probability: 0.15 },
    { id: 'e2', label: 'Try Again', type: 'empty', color: 'bg-gray-100 text-gray-400', icon: XCircle, probability: 0.15 },
    { id: 's45', label: '+45 Stars', type: 'star', amount: 45, color: 'bg-emerald-100 text-emerald-600', icon: Star, probability: 0.12 },
    { id: 'e3', label: 'Try Again', type: 'empty', color: 'bg-gray-100 text-gray-400', icon: XCircle, probability: 0.08 },
    { id: 's100', label: '+100 Stars', type: 'star', amount: 100, color: 'bg-purple-500 text-white', icon: Star, probability: 0.07 },
    { id: 'h15', label: '+15 Hints', type: 'hint', amount: 15, color: 'bg-yellow-200 text-yellow-700', icon: Lightbulb, probability: 0.03 },
];

/* Sound effects load through /api/sfx + Web Audio API via @/lib/safe-audio */

function DailySpinner({ onClose, onReward, canSpinToday, userStars, onSpinStart, forceLucky, soundVolume = 0.8 }) {
    const [spinning, setSpinning] = useState(false);
    const [rotation, setRotation] = useState(0);
    const [prize, setPrize] = useState(null);
    const isDev = process.env.NEXT_PUBLIC_DEV_MODE === 'true';
    const winAudioRef = useRef(null);
    const [needsWinSoundTap, setNeedsWinSoundTap] = useState(false);
    const spinAudioRef = useRef(null);
    const [needsSpinSoundTap, setNeedsSpinSoundTap] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (winAudioRef.current) return;
        createSafeAudio('win').then(audio => {
            if (audio) {
                audio.preload = 'auto';
                audio.volume = Math.max(0, Math.min(1, soundVolume));
                winAudioRef.current = audio;
            }
        });
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (spinAudioRef.current) return;
        createSafeAudio('spin').then(audio => {
            if (audio) {
                audio.preload = 'auto';
                audio.loop = true;
                audio.volume = Math.max(0, Math.min(1, soundVolume));
                spinAudioRef.current = audio;
            }
        });
    }, []);

    useEffect(() => {
        const audio = winAudioRef.current;
        if (!audio) return;
        audio.volume = Math.max(0, Math.min(1, soundVolume));
    }, [soundVolume]);

    useEffect(() => {
        const audio = spinAudioRef.current;
        if (!audio) return;
        audio.volume = Math.max(0, Math.min(1, soundVolume));
    }, [soundVolume]);

    const stopSpinSound = () => {
        const audio = spinAudioRef.current;
        if (!audio) return;
        try {
            audio.pause();
            audio.currentTime = 0;
        } catch { }
        setNeedsSpinSoundTap(false);
    };

    useEffect(() => {
        return () => {
            const audio = spinAudioRef.current;
            if (!audio) return;
            try {
                audio.pause();
                audio.currentTime = 0;
            } catch { }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const primeWinSound = () => {
        const audio = winAudioRef.current;
        if (!audio) return;
        try {
            const previousVolume = Math.max(0, Math.min(1, soundVolume));
            audio.volume = 0;
            audio.currentTime = 0;
            const p = audio.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    audio.pause();
                    audio.currentTime = 0;
                    audio.volume = previousVolume;
                }).catch(() => {
                    audio.volume = previousVolume;
                });
            } else {
                audio.pause();
                audio.currentTime = 0;
                audio.volume = previousVolume;
            }
        } catch { }
    };


    const playWinSound = async () => {
        const audio = winAudioRef.current;
        if (!audio) return;
        try {
            audio.currentTime = 0;
            await audio.play();
            setNeedsWinSoundTap(false);
        } catch {
            setNeedsWinSoundTap(true);
        }
    };

    const playSpinSound = async () => {
        let audio = spinAudioRef.current;
        if (!audio && typeof window !== 'undefined') {
            try {
                const created = await createSafeAudio('spin');
                if (created) {
                    created.preload = 'auto';
                    created.loop = true;
                    created.volume = Math.max(0, Math.min(1, soundVolume));
                    spinAudioRef.current = created;
                    audio = created;
                }
            } catch { }
        }
        if (!audio) return;
        try {
            audio.currentTime = 0;
            await audio.play();
            setNeedsSpinSoundTap(false);
        } catch (e) {
            console.warn('[spin sound] play blocked/failed', e);
            setNeedsSpinSoundTap(true);
        }
    };

    const handleSpin = async (type) => {
        if (spinning) return;
        setPrize(null);
        setNeedsWinSoundTap(false);
        setNeedsSpinSoundTap(false);

        // Prime audio on user gesture to reduce autoplay blocks later
        primeWinSound();

        // Attempt to start spin (now async - returns server prize or true/false)
        const spinResult = await onSpinStart(type);
        if (!spinResult) return;

        setSpinning(true);
        playSpinSound();

        // Determine result based on weighted probability or server response
        let selectedIndex = 0;

        // If server returned a specific prize (not just true for dev mode), use it
        const serverPrize = (typeof spinResult === 'object' && spinResult !== true && spinResult.id) ? spinResult : null;

        if (serverPrize) {
            selectedIndex = SPINNER_ITEMS.findIndex(i => i.id === serverPrize.id);
        } else if (forceLucky) {
            const luckyItems = SPINNER_ITEMS.filter(i => i.type !== 'empty');
            const luckyItem = luckyItems[Math.floor(Math.random() * luckyItems.length)];
            selectedIndex = SPINNER_ITEMS.findIndex(i => i.id === luckyItem.id);
        } else {
            const rand = Math.random();
            let cumulative = 0;

            for (let i = 0; i < SPINNER_ITEMS.length; i++) {
                cumulative += SPINNER_ITEMS[i].probability;
                if (rand <= cumulative) {
                    selectedIndex = i;
                    break;
                }
            }
        }

        // Calculate rotation
        const segmentAngle = 360 / SPINNER_ITEMS.length;
        const randomOffset = Math.floor(Math.random() * (segmentAngle - 4)) - (segmentAngle / 2 - 2);

        // Target angle for the selected item to be at the top
        // Start from a clean modulo 360 representation of where we want to land
        const targetBaseAngle = (360 - (selectedIndex * segmentAngle)) + randomOffset;

        // Add minimum spins to the CURRENT rotation
        const minSpins = 360 * 8; // 8 full spins
        const rawNextRotation = rotation + minSpins;

        // Calculate adjustment needed to land on targetBaseAngle
        // (rawNextRotation + adjustment) % 360 = targetBaseAngle
        const currentMod = rawNextRotation % 360;
        let adjustment = targetBaseAngle - currentMod;

        // Ensure we always rotate forward or at least don't spin "backwards" too much relative to the visual velocity
        // Actually, ensuring adjustment is positive is safest for consistent speed feeling
        if (adjustment < 0) adjustment += 360;

        const totalRotation = rawNextRotation + adjustment;

        setRotation(totalRotation);

        setTimeout(() => {
            stopSpinSound();
            setSpinning(false);
            const wonItem = SPINNER_ITEMS[selectedIndex];
            setPrize(wonItem);

            if (wonItem.type !== 'empty') {
                playWinSound();
                confetti({
                    particleCount: 100,
                    spread: 70,
                    origin: { y: 0.6 },
                    zIndex: 9999
                });
                setTimeout(() => {
                    onReward(wonItem);
                }, 1500);
            }
        }, 5000); // 5s spin duration matching CSS ease-out
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="relative max-w-sm w-full mx-4">
                <button
                    onClick={() => {
                        stopSpinSound();
                        onClose();
                    }}
                    className="absolute -top-12 right-0 text-white/70 hover:text-white transition-colors"
                    disabled={spinning}
                >
                    <XCircle size={32} />
                </button>

                <div className="lg-panel rounded-3xl p-6 overflow-hidden relative">
                    <div className="text-center mb-8">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex flex-col items-start gap-1">
                                <div className="text-xs font-mono bg-gray-100 dark:bg-gray-900 px-2 py-1 rounded text-gray-500">
                                    Spin: <span className={canSpinToday || isDev ? "text-green-600 font-bold" : "text-red-500"}>
                                        {isDev ? "Infinite" : (canSpinToday ? "Available" : "Used today")}
                                    </span>
                                </div>
                            </div>
                            <div className="text-xs font-mono bg-yellow-50 dark:bg-yellow-900/20 px-2 py-1 rounded text-yellow-700 dark:text-yellow-500">
                                Stars: {userStars}
                            </div>
                        </div>
                        <h2 className="text-2xl font-bold bg-gradient-to-r from-yellow-500 to-orange-500 bg-clip-text text-transparent">
                            Lucky Spin
                        </h2>
                        <p className="text-gray-500 text-sm">Daily free spin (1 per day)</p>
                    </div>

                    {/* Wheel Container */}
                    <div className="relative w-64 h-64 mx-auto mb-8">
                        {/* Pointer */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-4 z-20 text-red-500 filter drop-shadow-md">
                            <div className="w-8 h-8 rotate-180">
                                <svg viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M12 2L2 22h20L12 2z" />
                                </svg>
                            </div>
                        </div>

                        {/* The Wheel */}
                        <div
                            className="w-full h-full rounded-full border-4 border-gray-200 dark:border-gray-700 shadow-xl overflow-hidden relative transition-transform duration-[5000ms] ease-[cubic-bezier(0.1,0.7,0.1,1)]"
                            style={{ transform: `rotate(${rotation}deg)` }}
                        >
                            {/* Simplified Wheel using Conic Gradient Background + Absolute Icons */}
                            <div className="absolute inset-0 rounded-full"
                                style={{
                                    background: `conic-gradient(
                                        from -22.5deg,
                                        #fee2e2 0deg 45deg,
                                        #f3f4f6 45deg 90deg,
                                        #dbeafe 90deg 135deg,
                                        #f3f4f6 135deg 180deg,
                                        #d1fae5 180deg 225deg,
                                        #f3f4f6 225deg 270deg,
                                        #fae8ff 270deg 315deg,
                                        #f3f4f6 315deg 360deg
                                    )`
                                }}>
                            </div>

                            {/* Render Items */}
                            {SPINNER_ITEMS.map((item, idx) => {
                                const angle = (360 / SPINNER_ITEMS.length) * idx;
                                return (
                                    <div
                                        key={item.id}
                                        className="absolute top-0 left-1/2 w-0 h-[50%] origin-bottom flex flex-col items-center justify-start pt-3"
                                        style={{ transform: `translateX(-50%) rotate(${angle}deg)` }}
                                    >
                                        <div className="text-[10px] font-bold text-gray-600 dark:text-gray-800 text-center w-16 break-words leading-tight">
                                            {item.label}
                                        </div>
                                        <div className={`mt-1 p-1 rounded-full ${item.color.split(' ')[0]}`}>
                                            <item.icon size={14} className={item.color.split(' ')[1] || 'text-gray-700'} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Center Cap */}
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-white dark:bg-gray-800 rounded-full shadow-lg border-2 border-gray-100 flex items-center justify-center z-10">
                            <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                        </div>
                    </div>

                    <div className="text-center space-y-3">
                        {spinning && needsSpinSoundTap && (
                            <button
                                onClick={playSpinSound}
                                className="w-full px-4 py-2 rounded-xl text-xs font-bold tracking-wide bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition-colors"
                            >
                                Tap to enable spin sound
                            </button>
                        )}
                        {prize && (
                            <div className="animate-in zoom-in duration-300 mb-6">
                                {prize.type !== 'empty' ? (
                                    <>
                                        <p className="text-gray-500 mb-2">You won:</p>
                                        <div className={clsx("p-4 rounded-xl border-2 mb-4 flex items-center gap-3 justify-center", prize.color)}>
                                            <prize.icon size={24} />
                                            <span className="font-bold text-lg">{prize.label}</span>
                                        </div>

                                        {needsWinSoundTap && (
                                            <button
                                                onClick={playWinSound}
                                                className="w-full px-4 py-2 rounded-xl text-xs font-bold tracking-wide bg-yellow-50 text-yellow-700 border border-yellow-200 hover:bg-yellow-100 transition-colors"
                                            >
                                                Tap to play winner sound
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <div className="text-center mb-6">
                                        <div className="text-4xl mb-2">😢</div>
                                        <h3 className="text-xl font-bold text-gray-700 dark:text-gray-200">Better luck next time!</h3>
                                        <p className="text-gray-400 text-sm mt-1">Don't give up!</p>
                                    </div>
                                )}
                            </div>
                        )}

                        <button
                            onClick={() => handleSpin('free')}
                            disabled={(!canSpinToday && !isDev) || spinning}
                            className={clsx(
                                "px-8 py-3 rounded-xl font-bold text-white shadow-lg transition-all transform hover:scale-105 active:scale-95 w-full flex items-center justify-center gap-2",
                                (!canSpinToday && !isDev)
                                    ? "bg-gray-300 dark:bg-gray-700 cursor-not-allowed"
                                    : "bg-gradient-to-r from-green-500 to-emerald-600 hover:shadow-green-500/25"
                            )}
                        >
                            {spinning ? 'Spinning...' : 'SPIN FREE'}
                        </button>

                        <button
                            onClick={() => handleSpin('paid')}
                            disabled={userStars < 10 || spinning}
                            className={clsx(
                                "px-8 py-2 rounded-xl font-bold text-sm transition-all transform hover:scale-105 active:scale-95 w-full border-2 flex items-center justify-center gap-2",
                                spinning ? "opacity-50 cursor-not-allowed" : "",
                                userStars < 10
                                    ? "border-gray-200 text-gray-400 cursor-not-allowed"
                                    : "border-yellow-500 text-yellow-600 hover:bg-yellow-50 dark:text-yellow-500 dark:hover:bg-yellow-900/20"
                            )}
                        >
                            Spin for 10 Stars <Star size={14} />
                        </button>

                        <button
                            onClick={onClose}
                            className="mt-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm underline decoration-gray-300 underline-offset-4"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Invite Modal - Generate invite link
function InviteModal({ onClose, userName, addToast, userId }) {
    const [inviteUrl, setInviteUrl] = useState('');
    const [inviteCode, setInviteCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);

    const generateInvite = async () => {
        if (!userName) return;
        setLoading(true);
        try {
            const res = await fetch('/api/invite/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: userName, userId }),
            });
            const data = await res.json();
            if (data.success) {
                setInviteUrl(data.inviteUrl);
                setInviteCode(data.inviteCode);
                addToast('Link generated!', 'Share this link with your friends', 'success');
            } else {
                addToast('Error', data.message || 'Failed to generate', 'error');
            }
        } catch {
            addToast('Error', 'Server error', 'error');
        } finally {
            setLoading(false);
        }
    };

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(inviteUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Fallback
            const input = document.createElement('input');
            input.value = inviteUrl;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    useEffect(() => {
        generateInvite();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
            <div className="lg-panel rounded-3xl p-6 max-w-sm w-full mx-4">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">
                        🎁 Invite Friends
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X size={24} />
                    </button>
                </div>

                <p className="text-gray-500 text-sm mb-4">
                    Share this link with your friends. When they register, you both get <strong className="text-yellow-600">+50 Stars</strong>!
                </p>

                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="animate-spin text-blue-500" size={32} />
                    </div>
                ) : inviteUrl ? (
                    <>
                        <div className="lg-subpanel rounded-xl p-4 mb-4 border">
                            <div className="text-xs text-gray-400 mb-1">Your invite link:</div>
                            <div className="text-sm font-mono text-gray-700 dark:text-gray-300 break-all select-all">
                                {inviteUrl}
                            </div>
                        </div>
                        <div className="text-xs text-gray-400 mb-4">
                            Code: <span className="font-mono font-bold text-blue-500">{inviteCode}</span>
                        </div>
                        <button
                            onClick={copyLink}
                            className={clsx(
                                "w-full px-6 py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2",
                                copied
                                    ? "bg-green-100 text-green-700"
                                    : "bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:shadow-lg"
                            )}
                        >
                            {copied ? <><CheckCircle2 size={18} /> Copied!</> : <><Copy size={18} /> Copy Link</>}
                        </button>
                        <button
                            onClick={() => {
                                copyLink();
                                const shareText = `\ud83c\udf81 Join me on ExamTest! Use my invite link to get +50 stars: ${inviteUrl}`;
                                if (navigator.share) {
                                    navigator.share({ title: 'ExamTest Invite', text: shareText, url: inviteUrl }).catch(() => {});
                                }
                            }}
                            className="w-full mt-2 px-6 py-2 rounded-xl text-sm font-bold text-blue-600 border border-blue-200 hover:bg-blue-50 transition-colors flex items-center justify-center gap-2"
                        >
                            <Share2 size={16} /> Share
                        </button>
                    </>
                ) : (
                    <div className="text-center py-4 text-red-500">Failed to generate link. Try again.</div>
                )}

                <button onClick={onClose} className="w-full mt-4 text-gray-400 hover:text-gray-600 text-sm underline">
                    Close
                </button>
            </div>
        </div>
    );
}

// Invite Registration Modal - Register via invite link
function InviteRegisterModal({ inviteCode, onClose, onRegistered, addToast, userId }) {
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [inviteData, setInviteData] = useState(null);

    useEffect(() => {
        fetch(`/api/invite/generate?code=${inviteCode}`)
            .then(res => res.json())
            .then(data => {
                if (data.success) setInviteData(data);
                else setError(data.message || 'Invalid invite code');
            })
            .catch(() => setError('Failed to verify invite code'));
    }, [inviteCode]);

    const handleRegister = async (e) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (trimmed.length < 2 || trimmed.length > 20) {
            setError('Name must be 2–20 characters');
            return;
        }
        if (!/^[a-zA-Z][a-zA-Z0-9_ ]{1,19}$/.test(trimmed)) {
            setError('Name must start with a letter. Only letters, numbers, spaces and underscores (_) allowed. No special characters (@ / # $ % ^ & * etc.)');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/invite/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ inviteCode, name: name.trim(), userId }),
            });
            const data = await res.json();
            if (data.success) {
                addToast('\ud83c\udf89 Welcome!', data.message, 'success');
                onRegistered(name.trim());
            } else {
                setError(data.message || 'Registration failed');
            }
        } catch {
            setError('Server error');
        } finally {
            setLoading(false);
        }
    };

    if (error && !inviteData) {
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md">
                <div className="lg-panel rounded-3xl p-6 max-w-sm w-full mx-4 text-center">
                    <div className="text-4xl mb-4">\ud83d\ude22</div>
                    <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Invalid Invite</h2>
                    <p className="text-gray-500 mb-4">{error}</p>
                    <button onClick={onClose} className="px-6 py-2 bg-blue-500 text-white rounded-xl font-bold">
                        OK
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
            <div className="lg-panel rounded-3xl p-6 max-w-sm w-full mx-4">
                <div className="text-center mb-6">
                    <div className="text-4xl mb-2">\ud83c\udf81</div>
                    <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">You've been invited!</h2>
                    {inviteData && (
                        <p className="text-gray-500 text-sm mt-2">
                            <strong>{inviteData.inviterName}</strong> invited you. Register to get <strong className="text-yellow-600">+{inviteData.bonusStars} Stars</strong>!
                        </p>
                    )}
                </div>

                <form onSubmit={handleRegister}>
                    <input
                        type="text"
                        placeholder="Enter your name..."
                        value={name}
                        onChange={(e) => { setName(e.target.value); setError(''); }}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 text-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none mb-3"
                        maxLength={20}
                        pattern="[a-zA-Z][a-zA-Z0-9_ ]{1,19}"
                        title="Start with a letter, use only letters, numbers, spaces and underscores"
                        autoFocus
                    />
                    {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
                    <button
                        type="submit"
                        disabled={loading || !name.trim()}
                        className="w-full px-6 py-3 rounded-xl font-bold bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="animate-spin" size={20} /> : 'Register & Get Stars \u2b50'}
                    </button>
                </form>

                <button onClick={onClose} className="w-full mt-4 text-gray-400 hover:text-gray-600 text-sm underline">
                    Maybe later
                </button>
            </div>
        </div>
    );
}

// Collect Stars Modal - appears after name is set when visiting via invite link
function CollectStarsModal({ inviteCode, userName, onClose, onCollected, addToast, userId }) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [inviteData, setInviteData] = useState(null);
    const [collected, setCollected] = useState(false);

    useEffect(() => {
        fetch(`/api/invite/generate?code=${inviteCode}`)
            .then(res => res.json())
            .then(data => {
                if (data.success) setInviteData(data);
                else setError(data.message || 'Invalid invite code');
            })
            .catch(() => setError('Failed to verify invite code'));
    }, [inviteCode]);

    const handleCollect = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/invite/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ inviteCode, name: userName, userId }),
            });
            const data = await res.json();
            if (data.success) {
                setCollected(true);
                confetti({
                    particleCount: 200,
                    spread: 80,
                    origin: { y: 0.6 },
                    zIndex: 9999
                });
                addToast('Stars Collected!', data.message, 'success');
                setTimeout(() => onCollected(data.newStars), 1200);
            } else {
                setError(data.message || 'Failed to collect stars');
            }
        } catch {
            setError('Server error');
        } finally {
            setLoading(false);
        }
    };

    if (collected) {
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
                <div className="lg-panel rounded-3xl p-8 max-w-sm w-full mx-4 text-center animate-in zoom-in duration-300">
                    <div className="text-5xl mb-4">🎉</div>
                    <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">Stars Collected!</h2>
                    <p className="text-gray-500 mb-4">
                        You and {inviteData?.inviterName || 'your friend'} both received <strong className="text-yellow-600">+{inviteData?.bonusStars || 50} Stars</strong>!
                    </p>
                    <button
                        onClick={onClose}
                        className="px-8 py-3 rounded-xl font-bold bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:shadow-lg transition-all"
                    >
                        Continue
                    </button>
                </div>
            </div>
        );
    }

    if (error && !inviteData) {
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md">
                <div className="lg-panel rounded-3xl p-6 max-w-sm w-full mx-4 text-center">
                    <div className="text-4xl mb-4">😢</div>
                    <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Invalid Invite</h2>
                    <p className="text-gray-500 mb-4">{error}</p>
                    <button onClick={onClose} className="px-6 py-2 bg-blue-500 text-white rounded-xl font-bold">
                        OK
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
            <div className="lg-panel rounded-3xl p-8 max-w-sm w-full mx-4 text-center animate-in zoom-in duration-300">
                <div className="text-5xl mb-4">🎁</div>
                <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                    You've been invited!
                </h2>
                {inviteData && (
                    <p className="text-gray-500 text-sm mb-2">
                        <strong className="text-blue-600">{inviteData.inviterName}</strong> invited you
                    </p>
                )}
                <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-2xl p-5 my-5 border-2 border-yellow-200 dark:border-yellow-700">
                    <div className="text-4xl mb-1">⭐</div>
                    <div className="text-3xl font-black text-yellow-600 dark:text-yellow-400">
                        +{inviteData?.bonusStars || 50}
                    </div>
                    <div className="text-sm text-yellow-700 dark:text-yellow-500 font-medium mt-1">
                        Bonus Stars
                    </div>
                </div>
                <p className="text-gray-400 text-xs mb-5">
                    Playing as <strong className="text-gray-600 dark:text-gray-300">{userName}</strong>
                </p>
                {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
                <button
                    onClick={handleCollect}
                    disabled={loading}
                    className="w-full px-8 py-4 rounded-2xl font-black text-lg bg-gradient-to-r from-yellow-400 to-orange-500 text-white hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {loading ? (
                        <Loader2 className="animate-spin" size={24} />
                    ) : (
                        <>
                            <Gift size={24} /> Collect +{inviteData?.bonusStars || 50} Stars
                        </>
                    )}
                </button>
                <button onClick={onClose} className="w-full mt-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm underline decoration-gray-300 underline-offset-4">
                    Maybe later
                </button>
            </div>
        </div>
    );
}

function ToastContainer({ toasts, removeToast }) {
    return (
        <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
            <AnimatePresence mode="popLayout">
                {toasts.map((toast) => (
                    <motion.div
                        key={toast.id}
                        layout
                        initial={{ opacity: 0, x: 20, scale: 0.9 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 20, scale: 0.9 }}
                        className={clsx(
                            "pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl lg-panel min-w-[300px]",
                            toast.type === 'success' ? "!border-green-400/50 text-green-700 dark:text-green-300" :
                                toast.type === 'error' ? "!border-red-400/50 text-red-700 dark:text-red-300" :
                                    toast.type === 'warning' ? "!border-amber-400/50 text-amber-700 dark:text-amber-300" :
                                    "text-gray-700 dark:text-gray-200"
                        )}
                    >
                        {toast.type === 'success' ? <CheckCircle2 size={20} className="text-green-500" /> :
                            toast.type === 'error' ? <XCircle size={20} className="text-red-500" /> :
                                <div className="w-5 h-5 rounded-full bg-gray-200" />}

                        <div className="flex-1">
                            <p className="font-semibold text-sm">{toast.title}</p>
                            {toast.message && <p className="text-xs opacity-90">{toast.message}</p>}
                        </div>

                        <button onClick={() => removeToast(toast.id)} className="text-gray-400 hover:text-gray-600">
                            <X size={16} />
                        </button>
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}

export default function Home() {
    const { resolvedTheme } = useTheme();
    const [tests, setTests] = useState({ defaultTests: [], uploadedTests: [] });
    const [folders, setFolders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState('list'); // 'list', 'test', 'upload', 'history', 'review'
    const [activeTest, setActiveTest] = useState(null);
    const [activeReview, setActiveReview] = useState(null); // For history review
    const [headerExpanded, setHeaderExpanded] = useState(true); // Navbar toggle state
    const [showDifficultyModal, setShowDifficultyModal] = useState(false);
    const [editingTest, setEditingTest] = useState(null);
    const [editTestJson, setEditTestJson] = useState('');
    const [showAchievements, setShowAchievements] = useState(false);
    const [pendingTest, setPendingTest] = useState(null);
    const [hasVideoInput, setHasVideoInput] = useState(true);
    const [cameraCheckDone, setCameraCheckDone] = useState(false);
    const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);

    const [userName, setUserName] = useState('');
    const [userId, setUserId] = useState(''); // Unique Session ID
    const sessionId = useMemo(() => 'sess_' + Math.random().toString(36).substr(2, 9), []);
    const [nameInput, setNameInput] = useState('');
    const [nameError, setNameError] = useState('');
    const [isNameSet, setIsNameSet] = useState(false);
    const [leaderboard, setLeaderboard] = useState([]);
    const [filterPeriod, setFilterPeriod] = useState('today'); // Filter state
    const [showSettings, setShowSettings] = useState(false);
    const [progressPhone, setProgressPhone] = useState('');
    const [progressEmail, setProgressEmail] = useState('');
    const [progressContactType, setProgressContactType] = useState('phone');
    const [progressOtp, setProgressOtp] = useState('');
    const [progressOtpPurpose, setProgressOtpPurpose] = useState('save');
    const [progressOtpSent, setProgressOtpSent] = useState(false);
    const [progressOtpLoading, setProgressOtpLoading] = useState(false);
    const [progressOtpMessage, setProgressOtpMessage] = useState('');
    const [showTransferOtp, setShowTransferOtp] = useState(false);
    const [transferNewEmail, setTransferNewEmail] = useState('');
    const [transferOtp, setTransferOtp] = useState('');
    const [transferOtpSent, setTransferOtpSent] = useState(false);
    const [transferOtpLoading, setTransferOtpLoading] = useState(false);
    const [transferOtpMessage, setTransferOtpMessage] = useState('');
    const [performanceMode, setPerformanceMode] = useState(() => {
        if (typeof window === 'undefined') return 'high';
        try {
            const stored = localStorage.getItem('examApp_performanceMode');
            return stored === 'low' || stored === 'medium' || stored === 'high' ? stored : 'high';
        } catch {
            return 'high';
        }
    });
    const [soundVolume, setSoundVolume] = useState(() => {
        if (typeof window === 'undefined') return 0.8;
        try {
            const stored = localStorage.getItem('examApp_soundVolume');
            if (stored === null || stored === undefined) return 0.8;
            const parsed = parseFloat(stored);
            if (Number.isNaN(parsed)) return 0.8;
            return Math.max(0, Math.min(1, parsed));
        } catch {
            return 0.8;
        }
    }); // 0..1
    const [glassTransparency, setGlassTransparency] = useState(DEFAULT_GLASS_TRANSPARENCY);

    useEffect(() => {
        const stored = getStoredGlassTransparency();
        setGlassTransparency(stored);
        applyGlassTransparency(stored);
    }, []);

    const handleGlassTransparencyChange = useCallback((nextValue) => {
        const clamped = clampGlassTransparency(nextValue);
        setGlassTransparency(clamped);
        applyGlassTransparency(clamped);
        try {
            localStorage.setItem(GLASS_TRANSPARENCY_STORAGE_KEY, String(clamped));
        } catch { }
    }, []);

    // Translation toggle state
        // Loading animation selection - always start with 'classic' to match SSR,
    // then read from localStorage in a useEffect after mount to avoid hydration mismatch.
    const [loadingAnimation, setLoadingAnimation] = useState(null);

    // Hydration-safe: load the stored animation after mount
    useEffect(() => {
        try {
            const stored = localStorage.getItem('examApp_loadingAnimation');
            if (stored && LOADING_ANIMATIONS.some(a => a.id === stored)) {
                setLoadingAnimation(stored);
            } else {
                setLoadingAnimation('gif');
            }
        } catch {
            setLoadingAnimation('gif');
        }
    }, []);

    const [showTranslation, setShowTranslation] = useState(() => {
        if (typeof window === 'undefined') return true;
        try {
            const stored = localStorage.getItem('examApp_showTranslation');
            return stored !== null ? JSON.parse(stored) : true;
        } catch {
            return true;
        }
    });

    useEffect(() => {
        localStorage.setItem('examApp_showTranslation', JSON.stringify(showTranslation));
    }, [showTranslation]);

    useEffect(() => {
        try {
            localStorage.setItem('examApp_performanceMode', performanceMode);
        } catch { }
    }, [performanceMode]);

    // Hydration sync: after client mount, if device tier was auto-detected,
    // sync the performance mode to match the detected tier.
    // SSR always renders 'high', but auto-detection may detect 'medium' or 'low'.
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const wasAutoDetected = isAutoDetected();
        const storedInfo = getStoredDeviceTier();
        
        if (wasAutoDetected && storedInfo?.tier && storedInfo.tier !== performanceMode) {
            // Auto-detected tier differs from current SSR-rendered mode → sync it
            setPerformanceMode(storedInfo.tier);
        }
        // Run only once on mount (hydration)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const scrollers = Array.from(document.querySelectorAll('.auto-hide-scroll'));
        const cleanups = [];

        scrollers.forEach((el) => {
            let timer = null;
            const markScrolling = () => {
                el.setAttribute('data-scrolling', 'true');
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => {
                    el.removeAttribute('data-scrolling');
                }, 900);
            };

            el.addEventListener('scroll', markScrolling, { passive: true });
            cleanups.push(() => {
                if (timer) clearTimeout(timer);
                el.removeEventListener('scroll', markScrolling);
            });
        });

        return () => {
            cleanups.forEach((fn) => fn());
        };
    }, []);

    const isLowPerformance = performanceMode === 'low';
    const isMediumPerformance = performanceMode === 'medium';
    const [showDonateModal, setShowDonateModal] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('uzum');
    const [cardCopied, setCardCopied] = useState(false);
    const [globalActiveUsers, setGlobalActiveUsers] = useState([]);
    const [isUsersLoaded, setIsUsersLoaded] = useState(false); // New loading state
    const [userCountry, setUserCountry] = useState(null);
    const [gpsCoords, setGpsCoords] = useState(null); // { lat, lng, accuracy } from browser GPS
    const gpsAskedRef = useRef(false); // Prevent asking GPS multiple times
    const [spectatingUser, setSpectatingUser] = useState(null); // State for Spectator Mode
    const [spectatorContentByTestId, setSpectatorContentByTestId] = useState({});
    const [spectatorContentLoading, setSpectatorContentLoading] = useState(false);
    const [sidebarExpanded, setSidebarExpanded] = useState(true);
    const [universities, setUniversities] = useState([]);
    const [universityStructure, setUniversityStructure] = useState({});
    const [selectedUniversity, setSelectedUniversity] = useState('All');
    const [selectedDirection, setSelectedDirection] = useState('All');
    const [testSortOrder, setTestSortOrder] = useState('name-asc');
    const [isFiltersInitialized, setIsFiltersInitialized] = useState(false);

    // Chat State
    const [chatMessages, setChatMessages] = useState([]);
    const [chatInput, setChatInput] = useState('');
    const [chatMode, setChatMode] = useState('public'); // 'public' | 'dm'
    const [chatDmPartner, setChatDmPartner] = useState(null);
    const [chatBlockInfo, setChatBlockInfo] = useState(null);
    const [chatCooldown, setChatCooldown] = useState(0); // 0 = no cooldown, >0 = seconds remaining
    const chatCooldownRef = useRef(null);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const chatEndRef = useRef(null);
    const chatPollRef = useRef(null);
    const headerRef = useRef(null);
    const navScrollRef = useRef(null);
    const searchSectionRef = useRef(null);
    const [canNavScrollLeft, setCanNavScrollLeft] = useState(false);
    const [canNavScrollRight, setCanNavScrollRight] = useState(false);
    const [sidebarTop, setSidebarTop] = useState(80);

    const updateNavScrollControls = useCallback(() => {
        const el = navScrollRef.current;
        if (!el) {
            setCanNavScrollLeft(false);
            setCanNavScrollRight(false);
            return;
        }

        const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        setCanNavScrollLeft(el.scrollLeft > 4);
        setCanNavScrollRight(el.scrollLeft < maxScrollLeft - 4);
    }, []);

    const handleNavSwipe = useCallback((direction) => {
        const el = navScrollRef.current;
        if (!el) return;
        el.scrollBy({ left: direction * 180, behavior: 'smooth' });
        setTimeout(updateNavScrollControls, 260);
    }, [updateNavScrollControls]);

    // Track header height for sidebar sticky position
    useEffect(() => {
        const updateSidebarTop = () => {
            if (!headerRef.current) return;
            // header sticks at top-4 (16px), its full height determines where sidebar should start
            const headerHeight = headerRef.current.offsetHeight;
            // top-4 = 16px for header sticky + header height + 16px gap
            setSidebarTop(16 + headerHeight + 16);
        };
        updateSidebarTop();
        
        const observer = new ResizeObserver(() => updateSidebarTop());
        if (headerRef.current) observer.observe(headerRef.current);
        
        // Also update on scroll in case of transition
        window.addEventListener('scroll', updateSidebarTop, { passive: true });
        return () => {
            observer.disconnect();
            window.removeEventListener('scroll', updateSidebarTop);
        };
    }, [headerExpanded]);

    useEffect(() => {
        updateNavScrollControls();
        const el = navScrollRef.current;
        if (!el) return;

        el.addEventListener('scroll', updateNavScrollControls, { passive: true });
        window.addEventListener('resize', updateNavScrollControls);

        return () => {
            el.removeEventListener('scroll', updateNavScrollControls);
            window.removeEventListener('resize', updateNavScrollControls);
        };
    }, [updateNavScrollControls, headerExpanded, view]);

    // Profile State
    const [showProfile, setShowProfile] = useState(false);
    const [profileData, setProfileData] = useState([]);
    const [isProfileLoading, setIsProfileLoading] = useState(false);
    const [profileLoadedUser, setProfileLoadedUser] = useState('');
    const [profileLoadedAt, setProfileLoadedAt] = useState(0);

    // Persistence for Filters
    useEffect(() => {
        const savedUni = localStorage.getItem('examApp_selectedUniversity');
        const savedDir = localStorage.getItem('examApp_selectedDirection');
        if (savedUni) setSelectedUniversity(savedUni);
        if (savedDir) setSelectedDirection(savedDir);
        setIsFiltersInitialized(true);
    }, []);

    useEffect(() => {
        if (!isFiltersInitialized) return;
        localStorage.setItem('examApp_selectedUniversity', selectedUniversity);
        localStorage.setItem('examApp_selectedDirection', selectedDirection);
    }, [selectedUniversity, selectedDirection, isFiltersInitialized]);

    // Chat Functions
    const fetchChatMessages = useCallback(async () => {
        try {
            const params = new URLSearchParams();
            if (chatMode === 'dm' && chatDmPartner) {
                params.set('type', 'dm');
                params.set('user', userName);
                params.set('partner', chatDmPartner);
            } else {
                params.set('type', 'public');
            }
            const res = await fetch(`/api/chat?${params}`);
            if (res.ok) {
                const data = await res.json();
                setChatMessages(data);
            }
        } catch (e) {
            console.error('Chat fetch error', e);
        }
    }, [chatMode, chatDmPartner, userName]);

    const sendChatMessage = async () => {
        if (!chatInput.trim() || !userName || chatBlockInfo?.isBlocked || chatCooldown > 0) return;

        // Client-side cooldown: start immediately on send (server also validates)
        setChatCooldown(3);
        if (chatCooldownRef.current) clearInterval(chatCooldownRef.current);
        chatCooldownRef.current = setInterval(() => {
            setChatCooldown(prev => {
                if (prev <= 1) {
                    if (chatCooldownRef.current) { clearInterval(chatCooldownRef.current); chatCooldownRef.current = null; }
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        try {
            const body = {
                sender: userName,
                message: chatInput.trim(),
                type: chatMode,
                recipient: chatMode === 'dm' ? chatDmPartner : 'all',
            };
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                setChatInput('');
                setChatBlockInfo(null);
                fetchChatMessages();
            } else {
                let data = null;
                try {
                    data = await res.json();
                } catch {
                    data = null;
                }

                if (data?.cooldown) {
                    const remaining = Math.ceil((data.remainingMs || 3000) / 1000);
                    setChatCooldown(remaining);
                    if (chatCooldownRef.current) clearInterval(chatCooldownRef.current);
                    chatCooldownRef.current = setInterval(() => {
                        setChatCooldown(prev => {
                            if (prev <= 1) {
                                if (chatCooldownRef.current) { clearInterval(chatCooldownRef.current); chatCooldownRef.current = null; }
                                return 0;
                            }
                            return prev - 1;
                        });
                    }, 1000);
                } else if (data?.duplicateBan) {
                    const remaining = Math.ceil((data.remainingBanMs || 60000) / 1000);
                    setChatCooldown(remaining);
                    if (chatCooldownRef.current) clearInterval(chatCooldownRef.current);
                    chatCooldownRef.current = setInterval(() => {
                        setChatCooldown(prev => {
                            if (prev <= 1) {
                                if (chatCooldownRef.current) { clearInterval(chatCooldownRef.current); chatCooldownRef.current = null; }
                                return 0;
                            }
                            return prev - 1;
                        });
                    }, 1000);
                    addToast('Stop spamming!', 'Same message repeated too many times', 'error');
                } else if (data?.muted) {
                    addToast('Blocked content', 'Your message contains blocked content', 'error');
                } else if (res.status === 403) {
                    setChatBlockInfo({
                        isBlocked: true,
                        reason: data?.reason || data?.error || 'Blocked by admin',
                    });
                } else if (data?.error) {
                    addToast('Error', data.error, 'error');
                }
            }
        } catch (e) {
            console.error('Chat send error', e);
        }
    };


    // Chat polling
    useEffect(() => {
        if (view === 'list') {
            fetchChatMessages();
            const pollMs = isLowPerformance ? 12000 : isMediumPerformance ? 8000 : 5000;
            chatPollRef.current = setInterval(fetchChatMessages, pollMs);
        }
        return () => {
            if (chatPollRef.current) clearInterval(chatPollRef.current);
        };
    }, [view, fetchChatMessages, isLowPerformance, isMediumPerformance]);

    // Scroll chat to bottom on new messages (only if chat is visible in viewport)
    useEffect(() => {
        if (chatEndRef.current) {
            const chatContainer = chatEndRef.current.closest?.('[data-chat-container]');
            if (chatContainer) {
                const rect = chatContainer.getBoundingClientRect();
                const isVisible = rect.top < window.innerHeight && rect.bottom > 0;
                if (isVisible) {
                    chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        }
    }, [chatMessages]);

    // Profile: fetch user history from leaderboard
    const fetchProfileData = useCallback(async (force = false) => {
        const hasFreshCache =
            profileLoadedUser === userName &&
            Date.now() - profileLoadedAt < PROFILE_CACHE_TTL_MS;

        if (!force && hasFreshCache) {
            return;
        }

        setIsProfileLoading(true);
        try {
            const res = await fetch(`/api/leaderboard?period=all&limit=500`);
            if (res.ok) {
                const json = await res.json();
                const data = json.data || json;
                const userEntries = (Array.isArray(data) ? data : []).filter(e => e.name === userName);
                // Group by testName and compute best score percentage
                const grouped: Record<string, any> = {};
                userEntries.forEach(e => {
                    const key = e.category ? `${e.category} - ${e.testName}` : (e.testName || 'Unknown');
                    const pct = e.total > 0 ? Math.round((e.score / e.total) * 100) : 0;
                    if (!grouped[key] || grouped[key] < pct) {
                        grouped[key] = pct;
                    }
                });
                const profileArr = Object.entries(grouped).map(([name, pct]) => ({ name, pct }));
                setProfileData(profileArr);
                setProfileLoadedUser(userName);
                setProfileLoadedAt(Date.now());
            }
        } catch (e) {
            console.error('Profile fetch error', e);
        } finally {
            setIsProfileLoading(false);
        }
    }, [userName, profileLoadedUser, profileLoadedAt]);

    // Search State
    const [searchQuery, setSearchQuery] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);

    // Fuzzy matching helper
    const fuzzyMatch = useCallback((text, query) => {
        if (!text || !query) return false;
        text = text.toString().toLowerCase();
        query = query.toString().toLowerCase();
        
        // Exact substring match (high priority)
        if (text.includes(query)) return true;
        
        // Acronym / Subsequence match (e.g. "dsa" -> "data structures algorithm")
        let t = 0, q = 0;
        while (t < text.length && q < query.length) {
            if (text[t] === query[q]) q++;
            t++;
        }
        return q === query.length;
    }, []);

    const filteredDefaultTests = useMemo(() => {
        let list = tests.defaultTests || [];

        // Filter by University
        if (selectedUniversity && selectedUniversity !== 'All') {
            list = list.filter(test => test.university === selectedUniversity);
        }

        // Filter by Direction
        if (selectedDirection && selectedDirection !== 'All') {
            list = list.filter(test => test.direction === selectedDirection);
        }

        let filteredList = list;
        if (searchQuery) {
            filteredList = list.filter(test => {
                const name = test.name || '';
                // Search in Name AND Folder/Category
                const category = test.category || test.folder || 'General';
                return fuzzyMatch(name, searchQuery) || fuzzyMatch(category, searchQuery) || fuzzyMatch(category + ' - ' + name, searchQuery);
            });
        }

        return [...filteredList].sort((a, b) => {
            if (testSortOrder === 'name-asc') return (a.name || '').localeCompare(b.name || '');
            if (testSortOrder === 'name-desc') return (b.name || '').localeCompare(a.name || '');
            if (testSortOrder === 'created-desc') {
                const timeA = new Date(a.createdAt || 0).getTime();
                const timeB = new Date(b.createdAt || 0).getTime();
                return timeB - timeA;
            }
            if (testSortOrder === 'updated-desc') {
                const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
                const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
                return timeB - timeA;
            }
            return 0;
        });
    }, [tests.defaultTests, searchQuery, fuzzyMatch, selectedUniversity, selectedDirection, testSortOrder]);

    const filteredUploadedTests = useMemo(() => {
        let list = tests.uploadedTests || [];

         // Filter by University
         if (selectedUniversity && selectedUniversity !== 'All') {
             list = list.filter(test => test.university === selectedUniversity);
         }

        // Filter by Direction
        if (selectedDirection && selectedDirection !== 'All') {
            list = list.filter(test => test.direction === selectedDirection);
        }

        let filteredList = list;
        if (searchQuery) {
            filteredList = list.filter(test => {
                const name = test.name || '';
                const category = test.category || test.folder || 'General';
                return fuzzyMatch(name, searchQuery) || fuzzyMatch(category, searchQuery) || fuzzyMatch(category + ' - ' + name, searchQuery);
            });
        }

        return [...filteredList].sort((a, b) => {
            if (testSortOrder === 'name-asc') return (a.name || '').localeCompare(b.name || '');
            if (testSortOrder === 'name-desc') return (b.name || '').localeCompare(a.name || '');
            if (testSortOrder === 'created-desc') {
                const timeA = new Date(a.createdAt || 0).getTime();
                const timeB = new Date(b.createdAt || 0).getTime();
                return timeB - timeA;
            }
            if (testSortOrder === 'updated-desc') {
                const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
                const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
                return timeB - timeA;
            }
            return 0;
        });
    }, [tests.uploadedTests, searchQuery, fuzzyMatch, selectedUniversity, selectedDirection, testSortOrder]);

    // Directions based on University
    const availableDirections = useMemo(() => {
        if (!selectedUniversity || selectedUniversity === 'All') return [];
        
        // 1. Try to use structure from Backend
        if (universityStructure && universityStructure[selectedUniversity]) {
             const dirs = universityStructure[selectedUniversity];
             return ['All', ...dirs.sort()];
        }

        // 2. Fallback
        const allTests = [...(tests.defaultTests || []), ...(tests.uploadedTests || [])];
        const uniTests = allTests.filter(t => t.university === selectedUniversity);
        
        const directions = new Set(uniTests.map(t => t.direction || 'General'));
        const arr = Array.from(directions).filter(d => d);
        return ['All', ...arr.sort()];
    }, [tests, selectedUniversity, universityStructure]);

    // Active Folders Validation for Display
    const activeDisplayFolders = useMemo(() => {
        let baseFolders = folders;
        
        // If specific University selected, limit folders to its structure
        if (selectedUniversity !== 'All' && universityStructure[selectedUniversity]) {
            // We want to show SUBJECTS, not Directions as categories.
            // But wait, the categories ARE the folders. 
            // In the hierarchy: University -> Direction -> Subject
            // The Subject is what contains the tests.
            // The Direction is a grouping of Subjects.

            // The 'folders' array currently contains ALL folder names (Directions AND Subjects if flat, or mixed).
            // Actually, in the backend route.js:
            // "folders.add(category)" where category is the LAST folder in the stack.
            // If structure is tests/TTPU/SE/MobileApps, folderStack is [TTPU, SE, MobileApps]. Category is MobileApps.
            // But if structure is tests/TTPU/BM (and BM has json), Category is BM.

            // The issue is that SE and BM are appearing as categories.
            // This implies that either:
            // 1. There are tests DIRECTLY inside SE/BM folders.
            // 2. OR the 'folders' set includes intermediate folders mistakenly.

            // In route.js, I set category = folderStack[folderStack.length - 1].
            // If we have tests/TTPU/SE/MobileApps/test.json -> Category = MobileApps.
            // If we have tests/TTPU/SE/test.json -> Category = SE. 

            // User says "BM and SE shouldn't be visible". 
            // This means he treats them PURELY as Directions, not as Subjects containing tests.
            // BUT, the `activeDisplayFolders` logic was returning `universityStructure[selectedUniversity]`.
            // In route.js: `universityStructure[uniName].push(dirName)`. 
            // So for TTPU, it returns ['SE', 'BM'].
            // These are DIRECTIONS. We shouldn't use them as Categories for the list unless the category IS the direction (mixed depth).

            // However, the user wants: University -> Direction -> Subject.
            // The List view shows SUBJECTS (Categories).
            
            // If I select TTPU -> SE:
            // I should see Subjects INSIDE SE.
            
            // Correct logic:
            // 1. Get all tests filtered by current Uni & Direction.
            // 2. Extract their Categories.
            // 3. Use THOSE categories to render the list.
            
            // We don't really need `activeDisplayFolders` from structure for the MAIN list rendering, 
            // we should rely on the tests' categories.
            // BUT, for "Empty State" (showing folders that have no tests yet), we need to know what those folders are.

            // If the user wants to see "Mobile Apps" folder, that is a Subject. 
            // "SE" is a Direction. 
            // The "Buttons" at the top select the Direction.
            
            // If TTPU is selected, structure returns ['SE', 'BM']. These are Directions.
            // If I select "SE", I want to see folders INSIDE "SE".
            
            // Current route.js `universityStructure` only goes 1 level deep (University -> Directions). 
            // It doesn't track Subjects inside Directions explicitly for empty folders.
            
            // If the user wants empty "Subject" folders to appear, we need to track them.
            // Currently route.js:
            // if folderStack.length === 1 (inside Uni), we add to structure as Direction.
            // We presumably need to track Subjects too if we want to show empty subjects.
            
            // BUT, for the specific issue "BM/SE showing as subjects":
            // This is happening because `activeDisplayFolders` is returning `universityStructure[selectedUniversity]` which are Directions.
            // And then the page maps over these Directions and tries to find tests where `test.category === Direction`.
            // If no tests match, it shows "No tests available in this subject".
            // That's why SE and BM appear as empty subjects.
            
            // FIX: The list of "Categories" to display should be derived from:
            // 1. Actual tests present (their categories).
            // 2. PLUS any empty "Subject" folders (if we knew them).
            
            // Since we don't strictly list empty SUBJECT folders in the `universityStructure` (we only list Directions),
            // we should probably NOT use `universityStructure` to drive the main list categories DIRECTLY if those are Directions.

            // We should filter `folders` (which contains the actual bottom-level categories/subjects of found tests)
            // But what about empty subjects?
            
            // Let's rely on `filteredDefaultTests` to drive the categories for now, 
            // AND if we want to support empty subjects, we need the backend to tell us about them.
            
            // Logic change: Use filtered tests to determine categories.
            // `activeDisplayFolders` was intended to support empty folders, but it's using Directions as Folders.
            
            // If we revert to using categories from tests, "BM" and "SE" will disappear (unless they actually have tests).
            // BUT we lose the "Empty Folder" feature for Subjects that have no tests.
            
            // For now, to fix the visual bug:
            const categoriesFromTests = new Set(filteredDefaultTests.map(t => t.category));
            return Array.from(categoriesFromTests);
        }

        // Default behavior (All/General)
        return folders;
    }, [folders, selectedUniversity, selectedDirection, universityStructure, filteredDefaultTests]);



    const searchSuggestions = useMemo(() => {
        if (!searchQuery) return [];
        const allTests = [...(tests.defaultTests || []), ...(tests.uploadedTests || [])];
        
        // 1. Collect all matching Test Names
        const matchedTests = allTests
            .filter(test => fuzzyMatch(test.name, searchQuery))
            .map(test => test.name);

        // 2. Collect all matching Folders
        const matchedFolders = allTests
            .map(test => test.category || test.folder || 'General')
            .filter(cat => fuzzyMatch(cat, searchQuery));

        // Combine and Deduplicate
        const uniqueSuggestions = [...new Set([...matchedFolders, ...matchedTests])];
        
        // Sort: Exact matches first, then shorter strings
        return uniqueSuggestions.sort((a, b) => {
             const aExact = a.toLowerCase().startsWith(searchQuery.toLowerCase());
             const bExact = b.toLowerCase().startsWith(searchQuery.toLowerCase());
             if (aExact && !bExact) return -1;
             if (!aExact && bExact) return 1;
             return a.length - b.length;
        }).slice(0, 6);
    }, [tests, searchQuery, fuzzyMatch]);

    // Premium / Unlock State
    const [unlockedTests, setUnlockedTests] = useState(new Set());
    const [allPremiumUnlocked, setAllPremiumUnlocked] = useState(false); // Master key unlock
    const [showKeyModal, setShowKeyModal] = useState(false);
    const [keyInput, setKeyInput] = useState('');
    const [targetTestForUnlock, setTargetTestForUnlock] = useState(null);
    const [targetTestForPassword, setTargetTestForPassword] = useState(null);
    const [testPasswordInput, setTestPasswordInput] = useState('');
    const [testPasswordError, setTestPasswordError] = useState('');
    const [keyError, setKeyError] = useState('');
    const [showPaymentOptions, setShowPaymentOptions] = useState(false);

    // Toast State
    const [toasts, setToasts] = useState([]);

    // Sound (shared volume from Settings)
    const startAudioRef = useRef(null);

    const addToast = (title, message = '', type = 'success') => {
        const id = Date.now();
        setToasts(prev => [...prev, { id, title, message, type }]);
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 3000);
    };

    const checkCameraAvailability = useCallback(async () => {
        if (typeof window === 'undefined') return false;
        if (!navigator?.mediaDevices?.enumerateDevices) {
            setHasVideoInput(false);
            setCameraCheckDone(true);
            return false;
        }

        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const hasCamera = devices.some((d) => d.kind === 'videoinput');
            setHasVideoInput(hasCamera);
            setCameraCheckDone(true);
            return hasCamera;
        } catch (error) {
            console.error('Camera availability check failed:', error);
            // If browser blocks enumeration, don't hard-block difficulty selection.
            setHasVideoInput(true);
            setCameraCheckDone(true);
            return true;
        }
    }, []);

    const verifyCameraPermission = useCallback(async () => {
        if (typeof window === 'undefined' || !navigator?.mediaDevices?.getUserMedia) return false;

        const isMobileDevice = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
        const constraintsQueue = isMobileDevice
            ? [
                { video: { facingMode: { exact: 'user' }, width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                { video: true, audio: false },
            ]
            : [
                { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                { video: true, audio: false },
            ];

        for (const constraints of constraintsQueue) {
            try {
                const stream = await navigator.mediaDevices.getUserMedia(constraints);
                stream.getTracks().forEach((t) => t.stop());
                setCameraPermissionDenied(false);
                return true;
            } catch (error) {
                const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
                if (denied) {
                    setCameraPermissionDenied(true);
                    return false;
                }
            }
        }

        return false;
    }, []);

    const removeToast = (id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    };

    // Init start sound
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (startAudioRef.current) return;
        
        createSafeAudio('start').then(audio => {
            if (audio) {
                try {
                    audio.preload = 'auto';
                    audio.volume = Math.max(0, Math.min(1, soundVolume));
                    startAudioRef.current = audio;
                } catch { }
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Keep start sound volume in sync
    useEffect(() => {
        const audio = startAudioRef.current;
        if (!audio) return;
        audio.volume = Math.max(0, Math.min(1, soundVolume));
    }, [soundVolume]);

    const playStartSound = async () => {
        const audio = startAudioRef.current;
        if (!audio) return;
        try {
            audio.currentTime = 0;
            await audio.play();
        } catch {
            // Ignore autoplay blocks; start is usually a user click anyway
        }
    };

    useEffect(() => {
        return () => {
            if (chatCooldownRef.current) {
                clearInterval(chatCooldownRef.current);
                chatCooldownRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!showDifficultyModal) return;
        setCameraPermissionDenied(false);
        checkCameraAvailability();
    }, [showDifficultyModal, checkCameraAvailability]);

    // Cheats / Promo Codes
    const [promoInput, setPromoInput] = useState('');
    const [activatedCheats, setActivatedCheats] = useState([]);
    const [isCheatsLoaded, setIsCheatsLoaded] = useState(false);

    // Spinner State
    const [showSpinner, setShowSpinner] = useState(false);
    const [canSpinToday, setCanSpinToday] = useState(false);
    const [spinLoading, setSpinLoading] = useState(false);

    // Invite State
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [showInviteRegisterModal, setShowInviteRegisterModal] = useState(false);
    const [pendingInviteCode, setPendingInviteCode] = useState('');
    const [showCollectStarsModal, setShowCollectStarsModal] = useState(false);

    // Auto-show collect stars modal when user has name and pending invite
    useEffect(() => {
        if (isNameSet && pendingInviteCode && !showCollectStarsModal) {
            setShowCollectStarsModal(true);
        }
    }, [isNameSet, pendingInviteCode, showCollectStarsModal]);

    // New States for Stars and Achievements
    const [userStars, setUserStars] = useState(0);
    const [unlockedLeagues, setUnlockedLeagues] = useState([]); // Array of strings: ['Legendary', 'Mythic', etc.]
    const [boostInfo, setBoostInfo] = useState<any>({ active: false, total: 1, details: [] });

    // Sync spectating user with realtime data
    useEffect(() => {
        if (spectatingUser) {
            const updatedUser = globalActiveUsers.find(u => u.userId === spectatingUser.userId);
            if (updatedUser) {
                setSpectatingUser(updatedUser);
            }
        }
    }, [globalActiveUsers]); // Update whenever global list updates

    useEffect(() => {
        if (!spectatingUser?.testId) return;

        const rawTestId = String(spectatingUser.testId);
        const normalizedTestId = rawTestId.replace(/_(en|uz)$/, '');

        if (spectatorContentByTestId[rawTestId] || spectatorContentByTestId[normalizedTestId]) {
            return;
        }

        let cancelled = false;
        setSpectatorContentLoading(true);

        fetch(`/api/tests/content?id=${encodeURIComponent(normalizedTestId)}&sessionId=${encodeURIComponent(sessionId)}`)
            .then((res) => {
                if (!res.ok) throw new Error('Failed to load spectator content');
                return res.json();
            })
            .then((data) => {
                if (cancelled || !data?.content) return;
                setSpectatorContentByTestId((prev) => ({
                    ...prev,
                    [normalizedTestId]: data.content,
                    [rawTestId]: data.content,
                }));
            })
            .catch(() => { })
            .finally(() => {
                if (!cancelled) setSpectatorContentLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [spectatingUser, spectatorContentByTestId]);

    // Upload State
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [uploadFolder, setUploadFolder] = useState('');
    const [uploadMode, setUploadMode] = useState('manual'); // 'manual' | 'file' | 'text'
    const [uploadModeDirection, setUploadModeDirection] = useState(1);
    const [lectureText, setLectureText] = useState('');
    const [lectureFile, setLectureFile] = useState(null);
    const lectureFileInputRef = useRef(null);
    const [testName, setTestName] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [jsonError, setJsonError] = useState(null);
    const [isPrivateUpload, setIsPrivateUpload] = useState(false);
    const [uploadPassword, setUploadPassword] = useState('');
    const [jsonUploadMethod, setJsonUploadMethod] = useState('file'); // 'file' | 'paste'
    const [jsonPasteContent, setJsonPasteContent] = useState('');
    const [showJsonGuideModal, setShowJsonGuideModal] = useState(false);

    // Upload feature flag (server-driven via GET /api/tests)
    const [testUploadMode, setTestUploadMode] = useState('off');
    const testUploadsEnabled = testUploadMode !== 'off';
    const isGodmode = activatedCheats.includes('godmode');
    const hasAdminRights = isGodmode || activatedCheats.includes('sudo_access');
    const canUploadTests = testUploadsEnabled || isGodmode || hasAdminRights;

    const handleUploadModeChange = useCallback((nextMode) => {
        if (nextMode === uploadMode) return;
        const modeOrder = { manual: 0, file: 1, text: 2 };
        const direction = modeOrder[nextMode] > modeOrder[uploadMode] ? 1 : -1;
        setUploadModeDirection(direction);
        setUploadMode(nextMode);
    }, [uploadMode]);

    // Persistent state for resuming tests
    const [savedProgress, setSavedProgress] = useState({});
    
    // Demo Button Visibility State
    const [showDemoButton, setShowDemoButton] = useState(false);

    useEffect(() => {
        // --- VERSION CONTROL & RESET ---
        // Change this string to force a wipe for all users on next visit
        const CURRENT_VERSION = 'v1.1-reset'; 
        const savedVersion = localStorage.getItem('examApp_version');
        
        if (savedVersion !== CURRENT_VERSION) {
            console.log("New version detected. Clearing old data.");
            
            // Wipe everything to start fresh
            localStorage.clear(); 
            
            // Set the new version immediately
            localStorage.setItem('examApp_version', CURRENT_VERSION);

            // Reload to ensure state is clean (optional but safer)
            window.location.reload();
            return;
        }

        // 0. Initialize User ID
        let currentUserId = localStorage.getItem('examApp_userId');
        if (!currentUserId) {
            currentUserId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('examApp_userId', currentUserId);
        }
        setUserId(currentUserId);

        // Track First Visit for Demo Button (Limit to 3 days validity)
        let firstVisit = localStorage.getItem('examApp_firstVisit');
        if (!firstVisit) {
            firstVisit = Date.now().toString();
            localStorage.setItem('examApp_firstVisit', firstVisit);
            // Give 100 bonus stars on first visit - server will handle via API
            setUserStars(100);
        }
        
        // Check functionality: Hides button 3 days after first visit
        const msSinceVisit = Date.now() - parseInt(firstVisit, 10);
        const daysSinceVisit = msSinceVisit / (1000 * 60 * 60 * 24);
        
        // TEMPORARY ACTION: Force expiration on Jan 23, 2026
        const expirationDate = new Date('2026-01-23T23:59:59').getTime();
        const now = Date.now();
        const isExpiredByDate = now > expirationDate;

        if (daysSinceVisit <= 3 && !isExpiredByDate) {
            setShowDemoButton(true);
        }

        // Load Activated Cheats
        const storedCheats = localStorage.getItem('examApp_activatedCheats');
        if (storedCheats) {
            try {
                const parsedCheats = JSON.parse(storedCheats);
                setActivatedCheats(sanitizeActivatedCheats(parsedCheats));
            } catch (e) { }
        }
        setIsCheatsLoaded(true);

        // 1. Load persisted user name FIRST
        const storedName = localStorage.getItem('examApp_userName');
        if (storedName) {
            setUserName(storedName);
            setNameInput(storedName);
            setIsNameSet(true);
        } else {
            // Check for invite code in URL if no stored name
            const params = new URLSearchParams(window.location.search);
            const inviteFromUrl = params.get('invite');
            if (inviteFromUrl) {
                setPendingInviteCode(inviteFromUrl.toUpperCase().trim());
            }
        }

        // 2. Load persisted progress
        const storedProgress = localStorage.getItem('examApp_progress');
        if (storedProgress) {
            try {
                setSavedProgress(JSON.parse(storedProgress));
            } catch (e) { console.error("Failed to parse progress", e); }
        }

        // Stars now loaded from server-side API after userName is set

        const storedLeagues = localStorage.getItem('examApp_unlockedLeagues');
        if (storedLeagues) {
            try {
                const parsed = JSON.parse(storedLeagues);
                if (Array.isArray(parsed)) setUnlockedLeagues(parsed);
            } catch (e) { }
        }

        // Load Premium Unlocks
        const storedPremiumUnlocks = localStorage.getItem('examApp_premiumUnlocks');

        // Check for master key (all premium unlocked)
        const storedMasterUnlock = localStorage.getItem('examApp_allPremiumUnlocked');
        if (storedMasterUnlock) {
            try {
                const masterData = JSON.parse(storedMasterUnlock);
                const now = Date.now();
                if (masterData.expiry > now) {
                    setAllPremiumUnlocked(true);
                } else {
                    localStorage.removeItem('examApp_allPremiumUnlocked');
                }
            } catch (e) {
                console.error("Failed to parse master unlock", e);
            }
        }

        if (storedPremiumUnlocks) {
            try {
                const parsedUnlocks = JSON.parse(storedPremiumUnlocks);
                const now = Date.now();
                const validUnlocks = new Set();

                Object.keys(parsedUnlocks).forEach(testId => {
                    // Check if subscription is still valid
                    if (parsedUnlocks[testId] > now) {
                        validUnlocks.add(testId);
                    }
                });

                if (validUnlocks.size > 0) {
                    setUnlockedTests(validUnlocks);
                }
            } catch (e) {
                console.error("Failed to parse premium unlocks", e);
            }
        }

        // Load stars and spin status from server
        const fetchStarsFromServer = async () => {
            if (!storedName) return;
            try {
                const res = await fetch(`/api/stars?name=${encodeURIComponent(storedName)}`);
                const data = await res.json();
                if (data.success) {
                    setUserStars(data.stars);
                    setCanSpinToday(data.canSpinToday);
                }
            } catch {}
        };
        fetchStarsFromServer();

        const updateBoosts = () => {
            const multEnd = parseInt(localStorage.getItem('examApp_multiplierEnd') || '0');
            const multVal = parseInt(localStorage.getItem('examApp_multiplierVal') || '1');

            const now = Date.now();

            const details = [];
            let total = 1;

            // Time Boost
            if (now < multEnd) {
                const leftMs = multEnd - now;
                const hours = Math.floor(leftMs / 3600000);
                const mins = Math.ceil((leftMs % 3600000) / 60000);
                const timeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

                total = Math.max(total, multVal);
                details.push({
                    type: 'time',
                    source: `Time Boost (x${multVal})`,
                    remaining: `${timeStr} remaining`,
                    val: multVal,
                    color: 'text-purple-500'
                });
            }

            // Rank Boost
            if (unlockedLeagues.includes('Mythic')) {
                total = Math.max(total, 3);
                details.push({
                    type: 'rank',
                    source: 'Mythic Status',
                    remaining: 'Permanent x3',
                    val: 3,
                    color: 'text-red-600'
                });
            } else if (unlockedLeagues.includes('Legendary')) {
                total = Math.max(total, 2);
                details.push({
                    type: 'rank',
                    source: 'Legendary Status',
                    remaining: 'Permanent x2',
                    val: 2,
                    color: 'text-amber-500'
                });
            }

            setBoostInfo({
                multiplier: total,
                activeBoosts: details,
                active: details.length > 0
            });

        };

        // Load stars from server (already done above if storedName exists)
        updateBoosts(); // Initial check

        // 3. Fetch initial data
        // fetchTests is now handled by its own useEffect to safely handle cheat loading
        fetchLeaderboard();
        fetchGlobalActiveUsers();

        // Restore cached GPS coordinates (if user previously granted)
        try {
            const cachedGps = localStorage.getItem('examApp_gpsCoords');
            if (cachedGps) {
                const parsed = JSON.parse(cachedGps);
                setGpsCoords(parsed);
            }
        } catch { }

        // Warn about legendary/mythic bonuses
        if (storedLeagues) {
            try {
                const leagues = JSON.parse(storedLeagues);
                if (leagues.includes('Mythic')) {
                    // Optional: Show toast "Welcome back Mythic Player!"
                }
            } catch (e) { }
        }

        // Fetch country via internal API only (server-side provider calls stay on backend).
        const loadCountry = async () => {
            try {
                const internal = await fetch('/api/country');
                if (internal.ok) {
                    const data = await internal.json();
                    if (data?.country_code) {
                        setUserCountry(data.country_code);
                        localStorage.setItem('examApp_userCountry', data.country_code);
                        return;
                    }
                }
            } catch {
                // Silent fallback to cached country below.
            }

            const storedCountry = localStorage.getItem('examApp_userCountry');
            if (storedCountry) setUserCountry(storedCountry);
        };

        loadCountry();

        // GPS: bir marta ruxsat so'raymiz (agar rozi bo'lmasa, Cloudflare/IP lokatsiyasi ishlatiladi)
        if (typeof window !== 'undefined' && 'geolocation' in navigator && !gpsAskedRef.current) {
            gpsAskedRef.current = true;
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    setGpsCoords({
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracy: pos.coords.accuracy,
                    });
                    localStorage.setItem('examApp_gpsCoords', JSON.stringify({
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracy: pos.coords.accuracy,
                    }));
                },
                () => {
                    // GPS rad etildi yoki xatolik → Cloudflare/IP lokatsiyasi ishlatiladi
                    console.log('GPS rad etildi, IP lokatsiyasi ishlatiladi');
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                    maximumAge: 300000, // 5 daqiqa cache
                }
            );
        }

        // 4. Set up intervals
        const interval = setInterval(fetchGlobalActiveUsers, 5000);
        const boostInterval = setInterval(updateBoosts, 1000); // Update boost timer every second

        // 5. Send heartbeat for "Browsing" status if we have a username
        // Note: accessing userCountry here directly inside [] dependency effect won't work well 
        // because this effect runs ONCE on mount.
        // userCountry is null initially.
        // Instead of relying on closure for userCountry, we should use a ref or read from state in a separate effect that depends on userCountry.
        // However, the `heartbeatInterval` is convenient.
        // Better strategy: Let the separate effect below handle ALL heartbeats when in 'list' view.
        // And remove this one to avoid duplication?
        // The separate effect (lines ~280) handles 'list' view heartbeat.
        // This one (lines ~250) seems to be a general fallback or legacy? 
        // It runs every 10s regardless of view. If we are in 'test' view, TestRunner sends heartbeat.
        // If we are in 'list' view, the other effect sends it.
        // So this one might be redundant or causing conflict if it sends incorrect data (null country).
        // Let's REMOVE this duplicate heartbeat interval to clean up logic and rely on the reactive effect below.

        return () => {
            clearInterval(interval);
            clearInterval(boostInterval);
        };
    }, []);

    // Persist sound volume
    useEffect(() => {
        try {
            localStorage.setItem('examApp_soundVolume', String(soundVolume));
        } catch { }
    }, [soundVolume]);

    const isDevMode = process.env.NEXT_PUBLIC_DEV_MODE === 'true';
    const canSpin = isDevMode || canSpinToday;

    const handleSpinStart = async (type) => {
        if (!userName) return false;
        if (isDevMode) return true;
        try {
            const forceLucky = activatedCheats?.includes('haveluckyday') || activatedCheats?.includes('godmode');
            const res = await fetch('/api/stars/spin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: userName, type, forceLucky }),
            });
            const data = await res.json();
            if (data.success) {
                setUserStars(data.stars);
                setCanSpinToday(data.canSpinToday);
                return data.prize;
            }
            // Show error if server rejected the spin
            if (data.message) {
                addToast('Spin failed', data.message, 'error');
            }
            return false;
        } catch {
            addToast('Spin failed', 'Could not connect to server. Check your internet.', 'error');
            return false;
        }
    };

    const updateUserStars = async (amount) => {
        if (!userName) return;
        let multiplier = 1;
        const multEnd = parseInt(localStorage.getItem('examApp_multiplierEnd') || '0');
        if (Date.now() < multEnd) {
            const val = parseInt(localStorage.getItem('examApp_multiplierVal') || '1');
            multiplier = Math.max(multiplier, val);
        }
        if (unlockedLeagues.includes('Mythic')) multiplier = Math.max(multiplier, 3);
        else if (unlockedLeagues.includes('Legendary')) multiplier = Math.max(multiplier, 2);
        const earned = amount * multiplier;
        try {
            const res = await fetch('/api/stars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: userName, amount: earned, operation: 'add' }),
            });
            const data = await res.json();
            if (data.success) setUserStars(data.stars);
        } catch {}
    };

    const handleSpinReward = async (prize) => {
        if (prize.type === 'star') {
            // Stars already added by server in handleSpinStart, just sync state
            if (!userName) return;
            try {
                const res = await fetch(`/api/stars?name=${encodeURIComponent(userName)}`);
                const data = await res.json();
                if (data.success) setUserStars(data.stars);
            } catch {}
        } else if (prize.type === 'hint') {
            const currentExtra = parseInt(localStorage.getItem('examApp_extraHints') || '0', 10);
            localStorage.setItem('examApp_extraHints', (currentExtra + prize.amount).toString());
        } else if (prize.type === 'multiplier') {
            const endTime = Date.now() + prize.duration;
            localStorage.setItem('examApp_multiplierEnd', endTime.toString());
            localStorage.setItem('examApp_multiplierVal', prize.val.toString());
        }
    };

    const [starFloaters, setStarFloaters] = useState([]);

    const spendStars = async (amount) => {
        if (!userName || userStars < amount) return false;
        try {
            const res = await fetch('/api/stars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: userName, amount, operation: 'spend' }),
            });
            const data = await res.json();
            if (data.success) {
                setUserStars(data.stars);
                const id = Date.now();
                setStarFloaters(prev => [...prev, { id, text: `-${amount}` }]);
                setTimeout(() => {
                    setStarFloaters(prev => prev.filter(f => f.id !== id));
                }, 1000);
                return true;
            }
            return false;
        } catch { return false; }
    };

    const updateUserUnlocks = (newLeagueName) => {
        // Only track Legendary and Mythic
        if (!['Legendary', 'Mythic'].includes(newLeagueName)) return;

        if (!unlockedLeagues.includes(newLeagueName)) {
            const newLeagues = [...unlockedLeagues, newLeagueName];
            setUnlockedLeagues(newLeagues);
            localStorage.setItem('examApp_unlockedLeagues', JSON.stringify(newLeagues));
            // Maybe show a toast/confetti here?
            alert(`Congratulations! You unlocked the ${newLeagueName} Achievement!`);
        }
    };

    // Block screenshots during test
    useEffect(() => {
        if (view !== 'test') return;
        if (isGodmode) return;

        // Create Warning Overlay
        let warningEl = document.getElementById('anti-cheat-overlay');
        if (!warningEl) {
            warningEl = document.createElement('div');
            warningEl.id = 'anti-cheat-overlay';
            warningEl.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            background-color: #000;
            color: #fff;
            display: none;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            z-index: 2147483647;
            font-family: system-ui, -apple-system, sans-serif;
            text-align: center;
        `;
            warningEl.innerHTML = `
            <div style="font-size: 64px; margin-bottom: 20px;">⚠️</div>
            <h1 style="font-size: 32px; font-weight: bold; margin-bottom: 10px; color: #ef4444;">Warning: Focus Lost</h1>
            <p style="font-size: 18px; color: #fff;">External resources and extensions are prohibited.</p>
        `;
            document.body.appendChild(warningEl);
        }

        const showWarning = () => {
            if (warningEl) warningEl.style.display = 'flex';
        };

        const hideWarning = () => {
            if (warningEl) warningEl.style.display = 'none';
        };

        const getAppRoot = () => document.getElementById('app-root') || document.body;
        const applyProtectionMask = () => {
            const appRoot = getAppRoot();
            if (appRoot) appRoot.style.filter = 'blur(24px)';
            document.title = '⚠️ Return to test!';
            showWarning();
        };
        const removeProtectionMask = () => {
            const appRoot = getAppRoot();
            if (appRoot) appRoot.style.filter = 'none';
            document.title = 'Exam App';
            hideWarning();
        };
        const isFocusCompromised = () => {
            const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
            return document.hidden || !hasFocus;
        };

        const WARNING_HOLD_MS = 4500;
        let warningHideTimeout = null;
        let warningLockedUntil = 0;

        const holdWarning = (ms = WARNING_HOLD_MS) => {
            const now = Date.now();
            warningLockedUntil = Math.max(warningLockedUntil, now + ms);
            applyProtectionMask();
            if (warningHideTimeout) clearTimeout(warningHideTimeout);
            warningHideTimeout = setTimeout(() => {
                if (isFocusCompromised()) {
                    // Keep warning locked while user is outside the test window.
                    holdWarning(1200);
                    return;
                }
                const remaining = warningLockedUntil - Date.now();
                if (remaining > 0) {
                    holdWarning(remaining);
                    return;
                }
                warningLockedUntil = 0;
                removeProtectionMask();
            }, ms);
        };

        const handleKeyDown = (e) => {
            if (isGodmode) return;
            const isPrintScreen = e.key === 'PrintScreen' || e.keyCode === 44;
            const isSnippingTool = (e.ctrlKey) && e.shiftKey && (e.key.toLowerCase() === 's');
            const isMeta = e.key === 'Meta';

            if (isPrintScreen || isSnippingTool || isMeta) {
                if (isPrintScreen || isSnippingTool) e.preventDefault();

                holdWarning();
                navigator.clipboard.writeText('').catch(() => { });
            }
        };

        const handleKeyUp = (e) => {
            if (isGodmode) return;
            if (e.key === 'PrintScreen' || e.keyCode === 44) {
                navigator.clipboard.writeText('').catch(() => { });
                // Re-enforce warning on keyup just in case
                holdWarning();
            }
        };

        // Also hide when window loses focus (e.g. switching to Snipping Tool overlay or Mobile App Switcher)
        const handleBlur = () => {
            if (isGodmode) return;
            holdWarning();
        };

        const handleFocus = () => {
            if (isGodmode) return;
            navigator.clipboard.writeText('').catch(() => { });

            if (isFocusCompromised()) {
                holdWarning(1200);
                return;
            }

            const remaining = warningLockedUntil - Date.now();
            if (remaining > 0) {
                holdWarning(remaining);
                return;
            }
            removeProtectionMask();
        };

        // Mobile: Handle page visibility change (browsers minimize/background)
        const handleVisibilityChange = () => {
            if (isGodmode) return;
            if (document.hidden) {
                holdWarning();
            } else {
                navigator.clipboard.writeText('').catch(() => { });

                if (isFocusCompromised()) {
                    holdWarning(1200);
                    return;
                }

                const remaining = warningLockedUntil - Date.now();
                if (remaining > 0) {
                    holdWarning(remaining);
                    return;
                }
                removeProtectionMask();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', handleBlur);
        window.addEventListener('focus', handleFocus);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('blur', handleBlur);
            window.removeEventListener('focus', handleFocus);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (warningEl) warningEl.remove();
            if (warningHideTimeout) clearTimeout(warningHideTimeout);
            const appRoot = getAppRoot();
            if (appRoot) appRoot.style.filter = 'none';
            document.title = 'Exam App';
        };
    }, [view, isGodmode]);

    const canCopyPaste = isGodmode || activatedCheats.includes('copy_paste_privilege') || activatedCheats.includes('no_copy_paste');
    const showCorrectAnswersInfo = isGodmode || activatedCheats.includes('show_correct') || activatedCheats.includes('correct_answers');

    // Separate effect for main page heartbeat
    useEffect(() => {
        // Send heartbeat for all views EXCEPT 'test' (because TestRunner handles 'in-test' status)
        // This ensures user stays "Online" even while in History/Upload/Review
        if (view !== 'test' && userId) {
            const getPresenceStatus = () => {
                if (typeof document === 'undefined') return 'browsing';
                const hasFocus = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
                return (document.hidden || !hasFocus) ? 'afk' : 'browsing';
            };

            const sendHeartbeat = () => {
                const hasRegisteredName = Boolean(isNameSet && userName && userName.trim());
                const status = hasRegisteredName ? getPresenceStatus() : 'registering';
                fetch('/api/active', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: userId,
                        sessionId,
                        name: hasRegisteredName ? userName : 'Registering...',
                        status,
                        device: getDeviceType(),
                        country: userCountry,
                        stars: userStars, // Send star count
                        theme: resolvedTheme,
                        gpsLat: gpsCoords?.lat || null,
                        gpsLng: gpsCoords?.lng || null,
                        gpsAccuracy: gpsCoords?.accuracy || null
                    })
                })
                    .then(() => {
                        // Immediately fetch updated users list to show "Me" faster
                        fetch('/api/active')
                            .then(res => res.json())
                            .then(data => {
                                setGlobalActiveUsers(data);
                                setIsUsersLoaded(true);
                            })
                            .catch(() => { });
                    })
                    .catch(e => console.error(e));
            };

            let interval = null;
            const restartInterval = () => {
                if (interval) clearInterval(interval);
                const status = getPresenceStatus();
                const ms = status === 'afk' ? 20000 : 10000;
                interval = setInterval(sendHeartbeat, ms);
            };

            const handlePresenceChange = () => {
                sendHeartbeat();
                restartInterval();
            };

            sendHeartbeat(); // Immediate
            restartInterval();

            document.addEventListener('visibilitychange', handlePresenceChange);
            window.addEventListener('focus', handlePresenceChange);
            window.addEventListener('blur', handlePresenceChange);

            // Cleanup on unmount/close
            const cleanup = () => {
                fetch(`/api/active?userId=${userId}&sessionId=${sessionId}`, {
                    method: 'DELETE',
                    keepalive: true
                });
            };
            window.addEventListener('beforeunload', cleanup);

            return () => {
                if (interval) clearInterval(interval);
                window.removeEventListener('beforeunload', cleanup);
                document.removeEventListener('visibilitychange', handlePresenceChange);
                window.removeEventListener('focus', handlePresenceChange);
                window.removeEventListener('blur', handlePresenceChange);
                // Optional: cleanup(); // Don't allow cleanup on component unmount (navigating within app), only on unload/close. 
                // Actually, component unmount happens on route change too.
                // If we navigate to "Test", we want to remove "Browsing" status.
                // But "Test" component will immediately establish "Taking Test" status.
                // So updating status is better than delete.
                // Let's rely on heartbeat overwrite for status change.
                // But for closing tab, we need DELETE.
            };
        }
    }, [view, isNameSet, userName, userId, userCountry, userStars, resolvedTheme, sessionId]); // Re-run when stars change too

    // Disable copy/paste/context menu and some keys when taking a test
    useEffect(() => {
        if (view === 'test') {
            let style = document.createElement('style');
            
            const handleGodmodeKeys = (e) => {
                // Force Copy on Ctrl+C
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
                    const selectedText = window.getSelection().toString();
                    if (selectedText) {
                        try {
                            navigator.clipboard.writeText(selectedText);
                        } catch (err) { }
                    }
                }
            };

            if (canCopyPaste) {
                window.addEventListener('keydown', handleGodmodeKeys);
            }

            const handleContextMenu = (e) => {
                if (canCopyPaste) return;
                e.preventDefault();
                return false;
            };

            const handleCopyPaste = (e) => {
                if (canCopyPaste) return;
                e.preventDefault();
                return false;
            };

            const handleKeyDown = (e) => {
                if (canCopyPaste) return;
                // Disable PrintScreen
                if (e.key === 'PrintScreen') {
                    navigator.clipboard.writeText('').catch(() => { }); // Clear clipboard (best effort)
                    alert('Screenshots are disabled during the test!');
                    e.preventDefault();
                }

                // Disable Ctrl+Shift+I, J, C (DevTools)
                if ((e.ctrlKey && e.shiftKey) && ['i', 'j', 'c'].includes(e.key.toLowerCase())) {
                    e.preventDefault();
                    alert('Developer tools are disabled!');
                    return false;
                }

                // Disable Ctrl+Shift+S (Some screenshot tools) or Win+Shift+S attempt (OS level, hard to block but we try)
                if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    alert('Screenshots are disabled!');
                    return false;
                }

                // Disable Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+S, Ctrl+P, Ctrl+U (view source), Ctrl+A
                if (
                    (e.ctrlKey || e.metaKey) &&
                    ['c', 'v', 'x', 's', 'p', 'u', 'a'].includes(e.key.toLowerCase())
                ) {
                    e.preventDefault();
                }

                // Prevent F12
                if (e.key === 'F12') {
                    e.preventDefault();
                }
            };

            // Anti-screenshot for mobile/blur approach
            const handleVisibilityChange = () => {
                if (isGodmode) return;
                if (document.hidden) {
                    // Determine if we should secure content (blur it)
                    const appRoot = document.getElementById('app-root') || document.body;
                    appRoot.style.filter = 'blur(20px)';
                    document.title = "⚠️ Return to test!";
                } else {
                    const appRoot = document.getElementById('app-root') || document.body;
                    appRoot.style.filter = 'none';
                    document.title = "Exam App";
                }
            };

            // Aggressive CSS injection to stop selection on mobile
            if (canCopyPaste) {
                 style.innerHTML = `
            body, #root, * {
                user-select: text !important;
                -webkit-user-select: text !important;
                -moz-user-select: text !important;
                -ms-user-select: text !important;
            }
            `;
                document.head.appendChild(style);
            } else {
                style.innerHTML = `
            body, #root, * {
                -webkit-touch-callout: none !important;
                -webkit-user-select: none !important;
                -khtml-user-select: none !important;
                -moz-user-select: none !important;
                -ms-user-select: none !important;
                user-select: none !important;
                -webkit-tap-highlight-color: transparent !important;
            }
            /* Hide content when printing */
            @media print {
                html, body {
                    display: none !important;
                }
            }
          `;
                document.head.appendChild(style);
            }

            document.addEventListener('contextmenu', handleContextMenu);
            document.addEventListener('copy', handleCopyPaste);
            document.addEventListener('cut', handleCopyPaste);
            document.addEventListener('paste', handleCopyPaste);
            document.addEventListener('keydown', handleKeyDown);
            document.addEventListener('selectstart', handleContextMenu); // Disable text selection
            document.addEventListener('visibilitychange', handleVisibilityChange);
            window.addEventListener('blur', handleVisibilityChange); // Also blur on window focus loss (snipping tool activation)
            window.addEventListener('focus', handleVisibilityChange);

            return () => {
                if (canCopyPaste) {
                    window.removeEventListener('keydown', handleGodmodeKeys);
                }
                if (style && style.parentNode) {
                    style.parentNode.removeChild(style);
                }
                document.removeEventListener('contextmenu', handleContextMenu);
                document.removeEventListener('copy', handleCopyPaste);
                document.removeEventListener('cut', handleCopyPaste);
                document.removeEventListener('paste', handleCopyPaste);
                document.removeEventListener('keydown', handleKeyDown);
                document.removeEventListener('selectstart', handleContextMenu);
                document.removeEventListener('visibilitychange', handleVisibilityChange);
                window.removeEventListener('blur', handleVisibilityChange);
                window.removeEventListener('focus', handleVisibilityChange);

                if (style && document.head.contains(style)) {
                    document.head.removeChild(style);
                }
                document.body.style.filter = 'none'; // Cleanup blur
                document.title = "Exam App"; // Reset title
            };
        }
    }, [view, isGodmode, canCopyPaste]);

    const fetchGlobalActiveUsers = async () => {
        // Only fetch active users if user has entered their name
        if (!isNameSet) return;
        try {
            const res = await fetch('/api/active');
            if (res.ok) {
                const data = await res.json();
                setGlobalActiveUsers(data);
                setIsUsersLoaded(true);
            }
        } catch (e) { console.error(e); }
    };

    const fetchTests = async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const showHidden = activatedCheats.includes('showhidden');
            const url = `/api/tests?showHidden=${showHidden}`;

            const res = await fetch(url);
            const data = await res.json();
            setTests(data);
            if (data.universityStructure) {
                setUniversityStructure(data.universityStructure);
                // Use keys from structure for University list to include empty ones
                const uniList = Object.keys(data.universityStructure);
                if (data.universities) {
                    // Merge with set to ensure Uploaded etc are included if not in structure
                    const unique = new Set([...uniList, ...data.universities]);
                    setUniversities(['All', ...Array.from(unique)]);
                } else {
                    setUniversities(['All', ...uniList]);
                }
            } else if (data.universities) {
                setUniversities(['All', ...data.universities]);
            }
            if (data.folders) {
                 // Sort folders: Move the upcoming exam to the top
                 let sortedFolders = [...data.folders];
                 try {
                     const now = new Date();
                     
                     // Parse all exams
                     const allExams = EXAM_SCHEDULE
                        .filter(e => !e.isHeader)
                        .map(e => {
                             const d = new Date(`${e.month} ${e.day}, 2026 ${e.time}`);
                             return { ...e, date: d, diff: d.getTime() - now.getTime() };
                        });

                     // 1. Current Active Exam (started < 3h ago)
                     const activeExam = allExams.find(e => e.diff <= 0 && e.diff > -10800000);
                     
                     // 2. Next Upcoming Exam (Future)
                     const nextExam = allExams
                        .filter(e => e.diff > 0)
                        .sort((a, b) => a.diff - b.diff)[0];

                     let targetExamName = null;
                     
                     // Prioritize Active Exam, then Next Exam
                     if (activeExam) {
                         targetExamName = activeExam.name;
                     } else if (nextExam) {
                         targetExamName = nextExam.name;
                     }

                     if (targetExamName) {
                         const matchIndex = sortedFolders.findIndex(f => 
                             f.toLowerCase().trim() === targetExamName.toLowerCase().trim()
                         );
                         
                         if (matchIndex > -1) {
                             const [folder] = sortedFolders.splice(matchIndex, 1);
                             sortedFolders.unshift(folder);
                         } else {
                             // Fallback: Try loose matching (e.g. ignoring special chars)
                             const looseIndex = sortedFolders.findIndex(f => 
                                 f.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === targetExamName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
                             );
                             if (looseIndex > -1) {
                                 const [folder] = sortedFolders.splice(looseIndex, 1);
                                 sortedFolders.unshift(folder);
                             }
                         }
                     }
                 } catch (err) {
                     console.error("Sorting error", err);
                 }
                 setFolders(sortedFolders);
            }
            if (data.uploadMode) setTestUploadMode(data.uploadMode);
        } catch (error) {
            console.error("Failed to fetch tests", error);
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        // Only fetch tests once cheats have been restored from localStorage (or confirmed empty)
        // This prevents a "flash" of missing hidden files if the user reloads with the cheat active
        if (isCheatsLoaded) {
            fetchTests();
        }
    }, [activatedCheats, isCheatsLoaded]);

    useEffect(() => {
        if (process.env.NODE_ENV === 'development' && isCheatsLoaded && isNameSet) {
            const interval = setInterval(() => {
                fetchTests(true);
            }, 1000);
            return () => clearInterval(interval);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCheatsLoaded, activatedCheats, isNameSet]);

    useEffect(() => {
        if (isCheatsLoaded) {
            localStorage.setItem('examApp_activatedCheats', JSON.stringify(activatedCheats));
        }
    }, [activatedCheats, isCheatsLoaded]);

    const [leaderboardPage, setLeaderboardPage] = useState(1);
    const [leaderboardLimit, setLeaderboardLimit] = useState(10);
    const [leaderboardTotal, setLeaderboardTotal] = useState(0);
    const [leaderboardLocation, setLeaderboardLocation] = useState('global'); // 'global', 'country', 'region'
    const [userLocation, setUserLocation] = useState(null);

    // Fetch user location
    useEffect(() => {
        fetch('/api/country')
            .then(res => res.json())
            .then(data => {
                if (data.country_code) {
                    setUserLocation(data);
                }
            })
            .catch(() => {
                // Silent: optional geo enrichment.
            });
    }, []);

    const fetchLeaderboard = async () => {
        if (!isNameSet) return;
        try {
            const showHiddenParams = activatedCheats.includes('showhidden') ? '&showHidden=true' : '';
            
            let locParams = '';
            if (leaderboardLocation === 'country' && userLocation?.country_code) {
                locParams = `&country=${userLocation.country_code}`;
            } else if (leaderboardLocation === 'region' && userLocation?.region) {
                locParams = `&region=${userLocation.region}`;
            }

            const res = await fetch(`/api/leaderboard?period=${filterPeriod}&page=${leaderboardPage}&limit=${leaderboardLimit}${showHiddenParams}${locParams}`);
            if (res.ok) {
                const json = await res.json();
                if (json.data) {
                    // Only update state if data actually changed to prevent layout shift
                    const newData = JSON.stringify(json.data);
                    const oldData = JSON.stringify(leaderboard);
                    if (newData !== oldData) {
                        setLeaderboard(json.data);
                    }
                    if (json.pagination.total !== leaderboardTotal) {
                        setLeaderboardTotal(json.pagination.total);
                    }
                } else {
                    // Fallback for old API response format if cached or error
                    const arr = Array.isArray(json) ? json : [];
                    if (JSON.stringify(arr) !== JSON.stringify(leaderboard)) {
                        setLeaderboard(arr);
                    }
                }
            }
        } catch (e) {
            console.error("Leaderboard fetch error", e);
        }
    };

    useEffect(() => {
        fetchLeaderboard();
        const pollMs = isLowPerformance ? 12000 : isMediumPerformance ? 8000 : 5000;
        const interval = setInterval(fetchLeaderboard, pollMs);
        return () => clearInterval(interval);
    }, [filterPeriod, leaderboardPage, leaderboardLimit, activatedCheats, leaderboardLocation, userLocation, isLowPerformance, isMediumPerformance]);

    const handlePromoSubmit = async (e) => {
        e.preventDefault();
        const code = promoInput.toLowerCase().trim();
        if(!code) return;

        try {
            const res = await fetch('/api/promo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            });
            const data = await res.json();

            if (data.success) {
                const action = data.action;
                // Certain modes are toggleable
                if ((action === 'godmode' || action === 'showhidden') && activatedCheats.includes(action)) {
                    setActivatedCheats(prev => prev.filter(c => c !== action));
                    addToast('Cheat Deactivated', `${action} mode disabled`, 'info');
                    setPromoInput('');
                    return;
                }

                if (!activatedCheats.includes(action)) {
                    setActivatedCheats(prev => [...prev, action]);
                    addToast('Cheat Activated!', `${action} mode enabled`, 'success');
                } else {
                    addToast('Already Active', `${action} is already running`, 'info');
                }
                setPromoInput('');
            } else {
                addToast('Invalid Code', data.message || 'That code does not exist', 'error');
            }
        } catch (err) {
            addToast('Error', 'Could not validate code', 'error');
        }
    };

    const handleNameSubmit = async (e) => {
        e.preventDefault();
        setNameError('');
        const trimmed = nameInput.trim().slice(0, 20);
        if (!/^[a-zA-Z][a-zA-Z0-9_ ]{1,19}$/.test(trimmed)) {
            setNameError('Name must start with a letter. Only letters, numbers, spaces and underscores (_) allowed. No special characters (@ / # $ % ^ & * etc.)');
            return;
        }
        if (trimmed) {
            setUserName(trimmed);
            localStorage.setItem('examApp_userName', trimmed);
            setIsNameSet(true);
            setShowSettings(false);
            try {
                const res = await fetch(`/api/stars?name=${encodeURIComponent(nameInput)}`);
                const data = await res.json();
                if (data.success) {
                    setUserStars(data.stars);
                    setCanSpinToday(data.canSpinToday);
                }
            } catch {}
        }
    };

    const requestProgressOtp = async (purpose) => {
        if (progressContactType === 'phone' && !progressPhone.trim()) {
            addToast('Phone required', 'Enter your phone number with country code.', 'error');
            return;
        }
        if (progressContactType === 'email' && !progressEmail.trim()) {
            addToast('Email required', 'Enter your email address.', 'error');
            return;
        }

        setProgressOtpLoading(true);
        setProgressOtpMessage('');
        setProgressOtpPurpose(purpose);
        setProgressOtp('');

        try {
            const progress = JSON.parse(localStorage.getItem('examApp_progress') || '{}');
            const body: Record<string, any> = {
                purpose,
                contactType: progressContactType,
                progress,
                userName,
                userId,
            };
            if (progressContactType === 'email') {
                body.email = progressEmail.trim();
            } else {
                body.phone = progressPhone;
            }
            const res = await fetch('/api/progress-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
                if (data.alreadyLinked) {
                    throw new Error(data.message);
                }
                throw new Error(data.message || 'Failed to send verification code');
            }

            setProgressOtpSent(true);
            const label = progressContactType === 'email' ? 'email' : 'phone';
            setProgressOtpMessage('6-digit verification code sent.');
            addToast('Code sent', `Check your ${label}.`, 'success');
        } catch (err) {
            setProgressOtpSent(false);
            setProgressOtpMessage(err.message || 'Failed to send verification code');
            const label = progressContactType === 'email' ? 'Email' : 'SMS';
            const isLinked = err.message?.includes('already linked');
            addToast(isLinked ? 'Already Linked' : `${label} Error`, err.message || 'Failed to send verification code', isLinked ? 'warning' : 'error');
        } finally {
            setProgressOtpLoading(false);
        }
    };

    const verifyProgressOtp = async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(progressOtp.trim())) {
            addToast('Invalid code', 'Enter the 6-digit code.', 'error');
            return;
        }

        setProgressOtpLoading(true);
        setProgressOtpMessage('');

        try {
            const body: Record<string, any> = {
                purpose: progressOtpPurpose,
                contactType: progressContactType,
                code: progressOtp,
            };
            if (progressContactType === 'email') {
                body.email = progressEmail.trim();
            } else {
                body.phone = progressPhone;
            }
            const res = await fetch('/api/progress-otp', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
                throw new Error(data.message || 'Verification failed');
            }

            if (progressOtpPurpose === 'restore') {
                const restoredProgress = data.progress || {};
                setSavedProgress(restoredProgress);
                localStorage.setItem('examApp_progress', JSON.stringify(restoredProgress));
                addToast('Progress restored', 'Saved test progress loaded on this device.', 'success');
            } else {
                const label = progressContactType === 'email' ? 'email' : 'phone number';
                addToast('Progress saved', `Your progress is linked to this ${label}.`, 'success');
            }

            setProgressOtp('');
            setProgressOtpSent(false);
            setProgressOtpMessage('');
        } catch (err) {
            setProgressOtpMessage(err.message || 'Verification failed');
            addToast('Verification failed', err.message || 'Verification failed', 'error');
        } finally {
            setProgressOtpLoading(false);
        }
    };

    const handleTransferSend = async (newEmail) => {
        setTransferOtpLoading(true);
        setTransferOtpMessage('');
        setTransferOtp('');
        try {
            const res = await fetch('/api/account', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'transfer-send', userName, newEmail }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || 'Failed to send code');
            }
            setTransferOtpSent(true);
            setTransferOtpMessage('Verification code sent to new email');
            addToast('Code sent', 'Check your new email inbox.', 'success');
        } catch (err) {
            setTransferOtpMessage(err.message);
            setShowTransferOtp(false);
            addToast('Error', err.message, 'error');
        } finally {
            setTransferOtpLoading(false);
        }
    };

    const handleTransferVerify = async () => {
        if (!/^\d{6}$/.test(transferOtp.trim())) {
            addToast('Invalid code', 'Enter the 6-digit code.', 'error');
            return;
        }
        setTransferOtpLoading(true);
        setTransferOtpMessage('');
        try {
            const res = await fetch('/api/account', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'transfer-verify',
                    userName,
                    newEmail: transferNewEmail,
                    code: transferOtp,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || 'Verification failed');
            }
            setShowTransferOtp(false);
            setTransferOtp('');
            setTransferOtpSent(false);
            setTransferOtpMessage('');
            addToast('Transfer complete', 'Account transferred to new email.', 'success');
        } catch (err) {
            setTransferOtpMessage(err.message);
            addToast('Transfer failed', err.message, 'error');
        } finally {
            setTransferOtpLoading(false);
        }
    };

    const handleStartFreeDemo = async () => {
        // isLoading is generic, maybe add a specific loading state or just use isLoading
        // But since isLoading covers the whole page usually, let's just use it or a local minimal loading
        // I will use `keyError` to show status for now or simple alert if easier, but user wants smooth UI.
        // Let's assume generic loading overlay is fine or I add a small loading indicator on button.
        try {
            const deviceId = localStorage.getItem('device_id') || 'dev_' + Math.random().toString(36).substring(2) + Date.now().toString(36);
            if (!localStorage.getItem('device_id')) localStorage.setItem('device_id', deviceId);

            const res = await fetch('/api/trial-key', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ deviceId }),
            });

            const data = await res.json();
            if (data.success) {
                setKeyInput(data.key);
                setKeyError(''); // Clear error
                // Optional: add a success toast
                addToast('Trial Key Generated', 'You have 1 day of free access!', 'success');
                localStorage.setItem('examApp_trialUsed', 'true'); // Flag to hide button in future (UX only)
                setShowDemoButton(false); // Hide immediately
            } else {
                setKeyError(data.message || 'Failed to generate trial key');
                if (data.message && data.message.includes('already used')) {
                     setShowDemoButton(false); // Hide if server says used
                     localStorage.setItem('examApp_trialUsed', 'true');
                }
            }
        } catch (err) {
            console.error(err);
            setKeyError('Something went wrong. Please try again.');
        } 
    };

    const handleUnlockSubmit = async (e) => {
        e.preventDefault();
        setKeyError('');

        // Master Key - Unlocks ALL premium tests
        const MASTER_KEY = 'ALLPREMIUM2026';
        if (keyInput.toUpperCase() === MASTER_KEY) {
            const expiryDate = Date.now() + (30 * 24 * 60 * 60 * 1000); // 30 days
            setAllPremiumUnlocked(true);
            localStorage.setItem('examApp_allPremiumUnlocked', JSON.stringify({ expiry: expiryDate }));
            addToast('🎉 All Premium Unlocked!', 'All premium tests are now accessible for 30 days', 'success');
            setShowKeyModal(false);
            setKeyInput('');

            // Start the test immediately if one was targeted
            if (targetTestForUnlock) {
                const fetchedTest = await ensureTestContent(targetTestForUnlock);
                if (fetchedTest) {
                    const test = fetchedTest;
                    let translationContent = null;

                    if (test.translations && test.translations['uz'] && test.translations['en']) {
                        translationContent = test.translations['uz'];
                    }

                    if (savedProgress[test.id]) {
                        setActiveTest({
                            ...test,
                            ...savedProgress[test.id],
                            translationContent,
                            isResumed: true
                        });
                        playStartSound();
                        setView('test');
                    } else {
                        // Use consistent state setter (assuming pendingTest is the correct one for modal)
                        setPendingTest({ ...test, translationContent });
                        setShowDifficultyModal(true);
                    }
                }
            }
            return;
        }

        try {
            // Call Server to Validate
            const res = await fetch('/api/validate-key', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: keyInput, userId: userId })
            });
            const data = await res.json();

            if (data.success) {
                const expiryDate = data.expiryDate;

                // Update State - Unlock EVERYTHING
                setAllPremiumUnlocked(true);

                // Persist to LocalStorage
                try {
                    localStorage.setItem('examApp_allPremiumUnlocked', JSON.stringify({ expiry: expiryDate }));

                    addToast('Premium Unlocked!', `Full Access Granted! Valid until ${new Date(expiryDate).toLocaleDateString()}`, 'success');
                } catch (err) {
                    console.error("Failed to save unlock", err);
                }

                // Proceed to start test logic immediately
                if (targetTestForUnlock) {
                    const fetchedTest = await ensureTestContent(targetTestForUnlock);
                    if (fetchedTest) {
                         const test = fetchedTest;
                         let translationContent = null;
                         
                         if (test.translations && test.translations['uz'] && test.translations['en']) {
                            translationContent = test.translations['uz'];
                         }

                        if (savedProgress[test.id]) {
                            setActiveTest({
                                ...test,
                                ...savedProgress[test.id],
                                translationContent,
                                isResumed: true
                            });
                            playStartSound();
                            setView('test');
                        } else {
                            setPendingTest({ ...test, translationContent });
                            setShowDifficultyModal(true);
                        }
                    }
                }

                setShowKeyModal(false);
                setKeyInput('');
                setKeyError('');
                setTargetTestForUnlock(null);
                setShowPaymentOptions(false);
            } else {
                setKeyError(data.message || 'Invalid Key');
            }
        } catch (err) {
            console.error(err);
            setKeyError('Connection failed. Please check internet.');
        }
    };

    const ensureTestContent = async (test, password = '', sessId = null) => {
        if (test.content) return test;
        
        const sid = sessId || sessionId;
        // Use baseId if available to avoid looking for "TestID_en" when file is "TestID.json"
        const fetchId = test.baseId || test.id;

        try {
             // addToast('Loading...', 'Downloading test data', 'info'); 
             
             let url = `/api/tests/content?id=${encodeURIComponent(fetchId)}&sessionId=${encodeURIComponent(sid)}`;
             if (password) url += `&password=${encodeURIComponent(password)}`;
             
             const res = await fetch(url);
             const data = await res.json();
             
             if (!res.ok) {
                 throw new Error(data.error || "Failed to load content");
             }
             
             if (!data.content && !data.error) {
                 throw new Error("Empty content received");
             }

             return {
                 ...test,
                 content: data.content,
                 translations: data.translations
             };
        } catch (e) {
             console.error(e);
             throw e;
        }
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        setTestPasswordError('');
        try {
            const test = await ensureTestContent(targetTestForPassword, testPasswordInput);
            setTargetTestForPassword(null);
            setTestPasswordInput('');
            if (test) await startTestRoutine(test);
        } catch (err) {
            setTestPasswordError(err.message || 'Incorrect password');
        }
    };

    const startTest = async (testMetadata) => {
        // Premium Check - use baseId if available (for translated tests)
        const checkId = testMetadata.baseId || testMetadata.id;
        if (testMetadata.isPremium && !allPremiumUnlocked && !unlockedTests.has(checkId)) {
            // Store the original test with baseId for unlock
            setTargetTestForUnlock({ ...testMetadata, id: checkId });
            setShowKeyModal(true);
            return;
        }

        if (testMetadata.isPrivate) {
            setTargetTestForPassword(testMetadata);
            return;
        }

        try {
            const test = await ensureTestContent(testMetadata);
            if (test) await startTestRoutine(test);
        } catch (err) {
            addToast('Error', 'Failed to load test content. Check connection.', 'error');
        }
    };

    const startTestRoutine = async (test) => {

        // Check if there is a translation available (auto-detect counterpart in same folder)
        let translationContent = null;
        
        // Priority: Function argument preference -> explicit translations -> legacy
        const langPref = test.preferredLanguage;

        // Method 1: New API Grouping Logic (test.translations object)
        if (test.translations) {
            if (langPref && test.translations[langPref]) {
                translationContent = test.translations[langPref];
            } else if (test.translations['uz'] && test.translations['en']) {
                // Default fallback if no preference
                translationContent = test.translations['uz']; 
            }
        }

        // Method 2: Legacy File Matching (Only needed if test.translations is missing, unlikely now)
        const isEn = test.id.endsWith('en.json');
        const isUz = test.id.endsWith('uz.json');

        if (!translationContent && (isEn || isUz)) {
            // Attempt to find translation content if not in .translations
            // But since we removed content from allTests, we can't find it there anymore!
            // We rely on ensureTestContent populating test.translations.
        }

        // Check if we have saved progress for this test
        if (savedProgress[test.id]) {
            setActiveTest({
                ...test,
                ...savedProgress[test.id],
                translationContent,
                isResumed: true
            });
            playStartSound();
            setView('test');
            return;
        }

        // Open Difficulty Modal
        setPendingTest({ ...test, translationContent });
        setShowDifficultyModal(true);
    };

    // Study Mode State
    const [studyModeQuestionsCount, setStudyModeQuestionsCount] = useState<number | string>(10);
    const [showStudyOptions, setShowStudyOptions] = useState(false);

    const launchTest = async (difficultyId) => {
        if (!pendingTest) return;

        if (difficultyId === 'insane' || difficultyId === 'impossible') {
            const hasCamera = await checkCameraAvailability();
            if (!hasCamera) {
                addToast('Camera Required', `${difficultyId} mode uchun kamera kerak. Kamera topilmadi.`, 'error');
                return;
            }

            const accessGranted = await verifyCameraPermission();
            if (!accessGranted) {
                addToast('Camera Access Denied', `${difficultyId} mode uchun kamera ruxsati shart. Ruxsat berilmaguncha kirib bo'lmaydi.`, 'error');
                return;
            }
        }

        // Find Difficulty Settings
        const difficulty = DIFFICULTIES.find(d => d.id === difficultyId);

        // Normalize content (Handle Array/Object mismatch from legacy/Mongo)
        let contentObj = pendingTest.content;
        if (Array.isArray(contentObj)) {
            if (contentObj[0]?.test_questions) contentObj = contentObj[0];
            else if (contentObj[0]?.question) contentObj = { test_questions: contentObj };
        }

        // New test setup
        const rawQuestions = contentObj?.test_questions || [];

        // Easy mode limit logic (User request: 20 random questions for easy mode)
        let questionsPool = shuffleArray(rawQuestions);
        
        // Difficulty-specific Question Limiting
        if (difficultyId === 'easy' && questionsPool.length > 20) {
            questionsPool = questionsPool.slice(0, 20);
        } else if (difficultyId === 'study') {
            // Study Mode: Limit questions based on user selection
            if (studyModeQuestionsCount !== 'all') {
                const limit = parseInt(String(studyModeQuestionsCount), 10);
                if (questionsPool.length > limit) {
                    questionsPool = questionsPool.slice(0, limit);
                }
            }
        }

        const preparedQuestions = questionsPool.map(q => {
            if (isTextInputQuestion(q)) {
                return {
                    ...q,
                    grading: q.grading || 'manual',
                    answer_format: q.answer_format || 'auto',
                    shuffledOptions: []
                };
            }

            // Allow flexible options (object to array)
            const optionsArray = Object.entries(q.options).map(([key, value]) => ({
                id: key,
                text: value
            }));

            return {
                ...q,
                shuffledOptions: shuffleArray(optionsArray)
            };
        });

        const newTestState = {
            ...pendingTest,
            questions: preparedQuestions,
            translationContent: pendingTest.translationContent, // Retrieve translation
            currentQuestionIndex: 0,
            answers: {}, // { questionId: optionId }
            isFinished: false,
            score: 0,
            startTime: Date.now(), // Track start time

            // Difficulty Setting
            hintsLeft: difficulty ? difficulty.hints : 0,
            difficultyMode: difficultyId,
            revealedHints: {}
        };

        setActiveTest(newTestState);
        playStartSound();
        setView('test');
        setShowDifficultyModal(false);
        setShowStudyOptions(false); // Reset study options
        setPendingTest(null);
    };

    const saveCurrentProgress = (testId, progressData) => {
        setSavedProgress(prev => {
            const newState = {
                ...prev,
                [testId]: progressData
            };
            localStorage.setItem('examApp_progress', JSON.stringify(newState));
            return newState;
        });
    };

    const clearProgress = (testId) => {
        setSavedProgress(prev => {
            const newState = { ...prev };
            delete newState[testId];
            localStorage.setItem('examApp_progress', JSON.stringify(newState));
            return newState;
        });
    };

    const handleDeleteTest = async (testId, testName) => {
        if (!confirm(`Delete "${testName}" from database? This cannot be undone.`)) return;
        try {
            const hasSudo = activatedCheats.includes('sudo_access');
            const sudoParam = hasSudo || isGodmode ? '&bypass=sudo_access' : '';
            const res = await fetch(`/api/tests?id=${testId}&godmode=true&uploaderId=${userId}${sudoParam}`, { method: 'DELETE' });
            const data = await res.json();
            if (res.ok) {
                addToast('Deleted', `"${testName}" has been removed.`, 'success');
                await fetchTests();
            } else {
                addToast('Error', data.error || 'Failed to delete test.', 'error');
            }
        } catch (err) {
            addToast('Error', 'Failed to delete test.', 'error');
        }
    };

    const handleEditTestOpen = async (test) => {
        if (!test.mongoId) {
            addToast('Error', 'Test requires a database ID to edit', 'error');
            return;
        }
        try {
            const hasSudo = activatedCheats.includes('sudo_access');
            const sudoParam = hasSudo || isGodmode ? '&bypass=sudo_access' : '';
            const data = await fetch(`/api/tests/content?id=${test.mongoId}${sudoParam}&sessionId=${encodeURIComponent(sessionId)}`).then(r => r.json());
            if (data.error) throw new Error(data.error);
            setEditingTest(test);
            setEditTestJson(JSON.stringify(data.content, null, 2));
        } catch (e) {
            addToast('Error', 'Failed to load test content: ' + e.message, 'error');
        }
    };

    const handleEditTestSave = async () => {
        try {
            const parsed = JSON.parse(editTestJson); // validate JSON
            const hasSudo = activatedCheats.includes('sudo_access');
            const res = await fetch('/api/tests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    id: editingTest.mongoId,
                    name: editingTest.name, 
                    folder: editingTest.folder || 'General',
                    content: parsed,
                    uploaderId: userId,
                    bypass: hasSudo || isGodmode ? 'sudo_access' : undefined
                })
            });
            const data = await res.json();
            
            if (res.ok) {
                addToast('Success', 'Test updated successfully.', 'success');
                setEditingTest(null);
                fetchTests();
            } else {
                throw new Error(data.error || 'Failed to update test.');
            }
        } catch (e) {
            addToast('Error', 'Update failed: ' + e.message, 'error');
        }
    };

    const handleUploadSubmit = async (e) => {
        e.preventDefault();

        if (!canUploadTests) {
            setJsonError('Test upload is temporarily disabled.');
            addToast('Upload disabled', 'Test upload is temporarily disabled.', 'info');
            return;
        }

        let json;
        let name;

        if (jsonUploadMethod === 'file') {
            const fileInput = e.target.elements.fileInput;
            const file = fileInput?.files[0];
            if (!file) return;

            try {
                const text = await file.text();
                json = JSON.parse(text);
                name = file.name.replace('.json', '');
            } catch (err) {
                setJsonError("Invalid JSON syntax. Please check your file format.");
                return;
            }
        } else {
            if (!jsonPasteContent.trim()) {
                setJsonError("Please paste JSON content first.");
                return;
            }
            if (!testName.trim()) {
                setJsonError("Please enter a test name.");
                return;
            }
            try {
                json = JSON.parse(jsonPasteContent);
                name = testName;
            } catch (err) {
                setJsonError("Invalid JSON syntax. Please check your pasted content.");
                return;
            }
        }

        // Validation
        const validation = validateJson(json);
        if (!validation.valid) {
            setJsonError(validation.error);
            return;
        }

        try {
            const res = await fetch('/api/tests', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name,
                        content: json,
                        folder: uploadFolder,
                        godmode: isGodmode,
                        uploaderId: userId
                    })
                });

                if (res.ok) {
                    await fetchTests();
                    setShowUploadModal(false);
                    setUploadFolder('');
                } else {
                    let errMessage = "Failed to upload test";

                    try {
                        const errData = await res.json();
                        if (errData?.error) {
                            errMessage = errData.error;
                        }
                    } catch {
                        try {
                            const rawText = await res.text();
                            if (rawText) {
                                errMessage = `Upload failed (${res.status}): ${rawText.slice(0, 240)}`;
                            } else {
                                errMessage = `Upload failed with status ${res.status}`;
                            }
                        } catch {
                            errMessage = `Upload failed with status ${res.status}`;
                        }
                    }

                    setJsonError(errMessage);
                }
            } catch (err) {
                setJsonError("Upload request failed. Check internet/Vercel logs and try again.");
            }
    };

    const handleGenerateSubmit = async (e) => {
        e.preventDefault();

        if (!canUploadTests) {
            setJsonError('Test upload is temporarily disabled.');
            addToast('Upload disabled', 'Test upload is temporarily disabled.', 'info');
            return;
        }
        
        if (!testName.trim()) {
            setJsonError("Test name is required.");
            return;
        }

        if (!lectureText.trim() && !lectureFile) {
            setJsonError("Provide lecture text or upload a document.");
            return;
        }

        setIsGenerating(true);
        setJsonError(null);

        try {
             // 1. Generate JSON from text
            const generationPayload = new FormData();
            generationPayload.append('lectureText', lectureText || '');
            generationPayload.append('godmode', String(isGodmode));
            if (lectureFile) {
                generationPayload.append('lectureFile', lectureFile);
            }

            const genRes = await fetch('/api/generate-test', {
                method: 'POST',
                body: generationPayload
            });

            const genData = await genRes.json();

            if (!genRes.ok) {
                setJsonError(genData.error || "Generation failed.");
                setIsGenerating(false);
                return;
            }

            // 2. Upload the generated JSON
            const res = await fetch('/api/tests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: testName,
                    content: genData.content,
                    folder: uploadFolder,
                    godmode: isGodmode,
                    uploaderId: userId
                })
            });

            if (res.ok) {
                await fetchTests();
                setShowUploadModal(false);
                setUploadFolder('');
                setLectureText('');
                setLectureFile(null);
                setTestName('');
                setUploadMode('file');
                addToast('Success', 'Test generated and uploaded successfully!', 'success');
            } else {
                const errData = await res.json();
                setJsonError(errData.error || "Failed to save generated test");
            }
        } catch (error) {
            console.error(error);
            setJsonError("An error occurred during generation.");
        } finally {
            setIsGenerating(false);
        }
    };

    useEffect(() => {
        if (showUploadModal && !canUploadTests) {
            setShowUploadModal(false);
            addToast('Upload disabled', 'Test upload is temporarily disabled.', 'info');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showUploadModal, canUploadTests]);

    useEffect(() => {
        const handleGlobalContextMenu = (e) => {
            if (isGodmode) return;
            e.preventDefault();
        };

        const handleGlobalKeydown = (e) => {
            if (isGodmode) return;
            if (e.ctrlKey && (e.key === 'c' || e.key === 'v')) {
                e.preventDefault();
            }
        };

        // Disable right-click context menu
        document.addEventListener('contextmenu', handleGlobalContextMenu);

        // Disable copy and paste keyboard shortcuts
        document.addEventListener('keydown', handleGlobalKeydown);

        return () => {
            document.removeEventListener('contextmenu', handleGlobalContextMenu);
            document.removeEventListener('keydown', handleGlobalKeydown);
        };
    }, [isGodmode]);

    if (loading && view === 'list') {
        return (
                                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-50 dark:bg-gray-950 text-gray-800 dark:text-gray-200">
                                <LoadingScreen animationId={loadingAnimation} />
                            </div>
        );
    }

    if (!isNameSet) {
        return (
            <div className="relative isolate min-h-screen flex items-center justify-center bg-emerald-50 dark:bg-gray-950 px-4">
                {!isLowPerformance && (
                    <div aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none overflow-hidden">
                        <div className="absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full bg-emerald-300/25 dark:bg-emerald-500/10 blur-3xl" />
                        <div className="absolute -bottom-32 right-0 w-[30rem] h-[30rem] rounded-full bg-indigo-300/20 dark:bg-blue-600/10 blur-3xl" />
                    </div>
                )}
                <LiquidGlass
                    disabled={isLowPerformance}
                    interactive={!isMediumPerformance}
                    mode="standard"
                    displacementScale={42}
                    blurPx={16}
                    saturation={165}
                    tintClassName="bg-white/60 dark:bg-gray-900/60"
                    className="p-8 rounded-2xl shadow-[0_16px_48px_0_rgba(31,38,135,0.18)] max-w-md w-full border border-white/40 dark:border-white/15"
                    contentClassName="relative z-10"
                    backdropContent={
                        !isLowPerformance ? (
                            <>
                                <div className="absolute -top-16 -left-16 w-44 h-44 bg-blue-500/20 rounded-full blur-3xl animate-blob" />
                                <div className="absolute -bottom-16 -right-16 w-44 h-44 bg-emerald-500/20 rounded-full blur-3xl animate-blob animation-delay-2000" />
                            </>
                        ) : null
                    }
                >
                    <div className="text-center mb-6">
                        <div className="bg-blue-100 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-blue-600">
                            <User size={32} />
                        </div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Test Exam Uz - Xush kelibsiz!</h1>
                        <p className="text-gray-500 mt-2">Please enter your name to start.</p>
                    </div>
                    <form onSubmit={handleNameSubmit}>
                        <input
                            type="text"
                            required
                            maxLength={20}
                            pattern="[a-zA-Z][a-zA-Z0-9_ ]{1,19}"
                            title="Start with a letter, use only letters, numbers, spaces and underscores"
                            className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all mb-4 text-gray-900 dark:text-gray-100"
                            placeholder="Your full name"
                            value={nameInput}
                            onChange={(e) => { setNameInput(e.target.value); setNameError(''); }}
                        />
                        {nameError && <p className="text-red-500 text-sm mb-3">{nameError}</p>}
                        <button
                            type="submit"
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors"
                        >
                            Continue
                        </button>
                    </form>
                </LiquidGlass>
            </div>
        );
    }

    const visibleActiveUsers = globalActiveUsers.filter(u => {
        const isHiddenActivity = u.testId && u.testId.toLowerCase().includes('hidden');
        if (isHiddenActivity && !activatedCheats.includes('showhidden')) return false;
        return true;
    });

    const renderableActiveUsers = visibleActiveUsers.filter((u) => u && (u.userId || u.name));

    return (
        <main className={clsx(
            "relative isolate min-h-screen bg-emerald-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 font-sans p-4 md:p-8 pb-12 md:pb-32",
            isLowPerformance ? "perf-low" : isMediumPerformance ? "perf-medium" : "perf-high"
        )}>
            {!isLowPerformance && (
                <div aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none overflow-hidden">
                    <div className="absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full bg-emerald-300/25 dark:bg-emerald-500/10 blur-3xl" />
                    <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-cyan-300/20 dark:bg-blue-600/10 blur-3xl" />
                    <div className="absolute -bottom-32 left-1/3 w-[30rem] h-[30rem] rounded-full bg-indigo-300/20 dark:bg-purple-600/10 blur-3xl" />
                </div>
            )}
            <style jsx global>{`
                .perf-low .animate-blob,
                .perf-low .animate-pulse,
                .perf-low .animate-bounce,
                .perf-low .animate-ping {
                    animation: none !important;
                }

                .perf-low .blur-3xl,
                .perf-low .blur-2xl {
                    filter: none !important;
                }

                .perf-low .backdrop-blur-xl,
                .perf-low .backdrop-blur-md,
                .perf-low .backdrop-blur-sm,
                .perf-low .liquid-glass-root,
                .perf-low .liquid-glass-specular {
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                    filter: none !important;
                }

                .perf-medium .animate-blob {
                    animation-duration: 12s !important;
                }

                .no-scrollbar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }

                .no-scrollbar::-webkit-scrollbar {
                    width: 0;
                    height: 0;
                    display: none;
                }

                @media (min-width: 1024px) {
                    .sidebar-scroll-shell {
                        top: var(--sidebar-top);
                        max-height: calc(100vh - var(--sidebar-top) - 16px);
                    }
                }
            `}</style>
            <div className="max-w-7xl mx-auto">
                <LiquidGlass
                    as="header"
                    ref={headerRef}
                    enabled={headerExpanded}
                    disabled={isLowPerformance}
                    interactive={!isMediumPerformance}
                    mode="shader"
                    useDisplacement={false}
                    blurPx={10}
                    saturation={185}
                    tintClassName="bg-white/20 dark:bg-slate-900/50"
                    className={clsx(
                        "mb-8 rounded-[24px] sticky top-4 z-40 transition-all duration-300 ease-in-out",
                        headerExpanded
                            ? "px-5 py-4 border border-white/75 dark:border-white/15 shadow-[0_8px_28px_-8px_rgba(15,23,42,0.08)] dark:shadow-[0_12px_40px_-8px_rgba(15,23,42,0.22)]"
                            : "p-0 py-2 border-transparent shadow-none bg-transparent"
                    )}
                    backdropContent={
                        !isLowPerformance ? (
                            <>
                                <div className="absolute -top-24 -left-24 w-64 h-64 bg-sky-400/10 dark:bg-sky-500/18 rounded-full blur-3xl animate-blob" />
                                <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-indigo-400/10 dark:bg-indigo-500/18 rounded-full blur-3xl animate-blob animation-delay-2000" />
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-400/8 dark:bg-emerald-500/12 rounded-full blur-3xl animate-blob animation-delay-4000" />
                            </>
                        ) : null
                    }
                >

                    <div className="relative z-10">
                    <div
                        ref={navScrollRef}
                        className={clsx(
                            "transition-all duration-300 overflow-x-auto overflow-y-hidden no-scrollbar md:auto-hide-scroll",
                            headerExpanded ? "opacity-100 max-h-[100px]" : "opacity-0 max-h-0 pointer-events-none"
                        )}
                    >
                        <div className="flex justify-between items-center gap-3 min-w-max md:min-w-0 md:w-full pr-1">
                        <div className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 border border-sky-400/35 text-sky-600 dark:text-sky-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] backdrop-blur-md">
                                <Sparkles size={17} />
                            </span>
                            <div>
                                <h1 className="text-lg md:text-xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-blue-800 to-indigo-700 dark:from-white dark:via-sky-200 dark:to-indigo-300 bg-clip-text text-transparent">
                                    Exam Platform
                                </h1>
                            </div>
                        </div>
                        <div className="flex gap-1.5 md:gap-2 items-center">
                            <div className="mr-2 md:mr-3">
                                {!isLowPerformance ? <LazyLiquidGlassClock /> : null}
                            </div>

                            {/* Daily Spinner */}
                            <button
                                onClick={() => { playStartSound(); setShowSpinner(true); }}
                                className="p-2 rounded-xl text-fuchsia-500 dark:text-fuchsia-400 hover:bg-white/55 dark:hover:bg-white/10 transition-colors relative flex items-center gap-1"
                                title="Daily Spin"
                            >
                                <Gift size={18} className={clsx("md:w-5 md:h-5", canSpin ? "animate-bounce" : "")} />
                                {canSpin && (
                                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 md:w-2 md:h-2 bg-rose-500 rounded-full animate-ping" />
                                )}
                                {!canSpin && !canSpinToday && (
                                    <span className="text-[10px] font-mono font-medium hidden md:block text-slate-500 dark:text-slate-400">Tomorrow</span>
                                )}
                            </button>

                            <button
                                onClick={() => { playStartSound(); setShowInviteModal(true); }}
                                className="px-2.5 py-2 rounded-xl text-sky-600 dark:text-sky-400 hover:bg-white/55 dark:hover:bg-white/10 transition-colors relative flex items-center gap-1.5"
                                title="Invite Friends"
                            >
                                <Users size={18} className="md:w-[19px] md:h-[19px]" />
                                <span className="hidden md:inline text-xs font-semibold">Invite</span>
                            </button>
                            <button
                                onClick={() => { playStartSound(); setView('history'); }}
                                className={clsx(
                                    "p-2 rounded-xl transition-colors",
                                    view === 'history' ? "lg-pill-active text-sky-600 dark:text-sky-300" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/10"
                                )}
                                title="History"
                            >
                                <Clock size={18} className="md:w-[19px] md:h-[19px]" />
                            </button>
                            <button
                                onClick={() => {
                                    playStartSound();
                                    setNameInput(userName);
                                    setShowSettings(true);
                                }}
                                title="Settings"
                                className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/10 rounded-xl transition-colors"
                            >
                                <Settings size={18} className="md:w-[19px] md:h-[19px]" />
                            </button>
                            <div className="mx-0.5 md:mx-1 scale-90 md:scale-100">
                                <ThemeToggle onToggle={playStartSound} />
                            </div>
                            {/* Achievements Icon */}
                            <button
                                onClick={() => { playStartSound(); setShowAchievements(!showAchievements); }}
                                className="p-2 rounded-xl transition-colors relative text-amber-500 dark:text-amber-400 hover:bg-white/55 dark:hover:bg-white/10"
                                title="Achievements"
                            >
                                <Trophy size={18} className="md:w-[19px] md:h-[19px]" />
                                {unlockedLeagues.includes('Mythic') && <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 md:w-2 md:h-2 bg-rose-500 rounded-full animate-pulse" />}
                            </button>

                            {/* Stars Icon */}
                            <div className="relative group">
                                <div className="relative flex items-center gap-1.5 bg-amber-400/15 dark:bg-amber-400/12 px-2.5 py-1.5 rounded-full border border-amber-400/40 dark:border-amber-400/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] cursor-help">
                                    <img src="/star.gif" alt="Star" className="w-[18px] h-[18px] md:w-5 md:h-5 object-contain" />
                                    <span className="text-xs md:text-sm font-mono font-bold text-amber-700 dark:text-amber-300">{userStars}</span>
                                    
                                    {/* Floating Damage Text */}
                                    {starFloaters.map(floater => (
                                        <div
                                            key={floater.id}
                                            className="absolute -top-4 right-0 text-red-600 font-bold text-sm select-none pointer-events-none animate-bounce"
                                            style={{ animation: 'floatUp 1s ease-out forwards' }} 
                                        >
                                            {floater.text}
                                        </div>
                                    ))}
                                </div>

                                {/* Boost Status Tooltip */}
                                <div className="absolute top-full right-0 mt-2 w-64 lg-panel rounded-xl p-3 opacity-0 group-hover:opacity-100 invisible group-hover:visible transition-all duration-200 z-50 pointer-events-none transform translate-y-2 group-hover:translate-y-0">
                                    <div className="flex justify-between items-center mb-2 pb-2 border-b border-gray-100 dark:border-gray-700">
                                        <span className="text-xs font-semibold text-gray-500">Active Multiplier</span>
                                        <span className="text-sm font-bold text-blue-600">x{boostInfo?.multiplier || 1}</span>
                                    </div>

                                    <div className="space-y-2">
                                        {boostInfo?.activeBoosts?.length > 0 ? (
                                            boostInfo.activeBoosts.map((boost, idx) => (
                                                <div key={idx} className="flex items-center justify-between text-xs">
                                                    <div className="flex items-center gap-2">
                                                        <Zap size={12} className={boost.type === 'rank' ? "text-purple-500" : "text-yellow-500"} />
                                                        <span className="text-gray-700 dark:text-gray-300">{boost.source}</span>
                                                    </div>
                                                    {boost.remaining && (
                                                        <span className="font-mono text-gray-500 text-[10px]">{boost.remaining}</span>
                                                    )}
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-xs text-gray-400 text-center py-1">No active boosts</div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Profile Button */}
                            <button
                                onClick={() => {
                                    playStartSound();
                                    setShowProfile(true);
                                    fetchProfileData();
                                }}
                                className="p-1.5 md:p-2 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors flex items-center gap-1.5"
                                title="My Profile"
                            >
                                {isProfileLoading ? <Loader2 size={18} className="md:w-5 md:h-5 animate-spin" /> : <User size={18} className="md:w-5 md:h-5" />}
                                <span className="hidden md:inline text-xs font-semibold text-gray-700 dark:text-gray-200">{userName}</span>
                            </button>

                            {view !== 'list' && (
                                <button
                                    onClick={() => {
                                        // Just switch view, state is preserved in activeTest/savedProgress via TestRunner effect usually but here we rely on active set
                                        // Actually, if we just set view to list, testrunner unmounts.
                                        // We need to ensure progress is saved. TestRunner does this on unmount/change usually if we pass a handler.
                                        // Ideally "Back" just hides the view.
                                        setView('list');
                                        // Note: activeTest in State is kept until we null it or replace it.
                                        // But to be sure, we rely on SavedProgress state which is updated by TestRunner.
                                        setActiveTest(null);
                                    }}
                                    className="lg-pill flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-1.5 md:px-4 md:py-2 rounded-xl"
                                >
                                    <Reply size={16} /> <span className="hidden md:inline">Back to List</span>
                                </button>
                            )}
                        </div>
                        </div>
                        {headerExpanded && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => handleNavSwipe(-1)}
                                    className={clsx(
                                        "md:hidden absolute left-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-black/35 text-white backdrop-blur-sm flex items-center justify-center transition-opacity",
                                        canNavScrollLeft ? "opacity-100" : "opacity-0 pointer-events-none"
                                    )}
                                    aria-label="Scroll navbar left"
                                >
                                    <ChevronLeft size={14} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleNavSwipe(1)}
                                    className={clsx(
                                        "md:hidden absolute right-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-black/35 text-white backdrop-blur-sm flex items-center justify-center transition-opacity",
                                        canNavScrollRight ? "opacity-100" : "opacity-0 pointer-events-none"
                                    )}
                                    aria-label="Scroll navbar right"
                                >
                                    <ChevronRight size={14} />
                                </button>
                            </>
                        )}
                    </div>
                    </div>

                    {/* Navbar Toggle Handle - Up/Down Logic for Header */}
                    <button
                        onClick={() => setHeaderExpanded(!headerExpanded)}
                        className={clsx(
                            "lg-pill absolute left-1/2 -translate-x-1/2 flex items-center justify-center w-12 h-6 rounded-b-xl !border-t-0 text-gray-500 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-all z-20",
                            headerExpanded ? "bottom-0 translate-y-full" : "bottom-0 translate-y-full"
                        )}
                        title={headerExpanded ? "Collapse Header" : "Expand Header"}
                    >
                        {headerExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                </LiquidGlass>

                {showSettings && (
                    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-md p-4 pt-12 overflow-y-auto" onClick={() => setShowSettings(false)}>
                        <div className="lg-panel rounded-3xl max-w-sm w-full p-6 relative my-auto" onClick={e => e.stopPropagation()}>
                            <button onClick={() => setShowSettings(false)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                                <XCircle size={24} />
                            </button>
                            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 mb-4">Settings</h2>
                            <form onSubmit={handleNameSubmit} className="mb-6 border-b border-gray-100 pb-6 dark:border-gray-700">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Your Name</label>
                                <input
                                    type="text"
                                    required
                                    maxLength={20}
                                    pattern="[a-zA-Z][a-zA-Z0-9_ ]{1,19}"
                                    title="Start with a letter, use only letters, numbers, spaces and underscores"
                                    className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all mb-4 text-gray-900 dark:text-gray-100"
                                    placeholder="Your full name"
                                    value={nameInput}
                                    onChange={(e) => { setNameInput(e.target.value); setNameError(''); }}
                                />
                                {nameError && <p className="text-red-500 text-sm mb-3">{nameError}</p>}
                                <button
                                    type="submit"
                                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors"
                                >
                                    Save Changes
                                </button>
                            </form>

                            <form onSubmit={handlePromoSubmit}>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Promo Code</label>
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <input
                                            type="text"
                                            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all text-gray-900 dark:text-gray-100"
                                            placeholder="Enter cheat code..."
                                            value={promoInput}
                                            onChange={(e) => setPromoInput(e.target.value)}
                                        />
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    const text = await navigator.clipboard.readText();
                                                    if (text) setPromoInput(text);
                                                } catch {}
                                            }}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 bg-gray-100 dark:bg-gray-600 rounded-md"
                                            title="Paste"
                                        >
                                            <ClipboardPaste size={15} />
                                        </button>
                                    </div>
                                    <button
                                        type="submit"
                                        className="bg-purple-600 hover:bg-purple-700 text-white font-semibold px-4 rounded-lg transition-colors"
                                    >
                                        Apply
                                    </button>
                                </div>
                            </form>

                            <div className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                                Upload privilege:{" "}
                                <span className={clsx(canUploadTests ? "text-green-600" : "text-gray-400")}>
                                    {canUploadTests ? "Enabled" : "Disabled"}
                                </span>
                                {isGodmode && <span className="ml-2 text-purple-600">(godmode)</span>}
                            </div>

                            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">User ID</label>
                                <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 rounded p-2 border border-gray-200 dark:border-gray-700 group cursor-pointer hover:border-blue-300 transition-colors"
                                     onClick={() => {
                                        navigator.clipboard.writeText(userId);
                                        addToast('Copied!', 'User ID copied to clipboard.', 'success');
                                     }}>
                                    <code className="text-xs text-gray-600 dark:text-gray-300 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-mono">{userId}</code>
                                    <Copy size={14} className="text-gray-400 group-hover:text-blue-500" />
                                </div>
                            </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Save Your Progress
                                </label>
                                <div className="space-y-3">
                                    <div className="flex rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600">
                                        <button
                                            type="button"
                                            onClick={() => { setProgressContactType('phone'); setProgressOtpSent(false); setProgressOtp(''); setProgressOtpMessage(''); }}
                                            className={`flex-1 py-2 text-sm font-medium transition ${
                                                progressContactType === 'phone'
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                                            }`}
                                        >
                                            📱 Phone
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setProgressContactType('email'); setProgressOtpSent(false); setProgressOtp(''); setProgressOtpMessage(''); }}
                                            className={`flex-1 py-2 text-sm font-medium transition ${
                                                progressContactType === 'email'
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                                            }`}
                                        >
                                            ✉️ Email
                                        </button>
                                    </div>

                                    {progressContactType === 'phone' ? (
                                        <input
                                            type="tel"
                                            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all text-gray-900 dark:text-gray-100"
                                            placeholder="+998901234567"
                                            value={progressPhone}
                                            onChange={(e) => {
                                                setProgressPhone(e.target.value);
                                                setProgressOtpSent(false);
                                                setProgressOtp('');
                                                setProgressOtpMessage('');
                                            }}
                                        />
                                    ) : (
                                        <div className="flex rounded-lg border border-gray-300 dark:border-gray-600 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-emerald-500 transition-all overflow-hidden">
                                            <input
                                                type="text"
                                                className="flex-1 px-4 py-3 outline-none border-0 text-gray-900 dark:text-gray-100 dark:bg-gray-700"
                                                placeholder="username"
                                                value={progressEmail.split('@')[0]}
                                                onChange={(e) => {
                                                    const name = e.target.value.replace(/[^a-zA-Z0-9._-]/g, '');
                                                    const domain = progressEmail.includes('@') ? '@' + progressEmail.split('@')[1] : '@gmail.com';
                                                    setProgressEmail(name + domain);
                                                    setProgressOtpSent(false);
                                                    setProgressOtp('');
                                                    setProgressOtpMessage('');
                                                }}
                                            />
                                            <select
                                                value={progressEmail.includes('@') ? progressEmail.split('@')[1] : 'gmail.com'}
                                                onChange={(e) => {
                                                    const name = progressEmail.split('@')[0];
                                                    setProgressEmail(name + '@' + e.target.value);
                                                }}
                                                className="px-2 py-3 bg-gray-50 dark:bg-gray-600 text-gray-700 dark:text-gray-200 text-sm outline-none border-0 border-l border-gray-200 dark:border-gray-500 cursor-pointer"
                                            >
                                                <option value="gmail.com">@gmail.com</option>
                                                <option value="mail.ru">@mail.ru</option>
                                                <option value="yandex.ru">@yandex.ru</option>
                                                <option value="yahoo.com">@yahoo.com</option>
                                                <option value="outlook.com">@outlook.com</option>
                                                <option value="icloud.com">@icloud.com</option>
                                                <option value="bk.ru">@bk.ru</option>
                                            </select>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            disabled={progressOtpLoading}
                                            onClick={() => requestProgressOtp('save')}
                                            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
                                        >
                                            {progressOtpLoading && progressOtpPurpose === 'save' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                            Save
                                        </button>
                                        <button
                                            type="button"
                                            disabled={progressOtpLoading}
                                            onClick={() => requestProgressOtp('restore')}
                                            className="bg-gray-900 hover:bg-black disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 dark:bg-gray-700 dark:hover:bg-gray-600"
                                        >
                                            {progressOtpLoading && progressOtpPurpose === 'restore' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                                            Restore
                                        </button>
                                    </div>

                                    {progressOtpSent && (
                                        <form onSubmit={verifyProgressOtp} className="flex gap-2">
                                            <div className="relative flex-1">
                                                <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    maxLength={6}
                                                    className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all text-gray-900 dark:text-gray-100 tracking-[0.25em] font-mono"
                                                    placeholder="000000"
                                                    value={progressOtp}
                                                    onChange={(e) => setProgressOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                                    onPaste={(e) => {
                                                        const pasted = e.clipboardData?.getData('text') || '';
                                                        const cleaned = pasted.replace(/\D/g, '').slice(0, 6);
                                                        if (cleaned) {
                                                            e.preventDefault();
                                                            setProgressOtp(cleaned);
                                                        }
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            const text = await navigator.clipboard.readText();
                                                            const cleaned = text.replace(/\D/g, '').slice(0, 6);
                                                            if (cleaned) setProgressOtp(cleaned);
                                                        } catch { /* clipboard read not allowed */ }
                                                    }}
                                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 bg-gray-100 dark:bg-gray-600 rounded-md"
                                                    title="Paste code"
                                                >
                                                    <ClipboardPaste size={15} />
                                                </button>
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={progressOtpLoading}
                                                className="px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold transition-colors flex items-center justify-center"
                                            >
                                                {progressOtpLoading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={18} />}
                                            </button>
                                        </form>
                                    )}

                                    <div className="text-[11px] text-gray-400">
                                        {progressContactType === 'phone'
                                            ? 'SMS verification. Use international format with country code.'
                                            : 'Email verification. Check your inbox for the code.'}
                                        {progressOtpMessage && <span className="block mt-1 text-gray-500 dark:text-gray-300">{progressOtpMessage}</span>}
                                    </div>
                                </div>
                            </div>

                            {/* ─── Account Actions ─── */}
                            <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            if (!confirm('Are you sure you want to unlink your email/phone? You will need to link a new one to save progress.')) return;
                                            try {
                                                const res = await fetch('/api/account', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ action: 'unlink', userName }),
                                                });
                                                const data = await res.json();
                                                if (data.success) {
                                                    addToast('Unlinked', 'Account unlinked successfully', 'success');
                                                } else {
                                                    addToast('Error', data.message || 'Failed to unlink', 'error');
                                                }
                                            } catch (err) {
                                                addToast('Error', err.message, 'error');
                                            }
                                        }}
                                        className="flex-1 py-2 text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30 transition"
                                    >
                                        Unlink Account
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const newEmail = prompt('Enter new email address to transfer to:');
                                            if (!newEmail || !newEmail.includes('@')) return;
                                            setTransferNewEmail(newEmail);
                                            setShowTransferOtp(true);
                                            setTransferOtpSent(false);
                                            handleTransferSend(newEmail);
                                        }}
                                        className="flex-1 py-2 text-sm font-medium bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-lg border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition"
                                    >
                                        Transfer Account
                                    </button>
                                </div>

                                {showTransferOtp && (
                                    <div className="mt-3 space-y-2">
                                        <p className="text-xs text-gray-500">Verification code sent to <strong>{transferNewEmail}</strong></p>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 focus:ring-2 focus:ring-amber-500 outline-none text-center tracking-[0.25em] font-mono text-sm"
                                                placeholder="000000"
                                                value={transferOtp}
                                                onChange={(e) => setTransferOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                            />
                                            <button
                                                type="button"
                                                disabled={transferOtpLoading || transferOtp.length !== 6}
                                                onClick={() => handleTransferVerify()}
                                                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition"
                                            >
                                                {transferOtpLoading ? <Loader2 size={16} className="animate-spin" /> : 'Verify'}
                                            </button>
                                        </div>
                                        {transferOtpMessage && <p className="text-xs text-gray-500">{transferOtpMessage}</p>}
                                    </div>
                                )}
                            </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Performance Mode
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {['high', 'medium', 'low'].map((mode) => (
                                        <button
                                            key={mode}
                                            type="button"
                                            onClick={() => setPerformanceMode(mode)}
                                            className={clsx(
                                                "py-2 rounded-lg text-sm font-semibold border transition-colors",
                                                performanceMode === mode
                                                    ? "bg-blue-600 text-white border-blue-600"
                                                    : "bg-gray-50 dark:bg-gray-700/70 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:border-blue-400"
                                            )}
                                        >
                                            {mode.charAt(0).toUpperCase() + mode.slice(1)}
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-2 text-[11px] text-gray-400">
                                    High: full effects, Medium: lighter animation, Low: near-static + slower background polling.
                                </div>
                            </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <div className="flex items-center justify-between mb-2">
                                    <label htmlFor="glassTransparencySlider" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                        Glass Transparency
                                        <span className="ml-2 text-xs text-gray-400 font-mono">{glassTransparency}%</span>
                                    </label>
                                    {glassTransparency !== DEFAULT_GLASS_TRANSPARENCY && (
                                        <button
                                            type="button"
                                            onClick={() => handleGlassTransparencyChange(DEFAULT_GLASS_TRANSPARENCY)}
                                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                                        >
                                            Reset
                                        </button>
                                    )}
                                </div>
                                <input
                                    id="glassTransparencySlider"
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    disabled={isLowPerformance}
                                    value={glassTransparency}
                                    onChange={(e) => handleGlassTransparencyChange(Number(e.target.value))}
                                    className="w-full accent-blue-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                                    <span>Frosted (0%)</span>
                                    <span>Balanced (50%)</span>
                                    <span>Clear (100%)</span>
                                </div>
                                <div className="relative mt-3 h-12 rounded-xl overflow-hidden border border-white/30 dark:border-white/15">
                                    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-emerald-400/55 via-blue-500/50 to-purple-500/55" />
                                    <LiquidGlass
                                        useDisplacement={false}
                                        disabled={isLowPerformance}
                                        blurPx={12}
                                        saturation={165}
                                        tintClassName="bg-white/45 dark:bg-gray-900/55"
                                        className="relative h-full w-full rounded-xl flex items-center justify-between px-3 text-xs font-semibold text-gray-800 dark:text-gray-100"
                                    >
                                        <span>Live Glass Preview</span>
                                        <span className="font-mono opacity-80">{isLowPerformance ? 'Low Perf' : glassTransparency + '%'}</span>
                                    </LiquidGlass>
                                </div>
                                {isLowPerformance && (
                                    <div className="mt-1.5 text-[11px] text-amber-500 dark:text-amber-400">
                                        Switch Performance Mode to Medium or High to adjust transparency.
                                    </div>
                                )}
                            </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                                    Device Tier
                                </label>
                                <DeviceTierBadge />
                            </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Sound Volume
                                    <span className="ml-2 text-xs text-gray-400 font-mono">{Math.round(soundVolume * 100)}%</span>
                                </label>
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={Math.round(soundVolume * 100)}
                                    onChange={(e) => setSoundVolume(Math.max(0, Math.min(1, Number(e.target.value) / 100)))}
                                    className="w-full accent-blue-600"
                                />
                                <div className="mt-2 text-[11px] text-gray-400">
                                    Applies to celebration + spin win sounds.
                                </div>
                            </div>

                        {/* Loading Animation Selector */}
                        <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                            <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                Loading Animation
                            </h4>
                            <div className="grid grid-cols-2 gap-3">
                                {LOADING_ANIMATIONS.map(anim => {
                                    const isActive = loadingAnimation === anim.id;
                                    return (
                                        <button
                                            key={anim.id}
                                            onClick={() => {
                                                setLoadingAnimation(anim.id);
                                                setStoredLoadingAnimation(anim.id);
                                                addToast('Animation changed', anim.name, 'success');
                                            }}
                                            className={clsx(
                                                "relative rounded-xl border-2 overflow-hidden transition-all duration-200 p-2",
                                                isActive
                                                    ? "border-blue-500 ring-2 ring-blue-500/30 shadow-lg"
                                                    : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                                            )}
                                        >
                                            <div className="h-20 flex items-center justify-center">
                                                <LoadingScreen animationId={anim.id} mini />
                                            </div>
                                            <div className={clsx(
                                                "text-center mt-1 text-xs font-medium",
                                                isActive ? "text-blue-600 dark:text-blue-400" : "text-gray-600 dark:text-gray-400"
                                            )}>
                                                {anim.name}
                                            </div>
                                            {isActive && (
                                                <div className="absolute top-1 right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                                                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                    </svg>
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                            Show Translations
                                        </label>
                                        <div className="text-[11px] text-gray-400">
                                            Display translations for questions and answers if available.
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setShowTranslation(!showTranslation)}
                                        className={clsx(
                                            "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                                            showTranslation ? "bg-blue-600" : "bg-gray-200 dark:bg-gray-700"
                                        )}
                                    >
                                        <span
                                            className={clsx(
                                                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                                                showTranslation ? "translate-x-6" : "translate-x-1"
                                            )}
                                        />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Achievements Modal */}
                {showAchievements && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in zoom-in duration-200">
                        <div className="lg-panel rounded-3xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
                            <div className="lg-subpanel flex items-center justify-between p-6 border-b">
                                <div>
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                        <Trophy className="text-yellow-500" fill="currentColor" />
                                        Achievements
                                    </h2>
                                    <p className="text-gray-500 text-sm mt-1">Unlock badges by dominating the tests.</p>
                                </div>
                                <button onClick={() => setShowAchievements(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                                    <X size={24} />
                                </button>
                            </div>

                            <div className="overflow-y-auto p-6 space-y-4">
                                {/* Mythic */}
                                <div className="flex items-center gap-4 p-4 rounded-xl bg-gradient-to-r from-red-50 to-white dark:bg-none dark:bg-gray-800 border border-red-100 dark:border-red-900/30 relative overflow-hidden group">
                                    <div className="bg-red-100 p-3 rounded-full text-red-600 z-10">
                                        <Trophy size={32} />
                                    </div>
                                    <div className="flex-1 z-10">
                                        <h3 className="font-bold text-lg text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                            Mythic
                                            <span className="text-[10px] bg-red-600 text-white px-2 py-0.5 rounded-full uppercase tracking-wider">Ultimate</span>
                                        </h3>
                                        <p className="text-sm text-gray-600 mt-1">
                                            Answer <span className="font-bold text-gray-900 dark:text-gray-100">30 questions consecutively</span> in <span className="font-bold text-purple-600">Impossible Mode</span>.
                                        </p>
                                    </div>
                                    <div className="absolute -right-6 -bottom-6 text-red-500/10 z-0">
                                        <Trophy size={120} />
                                    </div>
                                </div>

                                {/* Legendary */}
                                <div className="flex items-center gap-4 p-4 rounded-xl bg-gradient-to-r from-amber-50 to-white dark:bg-none dark:bg-gray-800 border border-amber-100 dark:border-amber-900/30 relative overflow-hidden group">
                                    <div className="bg-amber-100 p-3 rounded-full text-amber-600 z-10">
                                        <Crown size={32} />
                                    </div>
                                    <div className="flex-1 z-10">
                                        <h3 className="font-bold text-lg text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                            Legendary
                                            <span className="text-[10px] bg-amber-500 text-white px-2 py-0.5 rounded-full uppercase tracking-wider">Elite</span>
                                        </h3>
                                        <p className="text-sm text-gray-600 mt-1">
                                            Get <span className="font-bold text-gray-900 dark:text-gray-100">100% Score</span> in <span className="font-bold text-red-600">Insane Mode</span>.
                                        </p>
                                    </div>
                                </div>

                                {/* Epic */}
                                <div className="flex items-center gap-4 p-4 rounded-xl border border-gray-100 dark:border-gray-800/50 hover:bg-gray-50 dark:bg-gray-950 transition-colors">
                                    <div className="bg-purple-100 p-3 rounded-full text-purple-600">
                                        <Swords size={28} />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-gray-900 dark:text-gray-100">Epic</h3>
                                        <p className="text-sm text-gray-500">Score 85% or higher (Max available in Hard Mode).</p>
                                    </div>
                                </div>

                                {/* Diamond */}
                                <div className="flex items-center gap-4 p-4 rounded-xl border border-gray-100 dark:border-gray-800/50 hover:bg-gray-50 dark:bg-gray-950 transition-colors">
                                    <div className="bg-cyan-100 p-3 rounded-full text-cyan-600">
                                        <Gem size={28} />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-gray-900 dark:text-gray-100">Diamond</h3>
                                        <p className="text-sm text-gray-500">Score 70% or higher.</p>
                                    </div>
                                </div>

                            </div>
                        </div>
                    </div>
                )}

                {showSpinner && (
                    <DailySpinner
                        onClose={() => setShowSpinner(false)}
                        onReward={handleSpinReward}
                        canSpinToday={activatedCheats.includes('godmode') ? true : canSpinToday}
                        userStars={userStars}
                        onSpinStart={handleSpinStart}
                        forceLucky={activatedCheats.includes('haveluckyday') || activatedCheats.includes('godmode')}
                        soundVolume={soundVolume}
                    />
                )}


                {showInviteModal && (
                    <InviteModal
                        onClose={() => setShowInviteModal(false)}
                        userName={userName}
                        addToast={addToast}
                        userId={userId}
                    />
                )}

                {pendingInviteCode && !isNameSet && (
                    <InviteRegisterModal
                        inviteCode={pendingInviteCode}
                        onClose={() => {
                            setPendingInviteCode('');
                            window.history.replaceState({}, '', window.location.pathname);
                        }}
                        onRegistered={(registeredName) => {
                            const trimmed = registeredName.trim().slice(0, 20);
                            setUserName(trimmed);
                            setNameInput(trimmed);
                            setIsNameSet(true);
                            localStorage.setItem('examApp_userName', trimmed);
                            setPendingInviteCode('');
                            window.history.replaceState({}, '', window.location.pathname);
                            fetch(`/api/stars?name=` + encodeURIComponent(registeredName))
                                .then(res => res.json())
                                .then(data => {
                                    if (data.success) {
                                        setUserStars(data.stars);
                                        setCanSpinToday(data.canSpinToday);
                                    }
                                })
                                .catch(() => {});
                        }}
                        addToast={addToast}
                        userId={userId}
                    />
                )}
                {showCollectStarsModal && isNameSet && pendingInviteCode && (
                    <CollectStarsModal
                        inviteCode={pendingInviteCode}
                        userName={userName}
                        onClose={() => {
                            setShowCollectStarsModal(false);
                            setPendingInviteCode('');
                            window.history.replaceState({}, '', window.location.pathname);
                        }}
                        onCollected={(newStars) => {
                            if (newStars !== undefined) setUserStars(newStars);
                            setShowCollectStarsModal(false);
                            setPendingInviteCode('');
                            window.history.replaceState({}, '', window.location.pathname);
                        }}
                        userId={userId}
                        addToast={addToast}
                    />
                )}
                {/* Profile Modal with Radar Chart */}
                {showProfile && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                        <div className="lg-panel rounded-3xl max-w-lg w-full p-6 relative overflow-hidden max-h-[90vh] overflow-y-auto">
                            {/* Decorative Background */}
                            <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-br from-indigo-500 to-purple-600 opacity-10 rounded-b-[3rem] pointer-events-none" />

                            <button
                                onClick={() => setShowProfile(false)}
                                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors z-50"
                            >
                                <XCircle size={24} />
                            </button>

                            <div className="relative z-10 text-center mb-6">
                                <div className="bg-indigo-100 dark:bg-indigo-900/30 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-indigo-600 dark:text-indigo-400 ring-4 ring-indigo-50 dark:ring-indigo-900/20">
                                    <User size={32} />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-1">{userName}</h2>
                                <p className="text-gray-500 text-sm flex items-center justify-center gap-2">
                                    <Star size={14} className="text-yellow-500" /> {userStars} stars earned
                                </p>
                            </div>

                            {/* Radar Chart */}
                            {isProfileLoading ? (
                                <div className="py-10 text-center text-gray-400">
                                    <Loader2 size={28} className="mx-auto mb-3 animate-spin text-indigo-500" />
                                    <p className="text-sm">Profile data loading...</p>
                                </div>
                            ) : profileData.length > 0 ? (
                                <div className="mb-6">
                                    <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-3 text-center">Performance by Subject</h3>
                                    <div className="flex justify-center">
                                        <svg viewBox="0 0 400 400" className="w-full max-w-[320px]">
                                            {(() => {
                                                const cx = 200, cy = 200, maxR = 150;
                                                const items = profileData.slice(0, 8); // Max 8 subjects for readability
                                                const n = items.length;

                                                // Keep at least 3 axes so chart stays spider-web shaped even with 1-2 subjects.
                                                const axisCount = Math.max(n, 3);
                                                const angleStep = (2 * Math.PI) / axisCount;

                                                const rings = [0.25, 0.5, 0.75, 1.0];

                                                const axisPoints = Array.from({ length: axisCount }, (_, i) => {
                                                    const angle = i * angleStep - Math.PI / 2;
                                                    return {
                                                        angle,
                                                        axisX: cx + maxR * Math.cos(angle),
                                                        axisY: cy + maxR * Math.sin(angle),
                                                    };
                                                });

                                                const dataPoints = axisPoints.map((axis, i) => {
                                                    const pct = items[i]?.pct ?? 0;
                                                    const r = (pct / 100) * maxR;
                                                    return {
                                                        x: cx + r * Math.cos(axis.angle),
                                                        y: cy + r * Math.sin(axis.angle),
                                                        pct,
                                                    };
                                                });

                                                const polygonPoints = dataPoints.map((p) => `${p.x},${p.y}`).join(' ');

                                                return (
                                                    <>
                                                        {/* Background rings */}
                                                        {rings.map((r, i) => (
                                                            <polygon
                                                                key={i}
                                                                points={Array.from({ length: axisCount }, (_, j) => {
                                                                    const angle = j * angleStep - Math.PI / 2;
                                                                    return `${cx + maxR * r * Math.cos(angle)},${cy + maxR * r * Math.sin(angle)}`;
                                                                }).join(' ')}
                                                                fill="none"
                                                                stroke="rgba(148,163,184,0.5)"
                                                                strokeWidth="1.2"
                                                            />
                                                        ))}

                                                        {/* Axis lines */}
                                                        {axisPoints.map((p, i) => (
                                                            <line key={i} x1={cx} y1={cy} x2={p.axisX} y2={p.axisY} stroke="rgba(148,163,184,0.45)" strokeWidth="1" />
                                                        ))}

                                                        {/* Data polygon */}
                                                        <polygon
                                                            points={polygonPoints}
                                                            fill="rgba(99, 102, 241, 0.2)"
                                                            stroke="#6366f1"
                                                            strokeWidth="2"
                                                        />

                                                        {/* Data points */}
                                                        {dataPoints.map((p, i) => (
                                                            <circle key={i} cx={p.x} cy={p.y} r="4" fill="#6366f1" stroke="white" strokeWidth="2" />
                                                        ))}

                                                        {/* Labels */}
                                                        {items.map((item, i) => {
                                                            const angle = axisPoints[i].angle;
                                                            const lx = cx + (maxR + 30) * Math.cos(angle);
                                                            const ly = cy + (maxR + 30) * Math.sin(angle);
                                                            // Truncate long names
                                                            const shortName = item.name.length > 15 ? item.name.slice(0, 13) + '...' : item.name;
                                                            return (
                                                                <text
                                                                    key={i}
                                                                    x={lx}
                                                                    y={ly}
                                                                    textAnchor="middle"
                                                                    dominantBaseline="middle"
                                                                    className="fill-gray-600 dark:fill-gray-400"
                                                                    style={{ fontSize: '10px', fontWeight: 600 }}
                                                                >
                                                                    {shortName}
                                                                    <tspan x={lx} dy="12" className="fill-indigo-500" style={{ fontSize: '9px' }}>{item.pct}%</tspan>
                                                                </text>
                                                            );
                                                        })}

                                                        {/* Center ring percentage labels */}
                                                        {rings.map((r, i) => (
                                                            <text
                                                                key={i}
                                                                x={cx + 5}
                                                                y={cy - maxR * r + 4}
                                                                className="fill-gray-400"
                                                                style={{ fontSize: '8px' }}
                                                            >
                                                                {Math.round(r * 100)}%
                                                            </text>
                                                        ))}
                                                    </>
                                                );
                                            })()}
                                        </svg>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center py-8 text-gray-400">
                                    <Trophy size={32} className="mx-auto mb-2 opacity-20" />
                                    <p className="text-sm">No test results yet. Take some tests to see your radar!</p>
                                </div>
                            )}

                            {/* Stats Table */}
                            {profileData.length > 0 && (
                                <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
                                    <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-3">All Subjects</h3>
                                    <div className="space-y-2 max-h-[200px] overflow-y-auto">
                                        {profileData.sort((a, b) => b.pct - a.pct).map((item, idx) => (
                                            <div key={idx} className="flex items-center gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex justify-between items-center mb-1">
                                                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">{item.name}</span>
                                                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{item.pct}%</span>
                                                    </div>
                                                    <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full transition-all duration-500"
                                                            style={{
                                                                width: `${item.pct}%`,
                                                                background: item.pct >= 85 ? '#22c55e' : item.pct >= 70 ? '#3b82f6' : item.pct >= 50 ? '#eab308' : '#ef4444'
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Reset Progress */}
                            <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700">
                                <button
                                    onClick={async () => {
                                        if (!confirm('Haqiqatan ham barcha progressingizni tozalamoqchimisiz? Bu amalni qaytarib bo\'lmaydi!')) return;
                                        try {
                                            // Delete leaderboard entries
                                            await fetch(`/api/leaderboard?name=${encodeURIComponent(userName)}`, { method: 'DELETE' });
                                            // Reset local state
                                            setUserStars(0);
                                            setUnlockedLeagues([]);
                                            setProfileData([]);
                                            localStorage.setItem('examApp_userStars', '0');
                                            localStorage.setItem('examApp_unlockedLeagues', '[]');
                                            addToast('Reset', 'Progress has been cleared!', 'info');
                                            setShowProfile(false);
                                        } catch (e) {
                                            console.error('Reset error', e);
                                            addToast('Error', 'Failed to reset progress', 'error');
                                        }
                                    }}
                                    className="w-full py-2.5 rounded-xl border-2 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 font-semibold text-sm hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2"
                                >
                                    <RefreshCcw size={16} /> Reset All Progress
                                </button>
                                <p className="text-[10px] text-gray-400 text-center mt-2">Bu barcha natijalaringiz va yulduzlaringizni o'chiradi</p>
                            </div>
                        </div>
                    </div>
                )}

                {showDonateModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                        <div className="lg-panel rounded-3xl max-w-sm w-full p-6 relative overflow-hidden">
                            {/* Decorative Background */}
                            <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-br from-rose-500 to-pink-600 opacity-10 rounded-b-[3rem] pointer-events-none" />

                            <button
                                onClick={() => setShowDonateModal(false)}
                                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors z-50"
                            >
                                <XCircle size={24} />
                            </button>

                            <div className="relative z-10 text-center">
                                <div className="bg-rose-100 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-rose-600 ring-4 ring-rose-50">
                                    <Heart size={32} className="fill-rose-500 animate-pulse" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2">Loyiha Rivojiga Hissa Qo'shing</h2>
                                <p className="text-gray-500 text-sm mb-6">
                                    Agar ushbu loyiha sizga foydali bo'lgan bo'lsa, o'z minnatdorchiligingizni bildirishingiz mumkin.
                                </p>

                                <div className="space-y-3 text-left">
                                    {/* TBC Bank Card */}
                                    <div
                                        className="relative w-full aspect-[1.586/1] rounded-xl shadow-lg group cursor-pointer hover:scale-[1.02] transition-transform duration-300 select-none overflow-hidden bg-gray-900"
                                        onClick={() => {
                                            navigator.clipboard.writeText('9860356624152985');
                                            setCardCopied(true);
                                            setTimeout(() => setCardCopied(false), 2000);
                                        }}
                                    >
                                        <img
                                            src="/card.webp"
                                            alt="Bank Card"
                                            className="absolute inset-0 w-full h-full object-cover"
                                        />

                                        {/* Dark Overlay for reliability if image is too bright */}
                                        <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors"></div>

                                        <div className="flex flex-col justify-between h-full relative z-10 p-5">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-lg tracking-wider text-white drop-shadow-md">TBC BANK</span>
                                                </div>
                                                <span className={clsx(
                                                    "text-[10px] px-2 py-1 rounded-md transition-colors duration-300 font-medium flex items-center gap-1 backdrop-blur-md shadow-sm border border-white/20",
                                                    cardCopied ? "bg-green-500 text-white" : "bg-black/40 text-white"
                                                )}>
                                                    {cardCopied ? (
                                                        <>
                                                            <CheckCircle2 size={12} />
                                                            Nusxalandi
                                                        </>
                                                    ) : "Nusxalash"}
                                                </span>
                                            </div>

                                            <div className="flex flex-col items-center justify-center flex-1 my-2">
                                                <div className="font-mono text-xl sm:text-2xl tracking-[0.14em] drop-shadow-md text-white whitespace-nowrap">
                                                    9860 3566 2415 2985
                                                </div>
                                            </div>

                                            <div className="flex justify-between items-end">
                                                <div className="flex flex-col">
                                                    <span className="text-[8px] text-white/80 uppercase tracking-widest mb-0.5">Card Holder</span>
                                                    <div className="text-sm font-medium uppercase tracking-widest text-shadow text-white">Maxmudbek Muzaffarov</div>
                                                </div>
                                                <div className="mb-0.5">
                                                    {/* Humo Logo text fallback or icon */}
                                                    <span className="font-bold italic text-xl tracking-widest text-white/90 drop-shadow-md">HUMO</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Payment Method Selection & QR Code */}
                                <div className="mt-6">
                                    <div className="flex bg-gray-100 p-1 rounded-xl mb-4">
                                        {['payme', 'click', 'uzum'].map((method) => (
                                            <button
                                                key={method}
                                                onClick={() => setPaymentMethod(method)}
                                                className={clsx(
                                                    "flex-1 py-2 rounded-lg text-sm font-semibold capitalize transition-all duration-200",
                                                    paymentMethod === method
                                                        ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-sm"
                                                        : "text-gray-500 hover:text-gray-700"
                                                )}
                                            >
                                                {method}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="bg-white dark:bg-gray-800 border-2 border-dashed border-gray-200 rounded-xl p-4 flex flex-col items-center justify-center relative group min-h-[180px]">
                                        <div className="w-40 h-40 bg-gray-50 dark:bg-gray-950 rounded-lg flex items-center justify-center mb-2 overflow-hidden shadow-inner relative">
                                            {/* Default Placeholder Icon if image fails to load */}
                                            <div className="absolute inset-0 flex items-center justify-center z-0">
                                                <Smartphone className="text-gray-300 w-12 h-12" />
                                            </div>

                                            {/* Actual QR Image - Place files named qr-payme.jpg, qr-click.jpg, qr-uzum.jpg in public folder */}
                                            <img
                                                key={paymentMethod}
                                                src={`/qr-${paymentMethod}.jpg`}
                                                alt={`${paymentMethod} QR`}
                                                className="w-full h-full object-cover relative z-10"
                                                onError={(e) => e.currentTarget.style.display = 'none'} // Hide if not found
                                            />
                                        </div>
                                        <p className="text-sm font-medium text-gray-600">Scan to pay via <span className="capitalize font-bold text-gray-800 dark:text-gray-200">{paymentMethod}</span></p>
                                        <p className="text-[10px] text-gray-400 mt-1">Camera to'g'rilang</p>
                                    </div>
                                </div>

                                <p className="text-xs text-gray-400 mt-6">
                                    Sizning yordamingiz server xarajatlari va yangi testlar qo'shish uchun sarflanadi. Rahmat! ❤️
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {showUploadModal && canUploadTests && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
                        <div className="lg-panel rounded-3xl max-w-md w-full p-6 relative">
                            <button onClick={() => setShowUploadModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                                <XCircle size={24} />
                            </button>
                            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 mb-4 flex items-center gap-2">
                                <Upload className="text-blue-600" /> Upload Test
                            </h2>

                            {/* Mode Switcher */}
                            <div className="relative grid grid-cols-3 gap-2 mb-6 bg-gray-100 dark:bg-gray-900 p-1 rounded-lg overflow-hidden">
                                <motion.div
                                    className="absolute top-1 left-1 bottom-1 rounded-md bg-white dark:bg-gray-700 shadow-sm"
                                    style={{ width: 'calc(33.33% - 0.25rem)' }}
                                    animate={{ x: uploadMode === 'manual' ? '0%' : uploadMode === 'file' ? '100%' : '200%' }}
                                    transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.5 }}
                                />
                                <button
                                    onClick={() => handleUploadModeChange('manual')}
                                    className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
                                        uploadMode === 'manual'
                                            ? 'text-blue-600 dark:text-blue-400'
                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                    } relative z-10`}
                                >
                                    <ListPlus size={14} className="inline mr-1" /> Create
                                </button>
                                <button
                                    onClick={() => handleUploadModeChange('file')}
                                    className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
                                        !isGodmode && !hasAdminRights ? 'hidden' :
                                        uploadMode === 'file'
                                            ? 'text-blue-600 dark:text-blue-400'
                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                    } relative z-10`}
                                >
                                    JSON File
                                </button>
                                <button
                                    onClick={() => handleUploadModeChange('text')}
                                    className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
                                        uploadMode === 'text'
                                            ? 'text-blue-600 dark:text-blue-400'
                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                    } relative z-10`}
                                >
                                    <Sparkles size={14} className="inline mr-1" /> AI Generate
                                </button>
                            </div>

                            {uploadMode === 'manual' ? (
                                <TestCreator
                                    folders={folders}
                                    userId={userId}
                                    isGodmode={isGodmode}
                                    onClose={() => setShowUploadModal(false)}
                                    onUploaded={() => { fetchTests(); setShowUploadModal(false); }}
                                />
                            ) : (
                            <AnimatePresence mode="wait" custom={uploadModeDirection} initial={false}>
                                {uploadMode === 'file' ? (
                                <motion.form
                                    key="upload-file-mode"
                                    onSubmit={handleUploadSubmit}
                                    custom={uploadModeDirection}
                                    initial={{ x: uploadModeDirection > 0 ? -42 : 42, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: uploadModeDirection > 0 ? 42 : -42, opacity: 0 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Select Subject</label>
                                    <input
                                        list="upload-subject-options"
                                        className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none mb-4 bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100"
                                        value={uploadFolder}
                                        onChange={(e) => setUploadFolder(e.target.value)}
                                        placeholder="Choose subject or type new name"
                                    />
                                    <datalist id="upload-subject-options">
                                        <option value="">General (Root)</option>
                                        {folders.map(f => (
                                            <option key={f} value={f}>{f}</option>
                                        ))}
                                    </datalist>

                                    <div className="flex justify-between items-center mb-1">
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-100">Upload Method</label>
                                        <button type="button" onClick={() => setShowJsonGuideModal(true)} className="text-xs text-blue-600 hover:text-blue-500 hover:underline flex items-center gap-1">
                                            <Info size={14} /> JSON Guide & Template
                                        </button>
                                    </div>
                                    <div className="flex bg-gray-100 dark:bg-gray-900 rounded-lg p-1 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setJsonUploadMethod('file')}
                                            className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all flex items-center justify-center gap-2 ${jsonUploadMethod === 'file' ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                                        >
                                            <Upload size={16} /> File
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setJsonUploadMethod('paste')}
                                            className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all flex items-center justify-center gap-2 ${jsonUploadMethod === 'paste' ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
                                        >
                                            <ClipboardPaste size={16} /> Paste Code
                                        </button>
                                    </div>

                                    {jsonUploadMethod === 'file' ? (
                                        <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:bg-gray-50 dark:bg-gray-950 transition-colors mb-6 relative">
                                            <input
                                                type="file"
                                                name="fileInput"
                                                accept=".json"
                                                required
                                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                            />
                                            <Upload className="mx-auto text-gray-400 mb-2" />
                                            <p className="text-sm text-gray-500">Click or Drag JSON file here</p>
                                        </div>
                                    ) : (
                                        <div className="mb-6">
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Test Name</label>
                                            <input
                                                type="text"
                                                className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none mb-4 bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100"
                                                placeholder="e.g. Exam Test"
                                                value={testName}
                                                onChange={(e) => setTestName(e.target.value)}
                                                required
                                            />
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">JSON Content</label>
                                            <div className="relative">
                                                <textarea
                                                    className="w-full px-4 py-3 pb-12 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100 min-h-[160px] font-mono text-xs resize-y"
                                                    placeholder="Paste your JSON string here..."
                                                    value={jsonPasteContent}
                                                    onChange={(e) => setJsonPasteContent(e.target.value)}
                                                    required
                                                />
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            const text = await navigator.clipboard.readText();
                                                            setJsonPasteContent(text);
                                                            addToast('Success', 'Pasted from clipboard!', 'success');
                                                        } catch (err) {
                                                            alert('Pasting failed. Please manually paste if your browser blocks clipboard access.');
                                                        }
                                                    }}
                                                    className="absolute bottom-3 right-3 bg-gray-800 text-white p-2 rounded hover:bg-gray-700 shadow-md transition-colors flex items-center justify-center gap-1 text-xs"
                                                    title="Paste from clipboard"
                                                >
                                                    <ClipboardPaste size={16} /> Paste
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <div className="mb-4">
                                        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-100 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={isPrivateUpload}
                                                onChange={(e) => setIsPrivateUpload(e.target.checked)}
                                                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                            />
                                            Private Test (Require Password)
                                        </label>
                                        {isPrivateUpload && (
                                            <input
                                                type="text"
                                                placeholder="Enter test password"
                                                value={uploadPassword}
                                                onChange={(e) => setUploadPassword(e.target.value)}
                                                required={isPrivateUpload}
                                                className="w-full px-4 py-3 mt-2 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100"
                                            />
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors"
                                    >
                                        Upload Test
                                    </button>
                                </motion.form>
                            ) : (
                                <motion.form
                                    key="upload-text-mode"
                                    onSubmit={handleGenerateSubmit}
                                    custom={uploadModeDirection}
                                    initial={{ x: uploadModeDirection > 0 ? 42 : -42, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: uploadModeDirection > 0 ? -42 : 42, opacity: 0 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Test Name</label>
                                    <input
                                        type="text"
                                        className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none mb-4 bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100"
                                        placeholder="e.g. History Final Exam"
                                        value={testName}
                                        onChange={(e) => setTestName(e.target.value)}
                                        required
                                    />

                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Select Subject</label>
                                    <input
                                        list="upload-subject-options"
                                        className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none mb-4 bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100"
                                        value={uploadFolder}
                                        onChange={(e) => setUploadFolder(e.target.value)}
                                        placeholder="Choose subject or type new name"
                                    />
                                    <datalist id="upload-subject-options">
                                        <option value="">General (Root)</option>
                                        {folders.map(f => (
                                            <option key={f} value={f}>{f}</option>
                                        ))}
                                    </datalist>

                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Lecture/Topic Content</label>
                                    <textarea
                                        className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500 outline-none mb-6 bg-white dark:bg-gray-900/70 text-gray-900 dark:text-gray-100 min-h-[150px] resize-y"
                                        placeholder="Paste your lecture notes, article, or topic summary here (or upload file below)..."
                                        value={lectureText}
                                        onChange={(e) => setLectureText(e.target.value)}
                                    />

                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-100 mb-1">Or Upload Document (doc, docx, pdf, txt, md, rtf)</label>
                                    <div className="border border-dashed border-gray-300 rounded-lg p-4 mb-6 bg-gray-50 dark:bg-gray-950">
                                        <input
                                            ref={lectureFileInputRef}
                                            id="lecture-file-input"
                                            type="file"
                                            accept=".doc,.docx,.pdf,.txt,.md,.rtf"
                                            onChange={(e) => {
                                                const picked = e.target.files?.[0] || null;
                                                setLectureFile(picked);
                                            }}
                                            className="hidden"
                                        />
                                        <div className="flex items-center justify-center gap-3 text-center">
                                            <p
                                                className="text-xs text-gray-600 dark:text-gray-300 leading-none truncate max-w-[180px]"
                                                title={lectureFile ? lectureFile.name : 'No file selected'}
                                            >
                                                {lectureFile ? `Selected: ${lectureFile.name}` : 'No file selected'}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => lectureFileInputRef.current?.click()}
                                                className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                                            >
                                                Choose file
                                            </button>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isGenerating}
                                        className={`w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 ${isGenerating ? 'opacity-70 cursor-wait' : ''}`}
                                    >
                                        {isGenerating ? (
                                            <>
                                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                Generating...
                                            </>
                                        ) : (
                                            <>
                                                <Sparkles size={18} /> Generate & Upload
                                            </>
                                        )}
                                    </button>
                                </motion.form>
                            )}
                            </AnimatePresence>
                            )}
                        </div>
                    </div>
                )}

                {view === 'list' && (
                    <div className="flex flex-col lg:flex-row gap-6 items-start">
                        {/* Main Content */}
                        <div className="transition-all duration-500 ease-in-out space-y-8 flex-1 w-full min-w-0">
                            <section>
                                <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                                    <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                                        <span className="p-2 rounded-xl lg-subpanel border text-sky-600 dark:text-sky-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
                                            <List size={18} />
                                        </span>
                                        Available Tests
                                    </h2>
                                    <div className="flex items-center gap-2.5">
                                        <Link
                                            href="/timetable"
                                            className="lg-cta-emerald px-4 py-2 rounded-full flex items-center gap-2 text-sm font-semibold transition-all"
                                        >
                                            <Calendar size={15} /> Timetable
                                        </Link>
                                        <button
                                            onClick={() => {
                                                if (!canUploadTests) {
                                                    addToast('Upload disabled', 'Test upload is temporarily disabled.', 'info');
                                                    return;
                                                }
                                                playStartSound();
                                                setUploadFolder(folders[0] || '');
                                                setShowUploadModal(true);
                                            }}
                                            disabled={!canUploadTests}
                                            title={!canUploadTests ? 'Upload is temporarily disabled' : 'Upload a new test'}
                                            className={clsx(
                                                "lg-cta-primary px-4 py-2 rounded-full flex items-center gap-2 text-sm font-semibold transition-all",
                                                !canUploadTests && "opacity-50 cursor-not-allowed"
                                            )}
                                        >
                                            <Upload size={15} /> Upload Test
                                        </button>
                                    </div>
                                </div>

                                {/* Filter and Sort Row */}
                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
                                    {/* University Segmented Glass Rail */}
                                    {universities.length > 0 ? (
                                        <div className="inline-flex items-center gap-1 lg-subpanel border p-1 rounded-2xl backdrop-blur-md overflow-x-auto max-w-full scrollbar-hide no-scrollbar">
                                            {universities.map(uni => (
                                                <button
                                                    key={uni}
                                                    onClick={() => {
                                                        setSelectedUniversity(uni);
                                                        setSelectedDirection('All');
                                                    }}
                                                    className={clsx(
                                                        "px-3.5 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all",
                                                        selectedUniversity === uni
                                                            ? "lg-pill-active text-sky-700 dark:text-sky-200"
                                                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.06]"
                                                    )}
                                                >
                                                    {uni}
                                                </button>
                                            ))}
                                        </div>
                                    ) : <div></div>}

                                    {/* Sorting Dropdown */}
                                    <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-auto">
                                        <label htmlFor="testSortOrder" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">Sort by</label>
                                        <select
                                            id="testSortOrder"
                                            value={testSortOrder}
                                            onChange={(e) => setTestSortOrder(e.target.value)}
                                            className="lg-input px-3.5 py-2 rounded-xl outline-none focus:border-sky-400/70 focus:ring-2 focus:ring-sky-500/20 transition-all text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                                        >
                                            <option value="name-asc">Alphabetical (A-Z)</option>
                                            <option value="name-desc">Alphabetical (Z-A)</option>
                                            <option value="created-desc">Newest Added</option>
                                            <option value="updated-desc">Recently Edited</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Direction Filter */}
                                {selectedUniversity !== 'All' && availableDirections.length > 2 && (
                                    <div className="inline-flex items-center gap-1 lg-subpanel border p-1 rounded-full backdrop-blur-md mb-5 overflow-x-auto max-w-full scrollbar-hide no-scrollbar">
                                        {availableDirections.map(dir => (
                                            <button
                                                key={dir}
                                                onClick={() => setSelectedDirection(dir)}
                                                className={clsx(
                                                    "px-3.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all",
                                                    selectedDirection === dir
                                                        ? "lg-pill-active !border-indigo-400/65 !bg-indigo-500/18 text-indigo-700 dark:text-indigo-200"
                                                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                                                )}
                                            >
                                                {dir}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {/* Search & Suggestions */}
                                <div className="relative mb-6" ref={searchSectionRef}>
                                    <div className="relative">
                                        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            type="text"
                                            placeholder="Search tests..."
                                            value={searchQuery}
                                            onChange={(e) => {
                                                setSearchQuery(e.target.value);
                                                setShowSuggestions(true);
                                                setSelectedSuggestionIndex(-1);
                                            }}
                                            onKeyDown={(e) => {
                                                if (!showSuggestions || searchSuggestions.length === 0) return;
                                                
                                                if (e.key === 'ArrowDown') {
                                                    e.preventDefault();
                                                    setSelectedSuggestionIndex(prev => 
                                                        prev < searchSuggestions.length - 1 ? prev + 1 : 0
                                                    );
                                                } else if (e.key === 'ArrowUp') {
                                                    e.preventDefault();
                                                    setSelectedSuggestionIndex(prev => 
                                                        prev > 0 ? prev - 1 : searchSuggestions.length - 1
                                                    );
                                                } else if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    if (selectedSuggestionIndex >= 0) {
                                                        setSearchQuery(searchSuggestions[selectedSuggestionIndex]);
                                                        setShowSuggestions(false);
                                                        setSelectedSuggestionIndex(-1);
                                                    }
                                                } else if (e.key === 'Escape') {
                                                    setShowSuggestions(false);
                                                }
                                            }}
                                            onFocus={() => setShowSuggestions(true)}
                                            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                                            className="lg-input w-full pl-11 pr-10 py-3 rounded-2xl focus:ring-2 focus:ring-sky-500/35 focus:border-sky-400/60 outline-none transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 text-sm"
                                        />
                                        {searchQuery && (
                                            <button 
                                                onClick={() => setSearchQuery('')}
                                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                            >
                                                <X size={16} />
                                            </button>
                                        )}
                                    </div>

                                    {/* Empty State Message for Selected University/Direction */}
                                    {selectedUniversity !== 'All' && filteredDefaultTests.length === 0 && !loading && (
                                        <motion.div 
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            className="mt-4 p-4 rounded-2xl border border-dashed border-white/50 dark:border-white/15 lg-subpanel backdrop-blur-md text-center"
                                        >
                                            <p className="text-gray-500 font-medium">Data (tests) not added yet for this selection.</p>
                                        </motion.div>
                                    )}

                                    <AnimatePresence>
                                        {showSuggestions && searchSuggestions.length > 0 && (
                                            <motion.div
                                                initial={{ opacity: 0, y: -10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -10 }}
                                                className="absolute z-20 w-full mt-2 lg-panel rounded-2xl overflow-hidden"
                                            >
                                                {searchSuggestions.map((suggestion, index) => (
                                                    <button
                                                        key={index}
                                                        onClick={() => {
                                                            setSearchQuery(suggestion);
                                                            setShowSuggestions(false);
                                                        }}
                                                        onMouseEnter={() => setSelectedSuggestionIndex(index)}
                                                        className={clsx(
                                                            "w-full text-left px-4 py-3 transition-colors flex items-center gap-2 text-gray-700 dark:text-gray-200",
                                                            index === selectedSuggestionIndex 
                                                                ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400" 
                                                                : "hover:bg-gray-50 dark:hover:bg-gray-700/50"
                                                        )}
                                                    >
                                                        <Search size={16} className={clsx(
                                                            index === selectedSuggestionIndex ? "text-blue-500" : "text-gray-400"
                                                        )} />
                                                        {suggestion}
                                                    </button>
                                                ))}
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>

                                <div className="space-y-8">
                                    {/* Default Tests Grouped by Category */}
                                    {Object.entries<any[]>(filteredDefaultTests.reduce((acc, test) => {
                                        const category = test.category || 'General';
                                        if (!acc[category]) acc[category] = [];
                                        acc[category].push(test);
                                        return acc;
                                    }, activeDisplayFolders.reduce((acc, f) => ({ ...acc, [f]: [] }), {} as Record<string, any[]>))).sort(([catA, testsA], [catB, testsB]) => {
                                        const hasTestsA = testsA.length > 0;
                                        const hasTestsB = testsB.length > 0;
                                        if (hasTestsA && !hasTestsB) return -1;
                                        if (!hasTestsA && hasTestsB) return 1;

                                        // Use the active display folders array order
                                        const idxA = activeDisplayFolders.indexOf(catA);
                                        const idxB = activeDisplayFolders.indexOf(catB);
                                        
                                        // If both are in folders, preserve that order
                                        if (idxA !== -1 && idxB !== -1) {
                                            return idxA - idxB;
                                        }
                                        // If only one is in folders, prioritize it
                                        if (idxA !== -1) return -1;
                                        if (idxB !== -1) return 1;
                                        
                                        if (testSortOrder === 'name-desc') return catB.localeCompare(catA);
                                        if (testSortOrder === 'updated-desc' || testSortOrder === 'created-desc') {
                                            const timeA = testsA[0] ? new Date(testsA[0].updatedAt || testsA[0].createdAt || 0).getTime() : 0;
                                            const timeB = testsB[0] ? new Date(testsB[0].updatedAt || testsB[0].createdAt || 0).getTime() : 0;
                                            return timeB - timeA;
                                        }
                                        return catA.localeCompare(catB);
                                    }).filter(([, categoryTests]) => categoryTests.length > 0).map(([category, categoryTests]) => (
                                        <LiquidGlass
                                            key={category}
                                            disabled={isLowPerformance}
                                            interactive={!isMediumPerformance}
                                            mode="standard"
                                            displacementScale={38}
                                            blurPx={10}
                                            saturation={180}
                                            tintClassName="bg-white/16 dark:bg-slate-900/42"
                                            className="rounded-[28px] border border-white/70 dark:border-white/15 shadow-[0_10px_32px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_42px_-12px_rgba(15,23,42,0.22)] p-5 md:p-6 transition-all duration-300"
                                            contentClassName="relative z-10"
                                            backdropContent={
                                                !isLowPerformance ? (
                                                    <>
                                                        <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-400/12 rounded-full blur-3xl animate-blob" />
                                                        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-sky-500/14 rounded-full blur-3xl animate-blob animation-delay-2000" />
                                                    </>
                                                ) : null
                                            }
                                        >
                                            <div className="flex items-center justify-between gap-3 mb-5">
                                                <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
                                                    <span className="bg-gradient-to-br from-amber-400/20 to-orange-500/15 border border-amber-400/35 text-amber-600 dark:text-amber-300 p-2.5 rounded-2xl backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
                                                        <Folder size={18} />
                                                    </span>
                                                    {category}
                                                </h3>
                                                <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full lg-subpanel border text-slate-600 dark:text-slate-300">
                                                    {categoryTests.length} {categoryTests.length === 1 ? 'test' : 'tests'}
                                                </span>
                                            </div>
                                            <div className="grid md:grid-cols-2 gap-4 items-start">
                                                {categoryTests.length > 0 ? categoryTests.map(test => {
                                                    const isCommunity = test.type === 'uploaded';
                                                    const badgeLabel = isCommunity ? "Community" : "Official";
                                                    const badgeColor = isCommunity
                                                        ? "bg-emerald-400/15 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35"
                                                        : "bg-sky-400/15 dark:bg-sky-400/12 text-sky-700 dark:text-sky-300 border border-sky-400/35";

                                                    // Check if Updated recently (within 1 day)
                                                    const isUpdated = test.updatedAt && (Date.now() - new Date(test.updatedAt).getTime() < 1 * 24 * 60 * 60 * 1000);
                                                    
                                                    // Check if New recently (within 1 day)
                                                    const isNew = test.createdAt && (Date.now() - new Date(test.createdAt).getTime() < 2 * 24 * 60 * 60 * 1000);

                                                    // Check unlock status - also check with common base patterns
                                                    const testIsUnlocked = allPremiumUnlocked || (test.isPremium && (
                                                        unlockedTests.has(test.id) ||
                                                        unlockedTests.has(`${test.id}_en`) ||
                                                        unlockedTests.has(`${test.id}_uz`)
                                                    ));

                                                    return (
                                                        <TestCard
                                                            key={test.id}
                                                            test={test}
                                                            activeUsers={globalActiveUsers}
                                                            onStart={(t) => startTest(t || test)}
                                                            onDelete={handleDeleteTest}
                                                            onEdit={handleEditTestOpen}
                                                            badge={badgeLabel}
                                                            badgeColor={badgeColor}
                                                            isUpdated={isUpdated}
                                                            isNew={isNew}
                                                            hasProgress={!!savedProgress[test.id]}
                                                            isLocked={test.isPremium && !testIsUnlocked}
                                                            isUnlocked={test.isPremium && testIsUnlocked}
                                                            isGodmode={hasAdminRights}
                                                            userName={userName}
                                                            currentUserId={userId}
                                                            isLowPerformance={isLowPerformance}
                                                            isMediumPerformance={isMediumPerformance}
                                                        />
                                                    );
                                                }) : (
                                                    <div className="col-span-2 text-center py-8 text-gray-400 text-sm italic border-2 border-dashed border-white/40 dark:border-white/10 rounded-xl">
                                                        No tests available in this subject.{" "}
                                                        {canUploadTests ? (
                                                            <button
                                                                onClick={() => {
                                                                    setUploadFolder(category);
                                                                    setShowUploadModal(true);
                                                                }}
                                                                className="text-blue-500 hover:underline"
                                                            >
                                                                Upload one?
                                                            </button>
                                                        ) : (
                                                            <span className="text-gray-400">Upload disabled</span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </LiquidGlass>
                                    ))}

                                    {/* Uploaded Tests */}
                                    {filteredUploadedTests.length > 0 && (
                                        <LiquidGlass
                                            disabled={isLowPerformance}
                                            interactive={!isMediumPerformance}
                                            mode="standard"
                                            displacementScale={38}
                                            blurPx={10}
                                            saturation={180}
                                            tintClassName="bg-white/16 dark:bg-slate-900/42"
                                            className="rounded-[28px] border border-white/70 dark:border-white/15 shadow-[0_10px_32px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_42px_-12px_rgba(15,23,42,0.22)] p-5 md:p-6 transition-all duration-300"
                                            contentClassName="relative z-10"
                                            backdropContent={
                                                !isLowPerformance ? (
                                                    <>
                                                        <div className="absolute -top-24 -left-24 w-72 h-72 bg-sky-500/14 rounded-full blur-3xl animate-blob" />
                                                        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-cyan-500/14 rounded-full blur-3xl animate-blob animation-delay-2000" />
                                                    </>
                                                ) : null
                                            }
                                        >
                                            <div className="flex items-center justify-between gap-3 mb-5">
                                                <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
                                                    <span className="bg-gradient-to-br from-sky-400/20 to-indigo-500/15 border border-sky-400/35 text-sky-600 dark:text-sky-300 p-2.5 rounded-2xl backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
                                                        <Upload size={18} />
                                                    </span>
                                                    Uploaded / Community
                                                </h3>
                                                <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full lg-subpanel border text-slate-600 dark:text-slate-300">
                                                    {filteredUploadedTests.length} {filteredUploadedTests.length === 1 ? 'test' : 'tests'}
                                                </span>
                                            </div>
                                            <div className="grid md:grid-cols-2 gap-4 items-start">
                                                {filteredUploadedTests.map(test => (
                                                    <TestCard
                                                        key={test.id}
                                                        test={test}
                                                        activeUsers={globalActiveUsers}
                                                        onStart={(t) => startTest(t || test)}
                                                        onDelete={handleDeleteTest}
                                                        onEdit={handleEditTestOpen}
                                                        badge="Community"
                                                        badgeColor="bg-emerald-400/15 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35"
                                                        hasProgress={!!savedProgress[test.id]}
                                                        isLocked={false}
                                                        isUnlocked={false}
                                                        isGodmode={hasAdminRights}
                                                        userName={userName}
                                                        currentUserId={userId}
                                                        isLowPerformance={isLowPerformance}
                                                        isMediumPerformance={isMediumPerformance}
                                                    />
                                                ))}
                                            </div>
                                        </LiquidGlass>
                                    )}

                                    {filteredDefaultTests.length === 0 && filteredUploadedTests.length === 0 && (
                                        <LiquidGlass
                                            disabled={isLowPerformance}
                                            interactive={false}
                                            mode="standard"
                                            blurPx={14}
                                            tintClassName="bg-white/38 dark:bg-slate-900/42"
                                            className="col-span-2 p-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-white/50 dark:border-white/15 rounded-[28px] shadow-[0_12px_36px_-10px_rgba(15,23,42,0.18)]"
                                            contentClassName="relative z-10"
                                        >
                                            No tests available. Upload one to get started.
                                        </LiquidGlass>
                                    )}
                                </div>
                            </section>

                            {/* Leaderboard Section */}
                            <LiquidGlass
                                as="section"
                                disabled={isLowPerformance}
                                interactive={!isMediumPerformance}
                                mode="standard"
                                displacementScale={40}
                                blurPx={10}
                                    saturation={180}
                                    tintClassName="bg-white/18 dark:bg-slate-900/45"
                                    className="rounded-[28px] border border-white/70 dark:border-white/15 shadow-[0_10px_32px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_42px_-12px_rgba(15,23,42,0.22)] p-6 transition-all duration-300"
                                backdropContent={
                                    !isLowPerformance ? (
                                        <>
                                            <div className="absolute -top-32 -right-32 w-80 h-80 bg-amber-400/15 rounded-full blur-3xl animate-blob" />
                                            <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-orange-500/15 rounded-full blur-3xl animate-blob animation-delay-4000" />
                                        </>
                                    ) : null
                                }
                            >

                                <div className="relative z-10 flex flex-col md:flex-row items-center justify-between mb-6 gap-4">
                                    <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                                        <span className="p-2 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-500 dark:text-amber-300 backdrop-blur-md">
                                            <Trophy size={18} />
                                        </span>
                                        Leaderboard
                                    </h2>

                                    <div className="flex flex-wrap justify-center items-center gap-3">
                                        <button
                                            onClick={() => setShowAchievements(true)}
                                            className="lg-pill flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-all text-gray-700 dark:border-orange-400/40 dark:text-orange-400 hover:text-orange-600"
                                        >
                                            <Crown size={14} /> Achievements Rules
                                        </button>

                                        <div className="flex flex-col gap-2">
                                            <div className="flex justify-center gap-1.5 lg-subpanel p-1 rounded-xl border backdrop-blur-md">
                                                {['today', '3days', '7days', 'all'].map((p) => (
                                                    <button
                                                        key={p}
                                                        onClick={() => setFilterPeriod(p)}
                                                        className={clsx(
                                                            "px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide transition-all",
                                                            filterPeriod === p
                                                                ? "lg-pill-active text-blue-600 dark:text-blue-300"
                                                                : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                                                        )}
                                                    >
                                                        {p === 'all' ? 'All Time' : p === '3days' ? '3 Days' : p === '7days' ? '7 Days' : 'Today'}
                                                    </button>
                                                ))}
                                            </div>

                                            {/* Location Filter */}
                                            <div className="flex justify-center gap-1.5 lg-subpanel p-1 rounded-xl border backdrop-blur-md self-end">
                                                {['global', 'country', 'region'].map((loc) => (
                                                    <button
                                                        key={loc}
                                                        onClick={() => setLeaderboardLocation(loc)}
                                                        disabled={!userLocation && loc !== 'global'}
                                                        className={clsx(
                                                            "px-4 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide transition-all flex items-center gap-1",
                                                            leaderboardLocation === loc
                                                                ? "lg-pill-active !border-purple-400/70 !bg-purple-500/15 text-purple-600 dark:text-purple-300"
                                                                : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100",
                                                            (!userLocation && loc !== 'global') && "opacity-50 cursor-not-allowed"
                                                        )}
                                                        title={(!userLocation && loc !== 'global') ? "Location not available" : ""}
                                                    >
                                                        {loc === 'global' ? <span>🌍 Global</span> : 
                                                         loc === 'country' ? <span>🏳️ {userLocation?.country_code || 'Country'}</span> : 
                                                         <span>📍 {userLocation?.region || 'Region'}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {leaderboard.length === 0 ? (
                                    <div className="relative z-10 text-center py-8 text-gray-400 italic">No results yet. Be the first!</div>
                                ) : (
                                    <div className="auto-hide-scroll relative z-10 overflow-x-auto transition-all">
                                        <table className="w-full text-center table-fixed min-w-[800px]">
                                            <thead>
                                                <tr className="border-b border-gray-100 dark:border-gray-800/50 text-xs uppercase text-gray-400 font-semibold tracking-wider">
                                                    <th className="pb-3 w-16 px-1">Rank</th>
                                                    <th className="pb-3 w-48 px-2">User</th>
                                                    <th className="pb-3 w-32 px-2">Title</th>
                                                    <th className="pb-3 px-2">Test</th>
                                                    <th className="pb-3 w-24 px-2">Mode</th>
                                                    <th className="pb-3 w-24 px-2">Time</th>
                                                    <th className="pb-3 w-24 px-2">Duration</th>
                                                    <th className="pb-3 w-24 px-2 text-right">Score</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
                                                {leaderboard.map((entry, idx) => {
                                                    const percentage = (entry.score / entry.total) * 100;
                                                    const league = getLeague(entry.score, entry.total, entry.difficulty, entry.duration, entry.questions, entry.answers);

                                                    const diffConfig = DIFFICULTIES.find(d => d.id === (entry.difficulty || 'easy')) || DIFFICULTIES[0];
                                                    const DiffIcon = diffConfig.icon;

                                                    const LeagueIcon = league.icon;
                                                    return (
                                                        <tr key={idx} className={clsx("transition-all", league.rowClass)}>
                                                            <td className="py-4 px-2 flex justify-center">
                                                                {idx < 3 ? (
                                                                    <div className={clsx(
                                                                        "w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold backdrop-blur-md border shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]",
                                                                        idx === 0 ? "bg-amber-400/20 text-amber-700 dark:text-amber-300 border-amber-400/45" :
                                                                            idx === 1 ? "bg-slate-300/25 dark:bg-slate-400/15 text-slate-700 dark:text-slate-200 border-slate-400/40" :
                                                                                "bg-orange-400/20 text-orange-700 dark:text-orange-300 border-orange-400/40"
                                                                    )}>
                                                                        {idx + 1}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-gray-400 font-mono text-sm">#{idx + 1}</span>
                                                                )}
                                                            </td>
                                                            <td className="py-3 px-2">
                                                                <div className="flex flex-col items-center">
                                                                    {league.name === 'Mythic' ? (
                                                                        <span className="text-base font-extrabold flex justify-center">
                                                                            {entry.name.split('').map((char, i) => (
                                                                                <span key={i} className="mythic-blood relative inline-block mx-[0.5px]">
                                                                                    {char === ' ' ? '\u00A0' : char}
                                                                                </span>
                                                                            ))}
                                                                        </span>
                                                                    ) : (
                                                                        <span className={clsx("text-base font-medium", league.textClass)}>
                                                                            {entry.name}
                                                                        </span>
                                                                    )}
                                                                    {entry.country && String(entry.country).toLowerCase() !== 'unknown' && (
                                                                        <span className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/70 px-1.5 py-0.5 rounded border border-gray-100 dark:border-gray-700/50 mt-1">
                                                                            {entry.country}
                                                                            {entry.region && String(entry.region).toLowerCase() !== 'unknown'
                                                                                ? ` · ${entry.region.split('-')[1] || entry.region}`
                                                                                : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-2">
                                                                {league.name === 'Mythic' ? (
                                                                    <span className={clsx(
                                                                        "inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm font-semibold mx-auto",
                                                                        league.badgeClass,
                                                                        "animate-pulse" // Added pulse here
                                                                    )}>
                                                                        <Trophy size={12} className="text-[#ff0000] drop-shadow-sm" />
                                                                        {league.name}
                                                                    </span>
                                                                ) : (
                                                                    <span className={clsx("inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm font-semibold mx-auto", league.badgeClass)}>
                                                                        <LeagueIcon size={12} className={percentage === 100 ? "animate-pulse" : ""} />
                                                                        {league.name}
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="py-3 text-sm font-medium px-2">
                                                            <button
                                                                onClick={() => { setView('list'); setSearchQuery(entry.category ? entry.category + ' - ' + entry.testName : entry.testName || ''); setTimeout(() => searchSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}
                                                                className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline transition-colors text-left"
                                                                title="Search for this test"
                                                            >
                                                                {entry.category ? `${entry.category} - ` : ""}{entry.testName}
                                                            </button>
                                                        </td>
                                                            <td className="py-3 px-2">
                                                                <div className={clsx("inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] uppercase font-bold border", diffConfig.bg, diffConfig.color, diffConfig.border)}>
                                                                    <DiffIcon size={10} />
                                                                    {diffConfig.name}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 text-sm text-gray-400 px-2">{timeAgo(entry.date)}</td>
                                                            <td className="py-3 text-sm text-gray-500 font-mono px-2">{formatDuration(entry.duration)}</td>
                                                            <td className="py-3 text-right px-2">
                                                                <span className={clsx(
                                                                    "font-bold text-lg",
                                                                    (() => {
                                                                        const pct = Math.round((entry.score / entry.total) * 100);
                                                                        if (pct >= 90) return "text-emerald-700 dark:text-emerald-400"; // Dark Green
                                                                        if (pct >= 75) return "text-green-500 dark:text-green-400";     // Light Green
                                                                        if (pct >= 60) return "text-yellow-500 dark:text-yellow-400";    // Yellow/Orange
                                                                        if (pct >= 40) return "text-red-400 dark:text-red-400";          // Light Red
                                                                        return "text-red-700 dark:text-red-600";                         // Dark Red
                                                                    })()
                                                                )}>
                                                                    {Math.round((entry.score / entry.total) * 100)}%
                                                                </span>
                                                                <span className="text-gray-400 text-xs ml-1 block">
                                                                    ({formatScore(entry.score)}/{entry.total})
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {/* Pagination Controls */}
                                {filterPeriod === 'all' && leaderboard.length > 0 && (
                                    <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mt-4 text-xs font-medium text-gray-500 border-t border-gray-100 pt-4">
                                        <div className="flex items-center gap-2">
                                            <span>Rows per page:</span>
                                            <select
                                                value={leaderboardLimit}
                                                onChange={(e) => {
                                                    setLeaderboardLimit(Number(e.target.value));
                                                    setLeaderboardPage(1); // Reset to first page
                                                }}
                                                className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded px-2 py-1 outline-none focus:border-blue-500 dark:text-gray-200 transition-colors"
                                            >
                                                {[10, 20, 30, 50, 100].map(n => (
                                                    <option key={n} value={n}>{n}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <span>
                                                {(leaderboardPage - 1) * leaderboardLimit + 1}-{Math.min(leaderboardPage * leaderboardLimit, leaderboardTotal)} of {leaderboardTotal}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    onClick={() => setLeaderboardPage(p => Math.max(1, p - 1))}
                                                    disabled={leaderboardPage === 1}
                                                    className="p-1 hover:bg-gray-100 rounded disabled:opacity-30 transition-colors"
                                                >
                                                    <ChevronLeft size={16} />
                                                </button>
                                                <button
                                                    onClick={() => setLeaderboardPage(p => (p * leaderboardLimit < leaderboardTotal ? p + 1 : p))}
                                                    disabled={leaderboardPage * leaderboardLimit >= leaderboardTotal}
                                                    className="p-1 hover:bg-gray-100 rounded disabled:opacity-30 transition-colors"
                                                >
                                                    <ChevronRight size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </LiquidGlass>
                        </div>

                        {/* Sidebar - Online Users & Schedule */}
                        {/* Sidebar Toggle Handle */}
                        <div className="fixed right-0 top-1/2 -translate-y-1/2 z-[60] hidden lg:block">
                            <button
                                onClick={() => setSidebarExpanded(!sidebarExpanded)}
                                className={clsx(
                                    "lg-pill flex items-center justify-center w-6 h-16 rounded-l-2xl !border-r-0 text-gray-600 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-all",
                                )}
                                title={sidebarExpanded ? "Collapse Sidebar" : "Expand Sidebar"}
                            >
                                {sidebarExpanded ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
                            </button>
                        </div>

                        <div className={clsx("transition-all duration-500 ease-in-out shrink-0 lg:self-stretch", sidebarExpanded ? "w-full lg:w-80 opacity-100" : "w-0 opacity-0 lg:hidden")}>
                            <div className="sidebar-scroll-shell space-y-6 lg:w-80 pr-1 custom-scrollbar lg:sticky lg:overflow-y-auto" style={{ '--sidebar-top': `${sidebarTop}px` } as CSSProperties}>
                                {/* Active Users Widget */}
                                <LiquidGlass
                                    disabled={isLowPerformance}
                                    interactive={!isMediumPerformance}
                                    mode="standard"
                                    displacementScale={40}
                                    blurPx={10}
                                    saturation={180}
                                    tintClassName="bg-white/18 dark:bg-slate-900/45"
                                    className="overflow-hidden rounded-[26px] border border-white/70 dark:border-white/15 shadow-[0_10px_32px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_42px_-12px_rgba(15,23,42,0.22)] p-5"
                                    backdropContent={
                                        !isLowPerformance ? (
                                            <>
                                                <div className="absolute -top-10 -left-10 w-40 h-40 bg-emerald-500/20 rounded-full blur-xl animate-blob" />
                                                <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-teal-500/18 rounded-full blur-xl animate-blob animation-delay-2000" />
                                            </>
                                        ) : null
                                    }
                                >

                                    <div className="relative z-10 flex items-center gap-2.5 mb-4">
                                        <div className="relative">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                            <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full relative"></div>
                                        </div>
                                        <h3 className="font-bold tracking-tight text-slate-900 dark:text-white">Online Users</h3>
                                        <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 ml-auto lg-subpanel px-2.5 py-0.5 rounded-full border backdrop-blur-sm">
                                            {renderableActiveUsers.length}
                                        </span>
                                    </div>

                                    <div className="relative z-10 space-y-3 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
                                        {!isUsersLoaded && renderableActiveUsers.length === 0 ? (
                                            <div className="flex justify-center p-4">
                                                <Loader2 className="animate-spin text-blue-500" size={20} />
                                            </div>
                                        ) : renderableActiveUsers.length === 0 ? (
                                            <p className="text-sm text-gray-400 text-center py-4">No active users.</p>
                                        ) : (
                                            [...renderableActiveUsers]
                                                .sort((a, b) => (a.userId === userId ? -1 : b.userId === userId ? 1 : 0))
                                                .map((user, idx) => {
                                                    const isMe = user.userId === userId;
                                                    return (
                                                        <div key={user.userId || idx} className={clsx(
                                                            "flex items-center gap-3 p-2.5 rounded-2xl transition-all border transform-gpu backdrop-blur-sm",
                                                            isMe
                                                                ? "bg-sky-500/14 dark:bg-sky-500/15 border-sky-400/45 dark:border-sky-400/30"
                                                                : "lg-subpanel border hover:bg-white/60 dark:hover:bg-white/[0.08]"
                                                        )}>
                                                            <div className={clsx(
                                                                "w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border backdrop-blur-sm shrink-0",
                                                                isMe
                                                                    ? "bg-sky-500/85 text-white border-sky-300/60 shadow-sm animate-float"
                                                                    : "bg-indigo-400/18 dark:bg-indigo-400/20 text-indigo-700 dark:text-indigo-200 border-indigo-400/35"
                                                            )}>
                                                                {isMe ? <User size={14} /> : (user.name || '?').charAt(0).toUpperCase()}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-center gap-1">
                                                                    <div className="flex items-center gap-1.5 truncate">
                                                                        {user.stars !== undefined && (
                                                                            <span className="flex items-center gap-0.5 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-400/15 dark:bg-amber-400/12 px-1.5 py-0.5 rounded-full border border-amber-400/35" title="Total Stars">
                                                                                <span>⭐</span>{user.stars}
                                                                            </span>
                                                                        )}
                                                                        <p className={clsx("text-sm font-semibold truncate", isMe ? "text-blue-700 dark:text-blue-400" : "text-gray-700 dark:text-gray-100")}>
                                                                            {isMe ? "Me" : (user.name || 'Anonymous')}
                                                                        </p>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <span title={user.country || "Unknown Country"} className="cursor-help select-none transition-all">
                                                                            <CountryFlag countryCode={user.country} />
                                                                        </span>
                                                                        {user.device === 'mobile'
                                                                            ? <Smartphone size={12} className="text-gray-400" />
                                                                            : <Monitor size={12} className="text-gray-400" />
                                                                        }
                                                                        {/* Theme Indicator */}
                                                                        {user.theme === 'dark' ? (
                                                                            <Moon size={12} className="text-gray-400" aria-label="Dark Mode" />
                                                                        ) : (
                                                                            <Sun size={12} className="text-amber-500" aria-label="Light Mode" />
                                                                        )}

                                                                        {/* Spectate Button */}
                                                                        {!isMe && user.status === 'in-test' && (
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setSpectatingUser(user);
                                                                                }}
                                                                                title="Watch this user"
                                                                                className="p-1 hover:bg-indigo-100 text-indigo-400 hover:text-indigo-600 rounded transition-colors"
                                                                            >
                                                                                <Eye size={14} />
                                                                            </button>
                                                                        )}
                                                                        {user.status === 'browsing' && (
                                                                            <span className="w-2 h-2 rounded-full bg-green-500" title="Browsing"></span>
                                                                        )}
                                                                        {user.status === 'afk' && (
                                                                            <span className="w-2 h-2 rounded-full bg-yellow-400" title="AFK"></span>
                                                                        )}
                                                                    </div>
                                                                </div>


                                                                {user.status === 'in-test' ? (
                                                                    <div
                                                                        onClick={() => !isMe && setSpectatingUser(user)}
                                                                        className="flex items-center gap-1.5 mt-0.5 cursor-pointer hover:opacity-80"
                                                                    >
                                                                        <span className="text-[10px] text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-1.5 rounded truncate max-w-[100px] inline-block">
                                                                            Taking Test
                                                                        </span>
                                                                        <div className="h-1 flex-1 bg-gray-100 rounded-full overflow-hidden max-w-[60px]">
                                                                            <div
                                                                                className="h-full bg-blue-500"
                                                                                style={{ width: `${((user.progress) / user.total) * 100}%` }}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <p className={clsx("text-[10px] mt-0.5", isMe ? "text-blue-400" : "text-gray-400")}>
                                                                        {user.status === 'afk' ? 'AFK' : 'Browsing list...'}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                        )}
                                    </div>

                                    <div className="mt-5 pt-3.5 border-t border-slate-200/60 dark:border-white/10">
                                        <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                                            Shows users currently active in a test
                                        </p>
                                    </div>
                                </LiquidGlass>

                                {/* Exam Schedule Widget - Hidden */}
                                {false && (
                                <div className="relative rounded-2xl border border-white/20 shadow-[0_8px_32px_0_rgba(31,38,135,0.15)] backdrop-blur-xl">
                                    {/* Liquid Background */}
                                    <div className="absolute inset-0 z-0 select-none pointer-events-none overflow-hidden">
                                        <div className="absolute inset-0 bg-white/40 dark:bg-gray-900/60 transition-colors"></div>
                                        <div className="absolute -top-10 -right-10 w-40 h-40 bg-pink-500/10 rounded-full blur-xl animate-blob"></div>
                                        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-purple-500/10 rounded-full blur-xl animate-blob animation-delay-2000"></div>
                                    </div>

                                    <div className="relative z-10 p-4 border-b border-gray-100 dark:border-gray-800/50">
                                        <h3 className="font-bold text-gray-800 dark:text-white flex items-center gap-2">
                                            <Calendar className="text-emerald-500 dark:text-emerald-400" size={18} /> Exam Schedule
                                        </h3>
                                    </div>
                                    <div className="relative z-10 p-4 space-y-3">
                                        {EXAM_SCHEDULE.map((item, idx, arr) => {
                                            if (item.isHeader) {
                                                return (
                                                    <div key={idx} className="bg-red-500/10 border border-red-500/30 rounded-lg py-2 text-center">
                                                        <span className="text-red-400 font-bold uppercase text-sm tracking-widest">{item.title}</span>
                                                    </div>
                                                );
                                            }

                                            // Calculate time remaining (Year 2026)
                                            const examDate = new Date(`${item.month} ${item.day}, 2026 ${item.time}`);
                                            const weekDay = examDate.toLocaleDateString('en-US', { weekday: 'long' });
                                            const now = new Date();
                                            const diffMs = examDate.getTime() - now.getTime();
                                            const isFinished = diffMs < 0;

                                            // Find if this is the NEXT upcoming exam
                                            const upcomingExams = arr.filter(e => !e.isHeader).map(e => {
                                                const d = new Date(`${e.month} ${e.day}, 2026 ${e.time}`);
                                                return { ...e, date: d, diff: d.getTime() - now.getTime() };
                                            }).filter(e => e.diff > 0).sort((a, b) => a.diff - b.diff);
                                            const isNext = upcomingExams.length > 0 &&
                                                upcomingExams[0].day === item.day &&
                                                upcomingExams[0].month === item.month &&
                                                upcomingExams[0].name === item.name;

                                            let timeStatus = "";
                                            if (isFinished) {
                                                timeStatus = "Finished";
                                            } else {
                                                const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                                                const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                                                const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

                                                if (diffDays > 0) {
                                                    timeStatus = `${diffDays}d ${diffHours}h`;
                                                } else if (diffHours > 0) {
                                                    timeStatus = `${diffHours}h ${diffMinutes}m`;
                                                } else {
                                                    timeStatus = `${diffMinutes}m`;
                                                }
                                            }

                                            return (
                                                <div key={idx} className="relative">
                                                    {/* Arrow indicator for next exam - floating outside, doesn't affect layout */}
                                                    {isNext && (
                                                        <div className="absolute -left-9 top-1/2 -translate-y-1/2 z-10">
                                                            <img
                                                                src="/arrow.svg"
                                                                alt="Next"
                                                                className="w-7 h-7 animate-arrow-point drop-shadow-lg"
                                                            />
                                                        </div>
                                                    )}

                                                    {/* Card */}
                                                    <div className={clsx(
                                                        "flex-1 flex gap-3 items-center p-3 rounded-xl border transition-all",
                                                        isFinished
                                                            ? "bg-gray-50 dark:bg-[#111824]/50 border-gray-100 dark:border-gray-700/50 opacity-70"
                                                            : isNext
                                                                ? "bg-white dark:bg-[#111824] border-emerald-500 shadow-md ring-1 ring-emerald-500/20"
                                                                : "bg-white dark:bg-[#111824] border-gray-100 dark:border-gray-700/50 shadow-sm"
                                                    )}>

                                                        {/* Date Box */}
                                                        <div className={clsx(
                                                            "flex flex-col items-center justify-center rounded-lg p-2 w-14 h-14 shrink-0 transition-colors",
                                                            isFinished ? "bg-gray-200 dark:bg-gray-700" : isNext ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-gray-100 dark:bg-[#1f2937]"
                                                        )}>
                                                            <span className="text-[10px] font-bold text-red-500 dark:text-red-400 uppercase">{item.month}</span>
                                                            <span className="text-xl font-black text-gray-800 dark:text-white leading-none">{item.day}</span>
                                                        </div>

                                                        {/* Info */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex justify-between items-start gap-2">
                                                                <h4 className="text-sm font-bold text-gray-800 dark:text-white truncate">{item.name}</h4>

                                                                {/* Status Badge */}
                                                                {isFinished ? (
                                                                    <div className="flex items-center gap-1 bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0">
                                                                        <CheckCircle2 size={12} />
                                                                        <span>Finished</span>
                                                                    </div>
                                                                ) : (
                                                                    <span className={clsx(
                                                                        "text-[10px] font-bold whitespace-nowrap px-2 py-0.5 rounded-full shrink-0",
                                                                        isNext
                                                                            ? "bg-blue-500 text-white"
                                                                            : "bg-blue-500/20 text-blue-300"
                                                                    )}>
                                                                        {timeStatus}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                                                                <Clock size={10} />
                                                                <span>{weekDay}, {item.time}</span>
                                                                <span className="text-gray-600">•</span>
                                                                <span>{item.room}</span>
                                                            </div>

                                                            <p className="text-[10px] text-gray-500 mt-0.5">{item.teacher}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                                )}

                                {/* Live Chat Widget */}
                                <LiquidGlass
                                    data-chat-container
                                    disabled={isLowPerformance}
                                    interactive={!isMediumPerformance}
                                    mode="standard"
                                    displacementScale={40}
                                    blurPx={10}
                                    saturation={180}
                                    tintClassName="bg-white/18 dark:bg-slate-900/45"
                                    className="rounded-[26px] border border-white/70 dark:border-white/15 shadow-[0_10px_32px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_42px_-12px_rgba(15,23,42,0.22)]"
                                    backdropContent={
                                        !isLowPerformance ? (
                                            <>
                                                <div className="absolute -top-10 -right-10 w-40 h-40 bg-sky-500/18 rounded-full blur-xl animate-blob" />
                                                <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-indigo-500/18 rounded-full blur-xl animate-blob animation-delay-2000" />
                                            </>
                                        ) : null
                                    }
                                >

                                    <div className="relative z-10 p-4 border-b border-slate-200/60 dark:border-white/10">
                                        <div className="flex items-center justify-between">
                                            <h3 className="font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                                                <MessageCircle className="text-sky-500 dark:text-sky-400" size={18} /> Live Chat
                                            </h3>
                                            <div className="flex gap-1.5">
                                                <button
                                                    onClick={() => { setChatMode('public'); setChatDmPartner(null); }}
                                                    className={clsx(
                                                        "text-[11px] font-semibold px-2.5 py-1 rounded-full transition-all flex items-center",
                                                        chatMode === 'public' ? "lg-cta-primary" : "lg-pill text-slate-600 dark:text-slate-300"
                                                    )}
                                                >
                                                    <Users size={11} className="inline mr-1" />All
                                                </button>
                                                {chatDmPartner && (
                                                    <button
                                                        onClick={() => setChatMode('dm')}
                                                        className={clsx(
                                                            "text-[11px] font-semibold px-2.5 py-1 rounded-full transition-all",
                                                            chatMode === 'dm' ? "lg-pill-active !border-indigo-400/60 text-indigo-600 dark:text-indigo-200" : "lg-pill text-slate-600 dark:text-slate-300"
                                                        )}
                                                    >
                                                        DM: {chatDmPartner}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="relative z-10 flex flex-col h-[430px] sm:h-[380px] lg:h-[350px]">
                                        {/* Messages */}
                                        <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
                                            {chatMessages.length === 0 ? (
                                                <div className="text-center text-gray-400 text-xs py-8">
                                                    <MessageCircle size={32} className="mx-auto mb-2 opacity-20" />
                                                    <p>No messages yet. Say hello!</p>
                                                </div>
                                            ) : (
                                                chatMessages.map((msg, idx) => {
                                                    const isMe = msg.sender === userName;
                                                    return (
                                                        <div key={msg._id || idx} className={clsx("flex", isMe ? "justify-end" : "justify-start")}>
                                                            <div className={clsx(
                                                                "max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm backdrop-blur-md border",
                                                                isMe
                                                                    ? "bg-blue-600/85 border-blue-400/40 text-white rounded-br-md"
                                                                    : "bg-white/28 dark:bg-white/[0.08] border-white/65 dark:border-white/12 text-slate-800 dark:text-slate-100 rounded-bl-md"
                                                            )}>
                                                                {!isMe && (
                                                                    <p
                                                                        className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mb-0.5 cursor-pointer hover:underline"
                                                                        onClick={() => {
                                                                            setChatDmPartner(msg.sender);
                                                                            setChatMode('dm');
                                                                        }}
                                                                    >
                                                                        {msg.sender}
                                                                    </p>
                                                                )}
                                                                <p className="break-words whitespace-pre-wrap">{msg.message}</p>
                                                                <p className={clsx("text-[9px] mt-1", isMe ? "text-blue-200" : "text-gray-400")}>
                                                                    {timeAgo(msg.createdAt)}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                            <div ref={chatEndRef} />
                                        </div>

                                        {/* Input */}
                                        <div className="p-3.5 border-t border-slate-200/60 dark:border-white/10">
                                            {chatBlockInfo?.isBlocked && (
                                                <div className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-900/20 dark:text-amber-200">
                                                    <div className="flex items-start gap-2">
                                                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                                                        <div>
                                                            <p className="font-semibold">You are blocked from chat.</p>
                                                            <p className="opacity-90">Reason: {chatBlockInfo.reason}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                            <div className="flex gap-2">
                                                <textarea
                                                    value={chatInput}
                                                    onChange={(e) => setChatInput(e.target.value)}
                                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
                                                    placeholder={chatCooldown > 0 ? `Wait ${chatCooldown}s...` : (chatMode === 'dm' ? `Message ${chatDmPartner}...` : "Message everyone...")}
                                                    disabled={chatBlockInfo?.isBlocked || chatCooldown > 0}
                                                    className="lg-input flex-1 px-3 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-400/60 text-gray-900 dark:text-gray-100 resize-none"
                                                    maxLength={5000}
                                                    rows={1}
                                                    style={{ minHeight: '38px', maxHeight: '120px' }}
                                                    onInput={(e: React.FormEvent<HTMLTextAreaElement>) => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'; }}
                                                />
                                                <button
                                                    onClick={sendChatMessage}
                                                    disabled={!chatInput.trim() || chatBlockInfo?.isBlocked || chatCooldown > 0}
                                                    className={clsx("px-3.5 py-2 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                        chatCooldown > 0 ? "lg-cta-amber text-amber-200" : "lg-cta-primary"
                                                    )}
                                                >
                                                    {chatCooldown > 0 ? chatCooldown : <Send size={16} />}
                                                </button>
                                            </div>
                                            <div className="mt-1 text-right text-[10px] text-gray-400">
                                                {chatInput.length}/5000
                                            </div>
                                            {chatMode === 'dm' && (
                                                <button
                                                    onClick={() => { setChatMode('public'); setChatDmPartner(null); }}
                                                    className="text-[10px] text-gray-400 hover:text-gray-600 mt-1"
                                                >
                                                    ← Back to public chat
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </LiquidGlass>
                            </div>
                        </div>
                    </div>
                )
                }

                {
                    view === 'history' && (
                        <div className="max-w-4xl mx-auto">
                            <div className="mb-6 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                    <Clock className="text-blue-500" /> Your History
                                </h2>
                                <button
                                    onClick={() => { playStartSound(); setView('list'); }}
                                    className="text-gray-500 hover:text-gray-700 font-medium text-sm flex items-center gap-1"
                                >
                                    <ArrowLeft size={16} /> Back
                                </button>
                            </div>

                            <LiquidGlass
                                disabled={isLowPerformance}
                                interactive={!isMediumPerformance}
                                mode="standard"
                                displacementScale={38}
                                blurPx={14}
                                tintClassName="bg-white/50 dark:bg-gray-900/55"
                                className="rounded-2xl border border-white/30 dark:border-white/15 shadow-[0_8px_32px_0_rgba(31,38,135,0.15)] p-6"
                                contentClassName="relative z-10"
                                backdropContent={
                                    !isLowPerformance ? (
                                        <>
                                            <div className="absolute -top-24 -left-24 w-64 h-64 bg-blue-500/15 rounded-full blur-3xl animate-blob" />
                                            <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-indigo-500/15 rounded-full blur-3xl animate-blob animation-delay-2000" />
                                        </>
                                    ) : null
                                }
                            >
                                {leaderboard.filter(e => e.name === userName).length === 0 ? (
                                    <div className="text-center py-12 text-gray-400">
                                        <Clock size={48} className="mx-auto mb-4 opacity-20" />
                                        <p>No test history found for <strong>{userName}</strong>.</p>
                                        <button onClick={() => setView('list')} className="text-blue-500 hover:underline mt-2">Take a test</button>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-center">
                                            <thead>
                                                <tr className="border-b border-gray-100 dark:border-gray-800/50 text-xs uppercase text-gray-400 font-semibold tracking-wider">
                                                    <th className="pb-3 w-48 text-left pl-4">Test</th>
                                                    <th className="pb-3 w-32">Rank</th>
                                                    <th className="pb-3 w-32">Date</th>
                                                    <th className="pb-3 w-24">Duration</th>
                                                    <th className="pb-3 text-right pr-4">Score</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                {leaderboard
                                                    .filter(e => e.name === userName)
                                                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) // Sort by newest
                                                    .map((entry, idx) => {
                                                        // Pass difficulty/duration to get new Badge logic
                                                        const league = getLeague(entry.score, entry.total, entry.difficulty, entry.duration, entry.questions, entry.answers);
                                                        const LeagueIcon = league.icon;
                                                        return (
                                                            <tr
                                                                key={idx}
                                                                className="hover:bg-gray-50 dark:bg-gray-950 transition-colors cursor-pointer group"
                                                                onClick={() => {
                                                                    if (entry.questions && entry.answers) {
                                                                        setActiveReview(entry);
                                                                        setView('review');
                                                                    } else {
                                                                        alert("Detailed review not available for this record.");
                                                                    }
                                                                }}
                                                            >
                                                                <td className="py-4 pl-4 text-left font-medium text-gray-700 group-hover:text-blue-600">
                                                                    {entry.category ? `${entry.category} - ` : ""}{entry.testName}
                                                                    {(!entry.questions || !entry.answers) && <span className="ml-2 text-[10px] text-gray-400 border px-1 rounded">No Details</span>}
                                                                </td>
                                                                <td className="py-4">
                                                                    <span className={clsx("inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm font-semibold", league.badgeClass)}>
                                                                        <LeagueIcon size={12} /> {league.name}
                                                                    </span>
                                                                </td>
                                                                <td className="py-4 text-sm text-gray-500">
                                                                    {new Date(entry.date).toLocaleDateString()} <span className="text-xs opacity-50">{new Date(entry.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                </td>
                                                                <td className="py-4 text-sm text-gray-500 font-mono">
                                                                    {formatDuration(entry.duration)}
                                                                </td>
                                                                <td className="py-4 text-right pr-4">
                                                                    <span className="font-bold text-lg text-gray-700">{formatScore(entry.score)}</span>
                                                                    <span className="text-gray-400 text-xs ml-1">/ {entry.total}</span>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </LiquidGlass>
                        </div>
                    )
                }

                {
                    view === 'review' && activeReview && (
                        <div className="max-w-4xl mx-auto">
                            <div className="mb-6 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                    <CheckCircle2 className="text-green-500" /> Test Review: {activeReview.category ? `${activeReview.category} - ${activeReview.testName}` : activeReview.testName}
                                </h2>
                                <button
                                    onClick={() => { playStartSound(); setView('history'); }}
                                    className="text-gray-500 hover:text-gray-700 font-medium text-sm flex items-center gap-1"
                                >
                                    <ArrowLeft size={16} /> Back to History
                                </button>
                            </div>

                            {/* Score Summary */}
                            <LiquidGlass
                                disabled={isLowPerformance}
                                interactive={!isMediumPerformance}
                                mode="standard"
                                displacementScale={38}
                                blurPx={14}
                                tintClassName="bg-white/50 dark:bg-gray-900/55"
                                className="p-6 rounded-2xl border border-white/30 dark:border-white/15 shadow-[0_8px_32px_0_rgba(31,38,135,0.15)] mb-6 flex justify-around items-center"
                            >
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-gray-900 dark:text-gray-100">{formatScore(activeReview.score)} / {activeReview.total}</div>
                                    <div className="text-xs text-gray-500 uppercase tracking-widest mt-1">Score</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-blue-600">{Math.round((activeReview.score / activeReview.total) * 100)}%</div>
                                    <div className="text-xs text-gray-500 uppercase tracking-widest mt-1">Accuracy</div>
                                </div>
                                <div className="text-center">
                                    <div className="text-xl font-bold text-gray-700">{formatDuration(activeReview.duration)}</div>
                                    <div className="text-xs text-gray-500 uppercase tracking-widest mt-1">Time</div>
                                </div>
                            </LiquidGlass>

                            <DetailedReview questions={activeReview.questions} answers={activeReview.answers} />
                        </div>
                    )
                }

                {
                    view === 'test' && activeTest && (
                        <TestRunner
                            key={`${activeTest.id}-${activeTest.startTime}`} // Add key to force remount on retake
                            test={activeTest}
                            userName={userName}
                            userId={userId}
                            sessionId={sessionId}
                            userCountry={userCountry}
                            userLocation={userLocation}
                            activatedCheats={activatedCheats}
                            soundVolume={soundVolume}
                            showTranslation={showTranslation}
                            playClickSound={playStartSound}
                            onBack={() => setView('list')}
                            onLeaveWithoutResult={() => {
                                clearProgress(activeTest.id);
                                saveCurrentProgress(activeTest.id, null);
                                setActiveTest(null);
                                setView('list');
                            }}
                            onProgressUpdate={(progress) => saveCurrentProgress(activeTest.id, progress)}
                            userStars={userStars}
                            unlockedLeagues={unlockedLeagues}
                            updateUserStars={updateUserStars}
                            updateUserUnlocks={updateUserUnlocks}
                            spendStars={spendStars}
                            addToast={addToast}
                            onFinish={(results) => {
                                setActiveTest(prev => ({ ...prev, isFinished: true, ...results }));
                                clearProgress(activeTest.id); // Clear progress on finish
                                saveCurrentProgress(activeTest.id, null); // Ensure cleared in state
                                fetchLeaderboard(); // Refresh leaderboard
                            }}
                            onRetake={() => {
                                clearProgress(activeTest.id);

                                // Re-shuffle for retake
                                const rawQuestions = activeTest.content.test_questions || [];

                                // Easy mode limit logic (User request: 20 random questions for easy mode)
                                let questionsPool = shuffleArray(rawQuestions);
                                if (activeTest.difficultyMode === 'easy' && questionsPool.length > 20) {
                                    questionsPool = questionsPool.slice(0, 20);
                                }

                                const preparedQuestions = questionsPool.map(q => {
                                    if (isTextInputQuestion(q)) {
                                        return {
                                            ...q,
                                            grading: q.grading || 'manual',
                                            answer_format: q.answer_format || 'auto',
                                            shuffledOptions: []
                                        };
                                    }
                                    const optionsArray = Object.entries(q.options).map(([key, value]) => ({ id: key, text: value }));
                                    return { ...q, shuffledOptions: shuffleArray(optionsArray) };
                                });

                                setActiveTest({
                                    ...activeTest,
                                    questions: preparedQuestions,
                                    currentQuestionIndex: 0,
                                    answers: {},
                                    isFinished: false,
                                    score: 0,
                                    startTime: Date.now() // Update startTime to trigger key change
                                });
                            }}
                        />
                    )
                }
            </div >
            {/* Spectator Modal */}
            {
                spectatingUser && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200">
                            {/* Header */}
                            <div className="p-4 border-b flex justify-between items-center bg-gradient-to-r from-gray-50 to-white">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-lg border border-indigo-200">
                                        {spectatingUser.name.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Watching {spectatingUser.name}</h3>
                                            {spectatingUser.device === 'mobile' ? <Smartphone size={14} className="text-gray-400" /> : <Monitor size={14} className="text-gray-400" />}
                                            <span className="text-lg"><CountryFlag countryCode={spectatingUser.country} /></span>
                                        </div>
                                        <p className="text-xs text-gray-500 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                            Live Stream • Question {(spectatingUser.progress || 0) + 1} of {spectatingUser.total}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setSpectatingUser(null)}
                                    className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors"
                                >
                                    <X size={24} />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="flex-1 overflow-y-auto p-6 bg-gray-50 dark:bg-gray-950">
                                {(() => {
                                    // Try to find the test
                                    // We look in both defaultTests and uploadedTests (from state)
                                    var test;
                                    if (tests) {
                                        // Try exact match first
                                        test = [...(tests.defaultTests || []), ...(tests.uploadedTests || [])].find(t => t.id === spectatingUser.testId);

                                        // If not found, try removing language suffix (e.g. "_en", "_uz")
                                        if (!test && spectatingUser.testId) {
                                            const baseId = spectatingUser.testId.replace(/_(en|uz)$/, '');
                                            test = [...(tests.defaultTests || []), ...(tests.uploadedTests || [])].find(t => t.id === baseId);
                                        }

                                        // If still not found, check if it's a hidden test and we assume the base ID matches
                                        // This handles case where API returns clean ID but active user sends suffix
                                        // (Actually covered by the regex replace above, but just in case of other suffixes)
                                    }

                                    const rawTestId = String(spectatingUser.testId || '');
                                    const normalizedTestId = rawTestId.replace(/_(en|uz)$/, '');
                                    const spectatorTestContent = spectatorContentByTestId[rawTestId] || spectatorContentByTestId[normalizedTestId];

                                    if (!test && !spectatorTestContent) return (
                                        <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60">
                                            <EyeOff size={48} className="mb-4" />
                                            <p>This user is taking a private or locally uploaded test.</p>
                                            <p className="text-sm">Cannot display question content.</p>
                                        </div>
                                    );

                                    // Safely access questions: test.questions OR test.content.test_questions
                                    const questions = test?.questions || test?.content?.test_questions || spectatorTestContent?.test_questions;
                                    if (!questions) {
                                        if (spectatorContentLoading) {
                                            return <div className="p-4 text-center">Loading questions data...</div>;
                                        }
                                        return <div className="p-4 text-center">Cannot load questions data.</div>;
                                    }

                                    // Find question by ID if available (handles shuffled order), else fallback to index
                                    let question = null;
                                    if (spectatingUser.questionId) {
                                        // Use loose equality to handle number vs string mismatch
                                        question = questions.find(q => q.id == spectatingUser.questionId);
                                    }
                                    // Fallback to index if questionId not found or not provided
                                    if (!question) {
                                        question = questions[spectatingUser.progress || 0];
                                    }

                                    if (!question) return <div className="p-4 text-center">Waiting for question data...</div>;

                                    return (
                                        <div className="max-w-2xl mx-auto">
                                            {/* Question Card */}
                                            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 p-6 mb-4">
                                                <div className="flex justify-between items-start mb-4">
                                                    <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                                                        Question {(spectatingUser.progress || 0) + 1}
                                                    </span>
                                                </div>
                                                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 leading-relaxed">
                                                    {question.question}
                                                </h2>
                                            </div>

                                            {/* Options */}
                                            <div className="space-y-3">
                                                {(() => {
                                                    // Handle options whether they are Array or Object
                                                    let optionsArray = [];
                                                    if (Array.isArray(question.options)) {
                                                        optionsArray = question.options;
                                                    } else if (typeof question.options === 'object' && question.options !== null) {
                                                        optionsArray = Object.entries(question.options).map(([key, value]) => ({
                                                            id: key,
                                                            text: value
                                                        }));
                                                    }

                                                    // Detect if this is a matching question (-> arrows)
                                                    const isMatching = optionsArray.some(o => isMatchingOptionText(o.text));

                                                    // Current selected IDs (could be string like "A, B" or array)
                                                    let selectedAnswerIds = [];
                                                    const normalizeAnswerId = (value) => String(value ?? '').trim().toLowerCase();
                                                    if (spectatingUser.currentAnswer) {
                                                        if (Array.isArray(spectatingUser.currentAnswer)) {
                                                            selectedAnswerIds = spectatingUser.currentAnswer
                                                                .map(normalizeAnswerId)
                                                                .filter(Boolean);
                                                        } else if (typeof spectatingUser.currentAnswer === 'string') {
                                                            selectedAnswerIds = spectatingUser.currentAnswer
                                                                .split(',')
                                                                .map(normalizeAnswerId)
                                                                .filter(Boolean);
                                                        }
                                                    }

                                                    if (isMatching) {
                                                        const visualState = spectatingUser.visualState || {};

                                                        return optionsArray.map((option) => {
                                                            const parts = parseMatchingOption(option.text);
                                                            const left = parts?.left || option.text;
                                                            const correctRight = parts?.right || option.text;

                                                            let userSelectedRight = null;
                                                            let isCorrectlyMatched = false;
                                                            let isUserSelection = false;

                                                            if (visualState && Object.keys(visualState).length > 0) {
                                                                userSelectedRight = visualState[left];
                                                                if (userSelectedRight) {
                                                                    isUserSelection = true;
                                                                    isCorrectlyMatched = (userSelectedRight === correctRight);
                                                                }
                                                            } else {
                                                                if (selectedAnswerIds.includes(normalizeAnswerId(option.id))) {
                                                                    userSelectedRight = correctRight;
                                                                    isCorrectlyMatched = true;
                                                                    isUserSelection = true;
                                                                }
                                                            }

                                                            return (
                                                                <div key={option.id} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch mb-2">
                                                                    {/* Left */}
                                                                    <div className="flex items-center justify-between p-3 bg-white dark:bg-gray-800 border-2 border-gray-100 dark:border-gray-700 rounded-xl">
                                                                        <span className="font-bold text-gray-800 dark:text-gray-200">{left}</span>
                                                                        <div className="text-gray-400"><ArrowRight size={16} /></div>
                                                                    </div>
                                                                    {/* Right */}
                                                                    <div className={clsx(
                                                                        "p-3 rounded-xl border-2 flex items-center justify-between",
                                                                        isUserSelection
                                                                            ? (isCorrectlyMatched
                                                                                ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 font-semibold"
                                                                                : "border-orange-500 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 font-semibold"
                                                                            )
                                                                            : "border-gray-200 dark:border-gray-700 border-dashed text-gray-400 bg-gray-50 dark:bg-gray-900/50"
                                                                    )}>
                                                                        {isUserSelection ? userSelectedRight : "Not matched yet..."}
                                                                        {isCorrectlyMatched && <CheckCircle2 size={16} className="text-blue-500" />}
                                                                        {isUserSelection && !isCorrectlyMatched && <XCircle size={16} className="text-orange-500" />}
                                                                    </div>
                                                                </div>
                                                            );
                                                        });
                                                    }

                                                    return optionsArray.map((option) => {
                                                        const isSelected = selectedAnswerIds.includes(normalizeAnswerId(option.id));
                                                        return (
                                                            <div key={option.id} className={clsx(
                                                                "p-4 rounded-xl border-2 transition-all relative overflow-hidden",
                                                                isSelected
                                                                    ? "border-indigo-500 bg-indigo-50/50 shadow-md transform scale-[1.01]"
                                                                    : "border-gray-100 dark:border-gray-800/50 bg-white dark:bg-gray-800 opacity-60"
                                                            )}>
                                                                <div className="flex items-center gap-4">
                                                                    <div className={clsx(
                                                                        "w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm transition-colors border",
                                                                        isSelected
                                                                            ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                                                                            : "bg-gray-50 dark:bg-gray-950 text-gray-500 border-gray-200"
                                                                    )}>
                                                                        {option.id}
                                                                    </div>
                                                                    <div className="font-medium text-gray-700">{option.text}</div>
                                                                </div>
                                                                {isSelected && (
                                                                    <div className="absolute top-1/2 -translate-y-1/2 right-4 text-indigo-600 font-medium text-xs bg-indigo-100 px-2 py-1 rounded-full flex items-center gap-1">
                                                                        <Eye size={12} />
                                                                        Selected
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    });
                                                })()}
                                            </div>

                                            <div className="mt-8 text-center text-xs text-gray-400">
                                                Watching in real-time. Content updates as the user progresses.
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Edit Test Modal */}
            {editingTest && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
                    <div className="lg-panel rounded-3xl max-w-5xl w-full flex flex-col h-[90vh] max-h-[90vh]">
                        <div className="lg-subpanel p-6 border-b flex justify-between items-center rounded-t-3xl">
                            <h3 className="text-xl font-bold flex items-center gap-2">
                                <Pencil className="text-yellow-500" size={24} />
                                Edit Test: {editingTest.name}
                            </h3>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowJsonGuideModal(true)}
                                    className="text-xs text-blue-600 hover:text-blue-500 hover:underline flex items-center gap-1"
                                >
                                    <Info size={14} /> JSON Guide & Template
                                </button>
                                <button onClick={() => setEditingTest(null)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors text-gray-500">
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="p-6 flex-1 overflow-hidden flex flex-col">
                            <JsonImageUploader />
                            <textarea
                                className="flex-1 w-full p-4 font-mono text-sm border-2 border-gray-200 dark:border-gray-700 focus:border-yellow-500 dark:focus:border-yellow-600 bg-gray-50 dark:bg-gray-900 rounded-xl dark:text-gray-100 resize-none outline-none transition-colors"
                                value={editTestJson}
                                onChange={(e) => setEditTestJson(e.target.value)}
                            />
                        </div>
                        <div className="lg-subpanel p-6 border-t rounded-b-3xl flex justify-end gap-3">
                            <button
                                onClick={() => setEditingTest(null)}
                                className="px-5 py-2.5 bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200 font-bold rounded-xl hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleEditTestSave}
                                className="px-5 py-2.5 bg-yellow-500 text-white font-bold rounded-xl hover:bg-yellow-600 shadow-md transition-colors"
                            >
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Difficulty Selection Modal */}
            {
                showDifficultyModal && pendingTest && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                        <div className="lg-panel rounded-3xl max-w-lg w-full overflow-hidden scale-100">
                            <div className="lg-subpanel p-8 pb-6 border-b">
                                <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-1">Select Difficulty</h3>
                                <p className="text-gray-500">Choose your challenge level for <span className="font-semibold text-gray-800 dark:text-gray-200">{pendingTest.name}</span></p>
                            </div>
                            <div className="p-6 space-y-3">
                                {showStudyOptions ? (
                                    <div className="space-y-4 animate-in slide-in-from-right duration-200">
                                        <div className="flex items-center gap-3 mb-2">
                                            <button 
                                                onClick={() => setShowStudyOptions(false)}
                                                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                                            >
                                                <ArrowLeft size={20} className="text-gray-500" />
                                            </button>
                                            <h4 className="font-bold text-gray-800 dark:text-gray-200">Study Mode Settings</h4>
                                        </div>
                                        
                                        <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800">
                                            <p className="text-sm text-blue-800 dark:text-blue-300 mb-4 flex gap-2">
                                                <BookOpen size={16} />
                                                <span>Instant feedback mode. Select an answer to see if it's correct immediately.</span>
                                            </p>
                                            
                                            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
                                                Number of Questions
                                            </label>
                                            <div className="grid grid-cols-3 gap-2">
                                                {['10', '20', '30', '50', 'all'].map((opt) => (
                                                    <button
                                                        key={opt}
                                                        onClick={() => setStudyModeQuestionsCount(opt)}
                                                        className={clsx(
                                                            "py-2 px-3 rounded-lg text-sm font-bold border transition-all",
                                                            studyModeQuestionsCount === opt 
                                                                ? "bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/30" 
                                                                : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-blue-400"
                                                        )}
                                                    >
                                                        {opt === 'all' ? 'All' : opt}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => launchTest('study')}
                                            className="w-full py-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 transform transition-all hover:scale-[1.02]"
                                        >
                                            <Play fill="currentColor" size={20} />
                                            Start Study Session
                                        </button>
                                    </div>
                                ) : (
                                    DIFFICULTIES.map((diff) => {
                                    const requiresCamera = diff.id === 'insane' || diff.id === 'impossible';
                                    const cameraBlocked = requiresCamera && ((cameraCheckDone && !hasVideoInput) || cameraPermissionDenied);
                                    const cameraChecking = requiresCamera && !cameraCheckDone;

                                    return (
                                    <button
                                        key={diff.id}
                                        onClick={() => {
                                            if (diff.id === 'study') {
                                                setShowStudyOptions(true);
                                            } else {
                                                launchTest(diff.id);
                                            }
                                        }}
                                        disabled={cameraBlocked || cameraChecking}
                                        className={clsx(
                                            `w-full group relative flex items-center p-4 rounded-xl border-2 transition-all duration-200 ${diff.border} dark:border-transparent ${diff.bg || 'bg-white dark:bg-gray-800'} hover:border-current`,
                                            cameraBlocked || cameraChecking
                                                ? 'opacity-50 cursor-not-allowed hover:translate-y-0 hover:shadow-none'
                                                : 'hover:-translate-y-1 hover:shadow-lg'
                                        )}
                                    >
                                        <div className={`mr-4 p-3 rounded-full bg-white dark:bg-gray-800 shadow-sm ${diff.color}`}>
                                            <diff.icon size={24} strokeWidth={2.5} />
                                        </div>
                                        <div className="text-left flex-1">
                                            <div className={`font-bold text-lg ${diff.color}`}>{diff.name}</div>
                                            <div className="text-sm text-gray-600 font-medium">
                                                {cameraBlocked
                                                    ? (cameraPermissionDenied
                                                        ? 'Camera ruxsati rad etilgan: mode yopiq'
                                                        : 'Camera topilmadi: bu mode o\'chirilgan')
                                                    : cameraChecking
                                                        ? 'Kamera tekshirilmoqda...'
                                                        : diff.id === 'study' 
                                                    ? 'Instant feedback & custom length'
                                                    : (diff.hints === 0 ? "No hints available" : `${diff.hints} ${diff.hints === 1 ? 'hint' : 'hints'} available`)
                                                }
                                            </div>
                                        </div>
                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity -mr-2">
                                            <div className={`p-2 rounded-full ${diff.color} bg-white dark:bg-gray-800 shadow-sm`}>
                                                <Play size={20} fill="currentColor" />
                                            </div>
                                        </div>
                                    </button>
                                );
                                })
                                )}
                            </div>
                            <div className="lg-subpanel p-4 border-t text-center">
                                <button
                                    onClick={() => {
                                        setShowDifficultyModal(false);
                                        setPendingTest(null);
                                    }}
                                    className="text-gray-500 hover:text-gray-800 dark:text-gray-200 font-medium text-sm py-2 px-4 rounded-lg hover:bg-gray-100 transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
            {/* Key Unlock Modal */}
            {
                showKeyModal && (
                    <div className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
                        <div className="lg-panel rounded-3xl w-full max-w-md overflow-hidden transform transition-all scale-100">
                            {showPaymentOptions ? (
                                <div className="p-6">
                                    <div className="flex items-center gap-2 mb-6">
                                        <button
                                            onClick={() => setShowPaymentOptions(false)}
                                            className="p-2 -ml-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                        >
                                            <ArrowLeft size={20} className="text-gray-500" />
                                        </button>
                                        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Select Payment Method</h2>
                                    </div>

                                    <div className="mb-6 bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800">
                                        <div className="text-center mb-4">
                                            <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Send 30,000 UZS to this card:</p>
                                            <div className="flex items-center justify-center gap-2 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm group cursor-pointer"
                                                onClick={() => {
                                                    navigator.clipboard.writeText('9860356624152985');
                                                    setCardCopied(true);
                                                    setTimeout(() => setCardCopied(false), 2000);
                                                }}
                                            >
                                                <span className="font-mono text-xl font-bold text-gray-800 dark:text-gray-200 tracking-wider">9860 35... 2985</span>
                                                {cardCopied ? <CheckCircle2 size={18} className="text-green-500" /> : <div className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800"><span className="text-xs font-bold text-blue-500">COPY</span></div>}
                                            </div>
                                            <p className="text-xs text-gray-500 mt-2">Owner: Muzaffarov M.</p>
                                        </div>

                                        <p className="text-sm text-center text-gray-600 dark:text-gray-400 mb-3">
                                            Pay via your favorite app:
                                        </p>

                                        <div className="flex flex-col sm:flex-row justify-center gap-3 mb-4">
                                            {/* Click */}
                                            <a
                                                href="https://my.click.uz"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex flex-1 items-center justify-center bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md rounded-xl py-3 px-4 transition-all group"
                                            >
                                                <div className="h-8 w-auto flex items-center gap-2">
                                                    <svg className="h-full w-auto" viewBox="0 0 1024 1024" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                        <g clipPath="url(#clip0_843_14736)">
                                                            <path fillRule="evenodd" clipRule="evenodd" d="M912 512C912 665.333 665.333 912 512 912C358.667 912 112 665.333 112 512C112 358.667 358.667 112 512 112C665.333 112 912 358.667 912 512ZM672 512C672 572 572 672 512 672C452 672 352 572 352 512C352 452 452 352 512 352C572 352 672 452 672 512Z" fill="#0077FF" />
                                                        </g>
                                                        <defs>
                                                            <clipPath id="clip0_843_14736">
                                                                <rect width="800" height="800" fill="white" transform="translate(112 112)" />
                                                            </clipPath>
                                                        </defs>
                                                    </svg>
                                                    <span className="font-bold text-[#0077FF] text-lg">Click</span>
                                                </div>
                                            </a>

                                            {/* Payme */}
                                            <a
                                                href="https://payme.uz"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex flex-1 items-center justify-center bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md rounded-xl py-3 px-4 transition-all group"
                                            >
                                                <svg className="h-8 w-auto dark:invert dark:brightness-0 dark:sepia-0 dark:invert-100" viewBox="0 0 138 40" xmlns="http://www.w3.org/2000/svg">
                                                    <defs><style>{`.cls-1{fill:#333;}.cls-2{fill:#3cc;}.cls-3{fill:#fff;}`}</style></defs>
                                                    <g id="Layer_2" data-name="Layer 2">
                                                        <g id="Layer_1-2" data-name="Layer 1-2">
                                                            <path className="cls-1" d="M22.73,3.95a7.1,7.1,0,0,0-1.85-2A9.18,9.18,0,0,0,18.45.77,13.68,13.68,0,0,0,15.56.16,34,34,0,0,0,12.1,0h-10A1.74,1.74,0,0,0,.2,1.62s0,.06,0,.09V17.95a15.37,15.37,0,0,0,6.57,7V21.69a1.92,1.92,0,0,1,1.75-2.08h3q6.14,0,9.37-2.57t3.28-7.62a12,12,0,0,0-.34-2.88A9,9,0,0,0,22.73,3.95Zm-5.86,8.35a3.52,3.52,0,0,1-1.49,1.39,6,6,0,0,1-2.15.57,19.58,19.58,0,0,1-2.47.15H7.88c-.69,0-1.12-.56-1.12-1.38V6.33A1,1,0,0,1,7.88,5.27h2.88q1.4,0,2.64.08a5.76,5.76,0,0,1,2.13.52A3.21,3.21,0,0,1,17,7.19a5.09,5.09,0,0,1,.51,2.52A5.08,5.08,0,0,1,16.87,12.29ZM6.78,25.93A18.19,18.19,0,0,1,.2,21.79v7.85a1.12,1.12,0,0,0,1,1.27H5.72c1.2,0,1.06-1.28,1.06-1.28ZM68.9,8.55H65a1.58,1.58,0,0,0-1.64,1.21L58.83,22.24s-4-11.37-4.3-12.25a1.82,1.82,0,0,0-1.76-1.45H49.18c-1.28,0-1.28,1-1.11,1.39s5.08,13.85,7,19a7.52,7.52,0,0,1,.63,2,5.28,5.28,0,0,1-.76,1.92,4.93,4.93,0,0,1-.5.7c3.7-1.1,8-5.11,10.16-9.44,2.18-6,5.05-14,5.18-14.41C69.92,9.07,69.92,8.55,68.9,8.55ZM51.52,34.77a9.47,9.47,0,0,1-1-.08c-.41-.06-1.19,0-1.19.7v3c0,1.15.56,1.23.85,1.31A12.92,12.92,0,0,0,53,40a7.29,7.29,0,0,0,3.25-.67,7.76,7.76,0,0,0,2.43-1.92,13.29,13.29,0,0,0,1.92-2.88q.83-1.66,1.58-3.67l.58-1.59C61.6,30.42,56.48,35.25,51.52,34.77ZM45.62,12.14a5.26,5.26,0,0,0-.86-1.39,6.06,6.06,0,0,0-1.22-1A8.92,8.92,0,0,0,42,8.91a11.53,11.53,0,0,0-1.69-.51,13.72,13.72,0,0,0-2-.29Q37.23,8,35.89,8q-8.94,0-10.18,5.64a1,1,0,0,0,.88,1.24h3.67c1,0,1-.31,1.38-1.17a2.57,2.57,0,0,1,.86-1.18,5.15,5.15,0,0,1,3.16-.81,4.5,4.5,0,0,1,2.95.73,3.44,3.44,0,0,1,1.09,2.38c0,1.24-.38,2.06-1.92,2.06-3.65-.13-7.57.28-9.78,1.55a7.23,7.23,0,0,0-3.46,6.38,6.52,6.52,0,0,0,.59,2.88,5.71,5.71,0,0,0,1.65,2A7,7,0,0,0,29.26,31a11.53,11.53,0,0,0,3.14.4,13.59,13.59,0,0,0,4.21-.6A15.7,15.7,0,0,0,40,28.89v.7c0,.69.21,1.31,1,1.31h4.25c.86,0,1.06-.61,1.06-1.37V16.44A16.14,16.14,0,0,0,46.14,14,7.68,7.68,0,0,0,45.62,12.14ZM39.81,25s-1.1,2.3-5,2.3a4.41,4.41,0,0,1-2.64-.73,2.61,2.61,0,0,1-1-2.28,2.88,2.88,0,0,1,1.65-2.82,12.59,12.59,0,0,1,4.95-.83,1.81,1.81,0,0,1,2.08,1.8Z" />
                                                            <path className="cls-2" d="M137,16.58a5,5,0,0,1,0,5.28c-1,1.52-6.45,7.34-8.25,9.21-1.56,1.62-3.67,3.26-5.76,3.26H79.7c-5.86,0-6.21-2-6.21-6.46V9.68c0-4.57,1.35-5.9,5.36-5.9h44.24c2.07,0,3.92,1.06,6,3.2C130.91,8.81,136.28,15.5,137,16.58Z" />
                                                            <path className="cls-3" d="M83.32,10.81V10.7c0-.59,0-1.16-1-1.16H78.69c-.85,0-.89.46-.89,1.18v4.8A15.17,15.17,0,0,1,83.32,10.81Z" />
                                                            <path className="cls-3" d="M107.63,28.17v-.26h0V16.33q0-7.27-6.42-7.27a6.4,6.4,0,0,0-3.36,1,12.18,12.18,0,0,0-2.93,2.56,5.1,5.1,0,0,0-2.08-2.63,6.89,6.89,0,0,0-3.61-.85,8.39,8.39,0,0,0-5.11,1.76c-.32.32-6.33,5-6.33,9.88v7.41c0,.23-.12,1.13.89,1.13h3.77c1.17,0,1.06-.77,1.06-1.09v-12c.63-.85,1.92-2.88,4.05-2.88a1.92,1.92,0,0,1,1.76.83,5.25,5.25,0,0,1,.54,2.76v9.35h0v1.92c0,.23-.12,1.13.89,1.13h3.73c1.17,0,1.06-.77,1.06-1.09v-.26h0V16.19c.68-.85,2-2.88,4.05-2.88a2,2,0,0,1,1.79.83,5.18,5.18,0,0,1,.55,2.76v9.35h0v1.92c0,.23-.12,1.13.89,1.13h3.77C107.77,29.24,107.63,28.48,107.63,28.17Z" />
                                                            <path className="cls-3" d="M128.42,23.46a8.63,8.63,0,0,1-8.54,5.61c-5.76,0-9.6-3.92-9.6-9.8s4-10,9.4-10,9,3.74,9.23,9.77c0,.77-.19,1.45-1.16,1.45H115.53c.08,3.23,1.63,5,4.39,5a3.84,3.84,0,0,0,3.54-2.14,1.36,1.36,0,0,1,1.15-.59h3.15a.63.63,0,0,1,.65.74ZM119.7,13c-2.29,0-3.84,1.59-4.18,4.21h8.2C123.51,14.92,122.27,13,119.7,13Z" />
                                                        </g>
                                                    </g>
                                                </svg>
                                            </a>

                                            {/* Uzum */}
                                            <a
                                                href="https://uzum.uz"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex flex-1 items-center justify-center bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md rounded-xl py-3 px-4 transition-all group"
                                            >
                                                <svg className="h-8 w-auto" viewBox="0 0 472 175" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                    <g clipPath="url(#clip0_148_495)">
                                                        <rect y="0.5" width="174" height="174" rx="87" fill="#A6FC6F" />
                                                        <path d="M166.959 5.68649C174.791 13.5181 178.706 17.434 180.174 21.9494C181.464 25.9213 181.464 30.1998 180.174 34.1717C178.706 38.6871 174.791 42.6029 166.959 50.4346L103.049 114.345C95.2172 122.176 91.3013 126.092 86.7859 127.559C82.814 128.85 78.5355 128.85 74.5636 127.559C70.0482 126.092 66.1324 122.176 58.3007 114.345L34.2147 90.2587C26.383 82.427 22.4672 78.5112 21.0001 73.9958C19.7095 70.0239 19.7095 65.7454 21.0001 61.7735C22.4672 57.2581 26.383 53.3422 34.2147 45.5106L98.1248 -18.3995C105.956 -26.2312 109.872 -30.147 114.388 -31.6142C118.36 -32.9047 122.638 -32.9047 126.61 -31.6142C131.125 -30.147 135.041 -26.2312 142.873 -18.3995L166.959 5.68649Z" fill="#7000FF" />
                                                        <path d="M141.093 87.226C148.925 95.0577 152.841 98.9735 154.308 103.489C155.598 107.461 155.598 111.739 154.308 115.711C152.841 120.227 148.925 124.142 141.093 131.974L77.1831 195.884C69.3515 203.716 65.4356 207.632 60.9202 209.099C56.9483 210.389 52.6698 210.389 48.6979 209.099C44.1825 207.632 40.2667 203.716 32.435 195.884L8.34898 171.798C0.517325 163.967 -3.3985 160.051 -4.86565 155.535C-6.1562 151.563 -6.1562 147.285 -4.86565 143.313C-3.3985 138.798 0.517327 134.882 8.34898 127.05L72.2591 63.14C80.0907 55.3084 84.0066 51.3925 88.522 49.9254C92.4939 48.6348 96.7724 48.6348 100.744 49.9254C105.26 51.3925 109.176 55.3084 117.007 63.14L141.093 87.226Z" fill="#7000FF" />
                                                    </g>
                                                    <rect x="4.23299" y="4.73299" width="165.534" height="165.534" rx="82.767" stroke="#A6FC6F" strokeWidth="8.46599" />
                                                    <path d="M111.65 60.731C114.271 61.308 116.807 61.801 119.296 62.4382C121.941 63.1114 124.562 63.929 127.183 64.6623C127.555 64.7705 127.7 64.9148 127.7 65.3356C127.688 73.5229 127.772 81.7223 127.664 89.9097C127.543 98.7102 124.766 106.669 119.416 113.666C113.453 121.469 105.651 126.494 96.105 128.779C92.342 129.68 88.5069 129.981 84.6477 129.752C75.4747 129.211 67.3477 125.977 60.3988 119.978C53.2335 113.811 48.7131 106.044 46.8977 96.7385C46.3808 94.0935 46.1764 91.4125 46.1764 88.7195C46.1644 80.9649 46.1764 73.2224 46.1523 65.4678C46.1523 64.9509 46.3207 64.7705 46.7895 64.6263C51.7908 63.0273 56.8883 61.7649 62.0458 60.8271C62.0939 60.8151 62.142 60.8271 62.2622 60.8151C62.2622 61.0195 62.2622 61.2239 62.2622 61.4162C62.2622 71.1425 62.2262 80.8807 62.2863 90.607C62.3223 95.5122 62.9836 100.357 64.6547 105.01C65.9771 108.701 67.9367 111.995 70.8582 114.664C73.5993 117.153 76.8092 118.728 80.4039 119.497C85.4893 120.591 90.5627 120.507 95.552 118.932C101.443 117.081 105.53 113.161 108.151 107.643C109.558 104.697 110.4 101.572 110.928 98.3615C111.518 94.7908 111.662 91.1841 111.662 87.5773C111.662 78.897 111.662 70.2047 111.662 61.5244C111.65 61.296 111.65 61.0796 111.65 60.731Z" fill="white" />
                                                    <path d="M94.0847 78.7657C89.2878 78.7657 84.539 78.7657 79.7661 78.7657C79.7661 67.5848 79.7661 56.4158 79.7661 45.2589C81.2569 44.79 91.2474 44.7539 94.0847 45.2228C94.0847 56.4038 94.0847 67.5848 94.0847 78.7657Z" fill="white" />
                                                    <path d="M368.811 54.7536C368.811 62.3915 364.585 65.9128 358.296 65.9128C352.006 65.9128 347.926 62.4411 347.926 54.7536V29.5586H334.352V55.2496C334.352 71.9884 348.072 78.5599 358.368 78.5599C368.665 78.5599 382.41 71.9884 382.41 55.2496V29.5586H368.835L368.811 54.7536Z" fill="#7000FF" />
                                                    <path d="M322.913 41.2634V29.5586H278.838V41.2634H304.919L277.77 65.9624V77.6672H324.54V65.9624H295.813L322.913 41.2634Z" fill="#7000FF" />
                                                    <path d="M450.331 28.6426C441.735 28.6426 435.251 32.2135 432.046 37.6443C428.767 32.2135 421.676 28.6426 414.294 28.6426C399.796 28.6426 392.244 38.0659 392.244 49.7211V77.6687H405.819V51.705C405.819 46.1253 408.684 41.2401 415.265 41.2401C416.601 41.1657 417.961 41.3641 419.199 41.86C420.462 42.356 421.603 43.1 422.551 44.0671C423.498 45.0342 424.226 46.1997 424.712 47.4893C425.173 48.7788 425.392 50.1427 425.295 51.5066V77.6935H438.869V51.4818C438.869 45.9022 442.099 41.1905 448.607 41.1905C455.115 41.1905 458.248 46.1006 458.248 51.6554V77.6191H471.823V49.7459C471.823 38.0907 464.829 28.6674 450.234 28.6674L450.331 28.6426Z" fill="#7000FF" />
                                                    <path d="M255.282 54.7536C255.282 62.3915 251.056 65.9128 244.815 65.9128C238.574 65.9128 234.398 62.4411 234.398 54.7536V29.5586H220.823V55.2496C220.823 71.9884 234.495 78.5599 244.84 78.5599C255.209 78.5599 268.832 71.9884 268.832 55.2496V29.5586H255.257L255.282 54.7536Z" fill="#7000FF" />
                                                    <path d="M336.585 137.904V106.732H323.156L323.229 114.32C320.315 109.857 315.167 105.74 306.06 105.74C290.373 105.74 282.335 118.214 282.335 130.687C282.044 143.334 291.15 155.882 305.405 155.882C312.981 155.882 319.829 152.411 323.156 146.459C323.933 148.964 325.488 151.146 327.625 152.659C329.737 154.171 332.287 154.915 334.861 154.766H342.632V143.111H340.471C337.8 143.111 336.585 142.094 336.585 137.928V137.904ZM308.902 143.88C301.228 143.88 295.424 138.449 295.424 130.811C295.424 123.173 301.252 117.941 308.902 117.941C316.867 117.941 322.622 123.223 322.622 130.811C322.622 138.375 316.867 143.88 308.902 143.88Z" fill="#7000FF" />
                                                    <path d="M248.652 155.932C232.406 155.932 220.823 148.096 220.823 129.002V91.8042H234.398V111.742C238.283 107.824 243.455 105.914 250.886 105.914C267.084 105.914 276.117 117.222 276.117 130.886C276.117 147.179 263.684 155.932 248.749 155.932H248.652ZM248.506 117.842C240.784 117.842 234.932 123.273 234.932 130.911C234.932 138.549 240.736 143.781 248.506 143.781C256.253 143.781 262.227 138.45 262.227 130.911C262.227 123.372 256.472 117.842 248.506 117.842Z" fill="#7000FF" />
                                                    <path d="M413.227 154.867H426.777V131.284L447.88 154.867H463.908L442.028 130.168L462.208 106.758H446.277L426.753 129.275V91.8794H413.203V154.867H413.227Z" fill="#7000FF" />
                                                    <path d="M352.395 106.758H365.97V115.388H366.723C367.524 113.776 368.69 112.337 370.196 111.073C371.458 110.031 373.158 108.99 375.319 108.072C377.481 107.155 380.249 106.659 383.673 106.659C386.442 106.659 389.016 107.055 391.444 107.849C393.872 108.643 395.961 109.882 397.758 111.569C399.555 113.255 400.939 115.412 401.959 117.991C402.955 120.571 403.465 123.645 403.465 127.241V154.792H389.89V131.159C389.89 127.043 388.797 123.993 386.612 121.984C384.426 119.975 381.512 118.983 377.942 118.983C373.984 118.983 370.997 120.124 368.981 122.406C366.99 124.687 365.946 127.613 365.946 131.159V154.792H352.371V106.758H352.395Z" fill="#7000FF" />
                                                    <defs>
                                                        <clipPath id="clip0_148_495">
                                                            <rect y="0.5" width="174" height="174" rx="87" fill="white" />
                                                        </clipPath>
                                                    </defs>
                                                </svg>
                                            </a>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <button
                                            onClick={() => window.open('https://t.me/TheDarkLord_555', '_blank')}
                                            className="w-full py-3 px-4 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 transition-all animate-pulse"
                                        >
                                            <MessageSquare size={20} />
                                            <span>Send Receipt & Get Key</span>
                                        </button>
                                        <p className="text-xs text-center text-gray-500 px-4">
                                            After payment, send the screenshot to admin via Telegram to receive your access key immediately.
                                        </p>
                                    </div>

                                    <p className="text-center text-sm text-gray-500 mt-6">
                                        Subscription cost: <span className="font-bold text-gray-900 dark:text-white">30,000 UZS</span> / week
                                    </p>
                                </div>
                            ) : (
                                <div className="p-6 text-center">
                                    <div className="w-16 h-16 bg-gradient-to-tr from-amber-400 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">
                                        <Lock size={32} className="text-white" />
                                    </div>
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Premium Content</h2>
                                    <p className="text-gray-500 mb-6">
                                        This test is locked. Please enter your access key to continue.
                                    </p>

                                    <form onSubmit={handleUnlockSubmit} className="space-y-4">
                                        <div>
                                            <div className="relative flex items-center">
                                                <div className="absolute left-3 pointer-events-none z-10">
                                                    <Key className="text-gray-400" size={20} />
                                                </div>
                                                <input
                                                    type="text"
                                                    value={keyInput}
                                                    onChange={(e) => setKeyInput(e.target.value)}
                                                    placeholder="Enter access key..."
                                                    className="w-full pl-10 pr-20 py-3 rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-lg dark:text-white"
                                                    autoComplete="off"
                                                    autoFocus
                                                />
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        try {
                                                            const text = await navigator.clipboard.readText();
                                                            if (text) setKeyInput(text);
                                                        } catch (err) {
                                                            console.error('Failed to read clipboard', err);
                                                        }
                                                    }}
                                                    className="absolute right-2 top-2 bottom-2 px-3 bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs font-bold rounded-md transition-colors z-10 flex items-center"
                                                >
                                                    PASTE
                                                </button>
                                            </div>
                                            {keyError && <p className="text-red-500 text-sm mt-2 font-medium animate-pulse">{keyError}</p>}
                                        </div>

                                        <div className="pt-2">
                                            <button
                                                type="button"
                                                onClick={() => setShowPaymentOptions(true)}
                                                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold shadow-lg shadow-blue-500/20 transform hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 group border border-blue-400/20"
                                            >
                                                <div className="p-2 bg-white/10 rounded-lg group-hover:bg-white/20 transition-colors">
                                                    <CreditCard size={20} className="text-white" />
                                                </div>
                                                <div className="flex flex-col items-start">
                                                    <span className="text-xs font-medium text-blue-100">Get Subscription for 1 week</span>
                                                    <span className="text-sm">30,000 UZS</span>
                                                </div>
                                            </button>
                                        </div>

                                        {showDemoButton && (
                                        <div className="pt-2">
                                            <button
                                                type="button"
                                                onClick={handleStartFreeDemo}
                                                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold shadow-lg shadow-emerald-500/20 transform hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 group border border-emerald-400/20"
                                            >
                                                <div className="p-2 bg-white/10 rounded-lg group-hover:bg-white/20 transition-colors">
                                                    <Zap size={20} className="text-white" />
                                                </div>
                                                <div className="flex flex-col items-start">
                                                    <span className="text-xs font-medium text-emerald-100">New User?</span>
                                                    <span className="text-sm">Start Free Demo (1 Day)</span>
                                                </div>
                                            </button>
                                        </div>
                                        )}

                                        <div className="grid grid-cols-2 gap-3 pt-2">
                                            <button
                                                type="button"
                                                onClick={() => { setShowKeyModal(false); setKeyInput(''); setKeyError(''); setTargetTestForUnlock(null); setShowPaymentOptions(false); }}
                                                className="px-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold shadow-lg shadow-orange-500/20 transform hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                                            >
                                                Unlock
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}
                        </div>
                    </div>
                )
            }
            {/* JSON Error Modal */}
            {
                jsonError && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                        <div className="lg-panel rounded-3xl max-w-lg w-full overflow-hidden !border-red-400/40">
                            {(() => {
                                const normalizedError = String(jsonError || '').toLowerCase();
                                const isUploadDisabledError = normalizedError.includes('temporarily disabled');
                                return (
                                <>
                            <div className="p-6 bg-red-50 border-b border-red-100 flex items-center gap-4">
                                <div className="p-3 bg-red-100 rounded-full text-red-600">
                                    <AlertTriangle size={32} />
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-red-900">{isUploadDisabledError ? 'Upload Disabled' : 'Format Error'}</h3>
                                    <p className="text-red-600/90 text-sm">{isUploadDisabledError ? 'Test upload is currently disabled on the server.' : 'The uploaded JSON file is invalid'}</p>
                                </div>
                            </div>
                            <div className="p-6">
                                <div className="p-4 bg-red-50 rounded-xl border border-red-100 mb-6">
                                    <p className="text-red-700 font-medium mb-2">Error Details:</p>
                                    <p className="text-red-900 font-mono text-sm break-words">{jsonError}</p>
                                </div>

                                {!isUploadDisabledError && (
                                <div className="space-y-3">
                                    <p className="text-gray-900 dark:text-gray-100 font-semibold mb-2">Expected JSON Structure:</p>
                                    <div className="bg-slate-900 rounded-xl p-4 overflow-x-auto">
                                        <pre className="text-xs text-blue-300 font-mono">
                                            {`{
  "test_questions": [
    {
      "question": "What is 2+2?",
      "options": {
        "a": "3",
        "b": "4",
        "c": "5"
      },
      "correct_answer": "b"
    }
  ]
}`}
                                        </pre>
                                    </div>
                                </div>
                                )}
                            </div>
                            <div className="p-4 bg-gray-50 dark:bg-gray-950 border-t border-gray-100 dark:border-gray-800/50 flex justify-end">
                                <button
                                    onClick={() => setJsonError(null)}
                                    className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 px-6 rounded-xl transition-all shadow-sm active:scale-95"
                                >
                                    Understood
                                </button>
                            </div>
                                </>
                                );
                            })()}
                        </div>
                    </div>
                )
            }

            {/* JSON Guide Modal */}
            {showJsonGuideModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
                    <div className="lg-panel rounded-3xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="lg-subpanel p-6 border-b flex justify-between items-center">
                            <h3 className="text-xl font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                                <FileJson className="text-blue-500" /> JSON Format Guide
                            </h3>
                            <button onClick={() => setShowJsonGuideModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                                <XCircle size={24} />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
                            <div>
                                <p className="text-gray-600 dark:text-gray-300 mb-4 text-sm leading-relaxed">
                                    To create your own test using JSON, use a root object with a <code>test_questions</code> array. Choice, multi-choice, matching/drag-drop, image, and manual text-input questions are supported. For drag-and-drop assembly questions, put the position or label on the left and the draggable fragment on the right, for example <code>1 -&gt; SELECT *</code>. For code answers use <code>answer_format: "auto"</code>; the app shows syntax colors when the typed answer looks like code.
                                </p>
                                
                                <div className="bg-[#282c34] rounded-xl p-4 overflow-x-auto relative group">
                                    <pre className="text-sm font-mono text-blue-300"><code className="language-json">
{`{
  "test_questions": [
    {
      "id": 1,
      "type": "choice",
      "question": "What is 2 + 2?",
      "options": {
        "A": "3",
        "B": "4",
        "C": "5",
        "D": "6"
      },
      "correct_answer": "B"
    },
    {
      "id": 2,
      "type": "multi_choice",
      "question": "Select all JavaScript keywords.",
      "options": {
        "A": "const",
        "B": "banana",
        "C": "return",
        "D": "table"
      },
      "correct_answer": "A, C"
    },
    {
      "id": 3,
      "type": "matching",
      "question": "Match each HTML tag with its purpose.",
      "options": {
        "A": "img -> image",
        "B": "a -> link",
        "C": "p -> paragraph"
      },
      "correct_answer": "A, B, C"
    },
    {
      "id": 4,
      "type": "choice",
      "question": "What does this diagram show?",
      "image_url": "https://example.com/image.png",
      "options": {
        "A": "Stack",
        "B": "Queue"
      },
      "correct_answer": "A"
    },
    {
      "id": 5,
      "type": "text_input",
      "question": "Write a function that returns the sum of two numbers.",
      "placeholder": "function sum(a, b) { ... }",
      "answer_format": "auto",
      "language": "javascript",
      "grading": "manual"
    }
  ]
}`}
                                    </code></pre>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-4">
                                <button 
                                    onClick={() => {
                                        const jsonTpl = `{
  "test_questions": [
    {
      "id": 1,
      "type": "choice",
      "question": "What is 2 + 2?",
      "options": {
        "A": "3",
        "B": "4",
        "C": "5",
        "D": "6"
      },
      "correct_answer": "B"
    },
    {
      "id": 2,
      "type": "multi_choice",
      "question": "Select all JavaScript keywords.",
      "options": {
        "A": "const",
        "B": "banana",
        "C": "return",
        "D": "table"
      },
      "correct_answer": "A, C"
    },
    {
      "id": 3,
      "type": "matching",
      "question": "Match each HTML tag with its purpose.",
      "options": {
        "A": "img -> image",
        "B": "a -> link",
        "C": "p -> paragraph"
      },
      "correct_answer": "A, B, C"
    },
    {
      "id": 4,
      "type": "matching",
      "question": "Drag and drop the SQL fragments into the correct order.",
      "options": {
        "A": "1 -> SELECT *",
        "B": "2 -> FROM TEACHER",
        "C": "3 -> WHERE TeacherCode NOT IN (",
        "D": "4 -> SELECT CourseTeacher",
        "E": "5 -> FROM COURSE",
        "F": "6 -> WHERE CourseName = 'Software engineering'",
        "G": "7 -> );"
      },
      "correct_answer": "A, B, C, D, E, F, G"
    },
    {
      "id": 5,
      "type": "choice",
      "question": "What does this diagram show?",
      "image_url": "https://example.com/image.png",
      "options": {
        "A": "Stack",
        "B": "Queue"
      },
      "correct_answer": "A"
    },
    {
      "id": 6,
      "type": "text_input",
      "question": "Write a function that returns the sum of two numbers.",
      "placeholder": "function sum(a, b) { ... }",
      "answer_format": "auto",
      "language": "javascript",
      "grading": "manual"
    }
  ]
}`;
                                        const blob = new Blob([jsonTpl], { type: "application/json" });
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = 'sample_test_template.json';
                                        a.click();
                                        URL.revokeObjectURL(url);
                                    }}
                                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition-colors"
                                >
                                    <Download size={16} /> Download Template
                                </button>
                                <button 
                                    onClick={() => setShowJsonGuideModal(false)}
                                    className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
                                >
                                    Got it
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <ToastContainer toasts={toasts} removeToast={removeToast} />

        </main >
    );
}

function TestCard({ test, onStart, onDelete, onEdit, badge, badgeColor = "bg-blue-100 text-blue-700", hasProgress, isUpdated, isNew, activeUsers = [], isLocked, isUnlocked, isGodmode = false, userName, currentUserId, isLowPerformance = false, isMediumPerformance = false }: any) {
    // START: Language logic (Support both loaded 'translations' and metadata 'availableLanguages')
    const availableLangs = test.translations ? Object.keys(test.translations) : (test.availableLanguages || []);
    
    const [selectedLang, setSelectedLang] = useState(() => {
        if (availableLangs.length === 0) return null;
        return availableLangs.includes('en') ? 'en' : availableLangs[0];
    });

    let activeContent = selectedLang && test.translations ? test.translations[selectedLang] : test.content;

    // Normalize content for display
    if (activeContent && Array.isArray(activeContent)) {
        if (activeContent[0]?.test_questions) activeContent = activeContent[0];
        else if (activeContent[0]?.question) activeContent = { test_questions: activeContent };
    }

    // Use metadata count if content is not loaded yet (Secure Mode)
    const questionCount = activeContent?.test_questions?.length || test.questionsCount || 0;

    const languages = availableLangs;
    // END: Language logic

    const [showCardComments, setShowCardComments] = useState(false);
    const [cardCommentCount, setCardCommentCount] = useState(0);

    // Fetch comment count for this test
    useEffect(() => {
        fetch(`/api/comments?testId=${encodeURIComponent(test.id)}&countOnly=true`)
            .then(r => r.json())
            .then(d => setCardCommentCount(d.count || 0))
            .catch(() => {});
    }, [test.id, showCardComments]);

    // Filter active users for this test
    const currentTestUsers = activeUsers.filter(u => u.testId === test.id && u.status === 'in-test');

    // Get the base ID (without language suffix) for premium checking
    const baseTestId = test.id;

    // Check if test is a "hidden" test
    const isHiddenTest = test.id.toLowerCase().includes('hidden') || test.name?.toLowerCase().includes('hidden');

    // Check if test is "original"
    const isOriginal = test.name?.toLowerCase().includes('original');

    const handleStart = () => {
        // If content is loaded, we pass it directly
        if (selectedLang && test.translations) {
            onStart({
                ...test,
                id: `${test.id}_${selectedLang}`, // Unique ID for progress saving
                baseId: baseTestId, // Keep base ID for premium checking
                content: activeContent,
                language: selectedLang
            });
        } else {
            // Secure Mode: Content not loaded yet.
            // Pass the user's preferred language so startTest knows what to serve/prioritize
            onStart({
                ...test,
                id: selectedLang ? `${test.id}_${selectedLang}` : test.id,
                baseId: baseTestId,
                preferredLanguage: selectedLang
            });
        }
    };

    return (
        <LiquidGlass
            useDisplacement={false}
            disabled={isLowPerformance}
            interactive={!isMediumPerformance}
            blurPx={8}
            saturation={180}
            tintClassName={isHiddenTest ? "bg-slate-900/16 dark:bg-slate-900/55" : "bg-white/20 dark:bg-white/[0.045]"}
            disabledClassName="bg-white/95 dark:bg-slate-900/90"
            className={clsx(
                "p-5 rounded-[20px] shadow-[0_6px_22px_-6px_rgba(15,23,42,0.07)] dark:shadow-[0_8px_28px_-6px_rgba(15,23,42,0.18)] hover:shadow-[0_12px_30px_-6px_rgba(15,23,42,0.12)] dark:hover:shadow-[0_14px_34px_-6px_rgba(15,23,42,0.25)] transition-all flex flex-col justify-between group self-start",
                isHiddenTest
                    ? "hidden-card-border"
                    : "border border-white/75 dark:border-white/14"
            )}
            backdropContent={
                !isLowPerformance ? (
                    <div
                        className={clsx(
                            "absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl opacity-75 pointer-events-none",
                            isLocked ? "bg-amber-400/22" : isUnlocked ? "bg-emerald-400/22" : "bg-sky-400/18"
                        )}
                    />
                ) : null
            }
        >
            {/* Original Star Badge */}
            {isOriginal && (
                <div className="absolute -top-3 -left-3 z-[100] text-yellow-500 transform -rotate-12 filter drop-shadow-lg" title="Original Version">
                    <Star size={48} fill="currentColor" stroke="#ffffff" strokeWidth={2} className="animate-pulse" />
                </div>
            )}
            <div className="flex items-center gap-1 absolute top-3 right-3 z-20">
                {isNew && !isUpdated && (
                    <div className="bg-violet-400/18 dark:bg-violet-400/15 text-violet-700 dark:text-violet-200 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 border border-violet-400/35 backdrop-blur-md">
                         <Star size={10} strokeWidth={2.5} /> NEW
                    </div>
                )}
                {isUpdated && (
                    <div className="bg-emerald-400/18 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-200 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 border border-emerald-400/35 backdrop-blur-md">
                        <RefreshCcw size={10} strokeWidth={2.5} /> UPDATED
                    </div>
                )}
                {hasProgress && !isLocked && (
                    <div className="bg-orange-400/18 dark:bg-orange-400/15 text-orange-700 dark:text-orange-200 text-[10px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 border border-orange-400/35 backdrop-blur-md">
                        <Save size={10} /> Resumable
                    </div>
                )}
                {isLocked && (
                    <div className="bg-amber-400/18 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 border border-amber-400/40 backdrop-blur-md">
                        <Lock size={10} /> PREMIUM
                    </div>
                )}
                {isUnlocked && (
                    <div className="bg-emerald-400/18 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 border border-emerald-400/40 backdrop-blur-md">
                        <LockOpen size={10} /> UNLOCKED
                    </div>
                )}
            </div>
            <div className="relative z-10">
                <div className="flex justify-between items-center mb-3">
                    <span className={clsx("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide backdrop-blur-md", badgeColor)}>
                        <span className={clsx("w-1.5 h-1.5 rounded-full", badge === 'Community' ? "bg-emerald-500 dark:bg-emerald-400" : "bg-sky-500 dark:bg-sky-400")} />
                        {badge}
                    </span>
                    <div className="flex gap-2">
                        {languages.length > 1 && (
                            <div
                                className="relative bg-black/5 dark:bg-white/[0.08] border border-white/40 dark:border-white/12 backdrop-blur-md p-0.5 rounded-full flex cursor-pointer select-none h-7 min-w-[84px] shadow-inner"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const currentIndex = languages.indexOf(selectedLang);
                                    const nextIndex = (currentIndex + 1) % languages.length;
                                    setSelectedLang(languages[nextIndex]);
                                }}
                            >
                                {/* Calculated Active Background */}
                                <div
                                    className="absolute top-0.5 bottom-0.5 bg-white/90 dark:bg-white/20 rounded-full shadow-sm transition-all duration-300 ease-out z-0"
                                    style={{
                                        width: `calc(${100 / languages.length}% - 4px)`,
                                        left: `calc(${(languages.indexOf(selectedLang) * (100 / languages.length))}% + 2px)`
                                    }}
                                />
                                {languages.map(lang => (
                                    <div
                                        key={lang}
                                        onClick={(e) => { e.stopPropagation(); setSelectedLang(lang); }}
                                        className={clsx(
                                            "flex-1 z-10 px-2 flex items-center justify-center text-[10px] font-bold uppercase transition-colors rounded-full",
                                            selectedLang === lang ? "text-sky-600 dark:text-sky-300" : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                        )}
                                    >
                                        {lang}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <h3 className="font-semibold text-[17px] tracking-tight text-slate-900 dark:text-white mb-2 leading-snug group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                    {test.name}
                </h3>
                <div className="flex justify-between items-center gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-medium lg-subpanel border text-slate-600 dark:text-slate-300">
                        {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
                    </span>

                    {/* Active Users Avatars */}
                    {currentTestUsers.length > 0 && (
                        <div className="flex -space-x-2 h-8 items-center" title={`${currentTestUsers.length} people solving this`}>
                            {currentTestUsers.slice(0, 3).map((user, i) => (
                                <div
                                    key={i}
                                    className="inline-flex h-8 w-8 rounded-full ring-2 ring-white dark:ring-gray-800 bg-indigo-100 items-center justify-center text-xs font-bold text-indigo-700 cursor-help relative group/avatar z-10 hover:z-50"
                                >
                                    {user.name.charAt(0).toUpperCase()}
                                    <div className="absolute top-1/2 right-full mr-2 -translate-y-1/2 hidden group-hover/avatar:block bg-gray-900 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-50 shadow-lg">
                                        {user.name}
                                        {/* Little Triangle Pointer */}
                                        <div className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 bg-gray-900 rotate-45"></div>
                                    </div>
                                </div>
                            ))}
                            {currentTestUsers.length > 3 && (
                                <div className="inline-flex h-8 w-8 rounded-full ring-2 ring-white dark:ring-gray-800 bg-gray-100 items-center justify-center text-xs font-bold text-gray-500 z-0">
                                    +{currentTestUsers.length - 3}
                                </div>
                            )}
                            <span className="ml-2 w-2 h-2 bg-green-500 rounded-full animate-pulse" title="Solving now"></span>
                        </div>
                    )}
                </div>
            </div>
            {((isGodmode || (test.uploaderId && test.uploaderId === currentUserId)) && test.mongoId) && (
                <div className="relative z-10 flex gap-2 mt-3">
                    {onEdit && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onEdit(test); }}
                            className="flex-1 py-2 rounded-xl border border-yellow-400/50 dark:border-yellow-500/30 bg-yellow-400/10 hover:bg-yellow-400/20 text-yellow-700 dark:text-yellow-300 backdrop-blur-md font-medium transition-all flex items-center justify-center gap-2 text-sm"
                        >
                            <Pencil size={16} /> Edit
                        </button>
                    )}
                    {onDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onDelete(test.mongoId, test.name); }}
                            className="flex-1 py-2 rounded-xl border border-red-400/50 dark:border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-300 backdrop-blur-md font-medium transition-all flex items-center justify-center gap-2 text-sm"
                        >
                            <XCircle size={16} /> Remove
                        </button>
                    )}
                </div>
            )}
            <div className="relative z-10 mt-4 flex items-center gap-2">
                <button
                    onClick={handleStart}
                    className={clsx(
                        "flex-1 py-2.5 px-4 rounded-[14px] text-sm font-semibold transition-all flex items-center justify-center gap-2",
                        isLocked
                            ? "lg-cta-amber text-amber-800 dark:text-amber-200"
                            : (isUnlocked
                                ? "lg-cta-emerald"
                                : (hasProgress
                                    ? "backdrop-blur-md bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-orange-700 dark:text-orange-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                                    : "lg-cta-primary"
                                )
                            )
                    )}
                >
                    {isLocked ? <Lock size={16} /> : <Play size={15} className="fill-current" />}
                    {isLocked ? "Unlock Access" : (hasProgress ? "Resume" : (isUnlocked ? "Start Premium" : "Start Attempt"))}
                </button>

                {/* Compact Comments toggle */}
                <button
                    onClick={(e) => { e.stopPropagation(); setShowCardComments(!showCardComments); }}
                    title={showCardComments ? "Hide Comments" : "Comments"}
                    className={clsx(
                        "py-2.5 px-3 rounded-[14px] font-medium transition-all flex items-center justify-center gap-1.5 text-xs shrink-0",
                        showCardComments
                            ? "lg-pill-active text-sky-700 dark:text-sky-200"
                            : "lg-pill text-slate-600 dark:text-slate-300"
                    )}
                >
                    <MessageCircle size={15} />
                    {cardCommentCount > 0 ? (
                        <span className="font-mono font-semibold text-[11px]">{cardCommentCount}</span>
                    ) : (
                        <span className="hidden sm:inline">Comments</span>
                    )}
                    {showCardComments ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
            </div>

            {/* Comments section */}
            {showCardComments && (
                <div className="relative z-10 mt-2" onClick={(e) => e.stopPropagation()}>
                    <TestComments testId={test.id} userName={userName || 'Anonymous'} />
                </div>
            )}
        </LiquidGlass>
    );
}

function TranslatableText({ text, translation, type = 'text' }) {
    const [isHovered, setIsHovered] = useState(false);

    // Ensure text is always a string
    const safeText = (typeof text === 'object' && text !== null) ? JSON.stringify(text) : String(text ?? '');
    const safeTranslation = translation ? ((typeof translation === 'object' && translation !== null) ? JSON.stringify(translation) : String(translation)) : null;

    const components = useMemo(() => ({
                pre: ({ node, ...props }) => <div className="my-3 rounded-lg overflow-hidden shadow-sm border border-gray-700 bg-[#282c34]" {...props} />,
                code: ({ node, inline, className, children, ...props }) => {
                    if (inline) {
                        const strContent = Array.isArray(children) ? children.join('') : String(children || '');
                        // Robust check: purely underscores or whitespace, at least 2 chars long after trim
                        const isBlank = typeof strContent === 'string' && /^[_\s]+$/.test(strContent) && strContent.trim().length >= 2;

                        if (isBlank) {
                            return (
                                <code
                                    className={clsx(className, "mx-1 text-transparent border-b-2 border-gray-500 dark:border-gray-400 inline-block min-w-[60px] align-baseline select-none")}
                                    style={{ backgroundColor: 'transparent', boxShadow: 'none', borderRadius: 0, padding: '0 4px' }}
                                    {...props}
                                >
                                    {children}
                                </code>
                            );
                        }

                        return (
                            <code className={clsx(className, "bg-gray-200 dark:bg-gray-800 rounded px-1.5 py-0.5 text-[0.9em] font-mono text-pink-600 dark:text-pink-400")} {...props}>
                                {children}
                            </code>
                        );
                    }
                    
                    // Helper to count lines from React children (recursively)
                    const getText = (nodes) => {
                        if (typeof nodes === 'string') return nodes;
                        if (Array.isArray(nodes)) return nodes.map(getText).join('');
                        if (nodes?.props?.children) return getText(nodes.props.children);
                        return '';
                    };
                    
                    const codeText = getText(children);
                    // Count lines. Handle trailing newline standard in code blocks.
                    const lines = codeText.trimEnd().split('\n').length;
                    const showLineNumbers = lines > 1;

                    return (
                        <div className="flex font-mono text-sm leading-relaxed rounded-md overflow-hidden bg-[#282c34] border border-gray-700 my-2">
                            {/* Line Numbers - Only show for multi-line blocks */}
                            {showLineNumbers && (
                                <div className="flex-none text-right select-none text-gray-500 bg-[#21252b] border-r border-gray-700 py-3 px-3 min-w-[2.5rem]">
                                    {Array.from({ length: lines }).map((_, i) => (
                                        <div key={i}>{i + 1}</div>
                                    ))}
                                </div>
                            )}
                            {/* Code Content */}
                            <div className="flex-1 overflow-x-auto py-3 px-4 text-gray-100">
                                <code className={clsx(className, "bg-transparent block whitespace-pre min-w-full")} {...props}>
                                    {children}
                                </code>
                            </div>
                        </div>
                    );
                },
                p: ({ node, ...props }) => <div className="mb-2 last:mb-0 inline-block" {...props} />,
                ul: ({ node, ...props }) => <ul className="list-disc pl-5 mb-2 space-y-1 block" {...props} />,
                ol: ({ node, ...props }) => <ol className="list-decimal pl-5 mb-2 space-y-1 block" {...props} />,
                li: ({ node, ...props }) => <li className="pl-1" {...props} />,
                strong: ({ node, ...props }) => <strong className="font-bold text-gray-900 dark:text-gray-100" {...props} />
            }), []);

    const content = (displayText) => (
        <ReactMarkdown
            rehypePlugins={[rehypeHighlight]}
            skipHtml={true}
            components={components}
        >
            {sanitizeMarkdownText(displayText)}
        </ReactMarkdown>
    );

    if (!safeTranslation) return <div className="inline-block">{content(safeText)}</div>;

    return (
        <div 
            className="group relative inline-block cursor-help border-b border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50/50 transition-colors rounded px-1 -mx-1"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {content(isHovered ? safeTranslation : safeText)}
        </div>
    );
}

// Colors for godmode matching hints - each pair gets a unique color
const MATCH_COLORS = [
    { border: 'border-red-500', bg: 'bg-red-50 dark:bg-red-900/20', text: 'text-red-600 dark:text-red-400' },
    { border: 'border-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-600 dark:text-blue-400' },
    { border: 'border-green-500', bg: 'bg-green-50 dark:bg-green-900/20', text: 'text-green-600 dark:text-green-400' },
    { border: 'border-yellow-500', bg: 'bg-yellow-50 dark:bg-yellow-900/20', text: 'text-yellow-600 dark:text-yellow-400' },
    { border: 'border-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/20', text: 'text-purple-600 dark:text-purple-400' },
    { border: 'border-pink-500', bg: 'bg-pink-50 dark:bg-pink-900/20', text: 'text-pink-600 dark:text-pink-400' },
    { border: 'border-orange-500', bg: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-600 dark:text-orange-400' },
    { border: 'border-cyan-500', bg: 'bg-cyan-50 dark:bg-cyan-900/20', text: 'text-cyan-600 dark:text-cyan-400' },
    { border: 'border-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-900/20', text: 'text-indigo-600 dark:text-indigo-400' },
    { border: 'border-teal-500', bg: 'bg-teal-50 dark:bg-teal-900/20', text: 'text-teal-600 dark:text-teal-400' },
];

const parseMatchingOption = (text) => {
    const value = String(text || '');
    const separators = ['→', '->', ' - '];
    const separator = separators.find(sep => value.includes(sep));
    if (!separator) return null;

    const [left, ...rightParts] = value.split(separator);
    const right = rightParts.join(separator);
    if (!left?.trim() || !right?.trim()) return null;

    return {
        left: left.trim(),
        right: right.trim()
    };
};

const isMatchingOptionText = (text) => Boolean(parseMatchingOption(text));

function MatchingQuestionComponent({ question, answers, currentIndex, handleAnswer, revealedHints, activatedCheats, translatedQuestion, handleVisualUpdate, difficultyMode, showTranslation }) {
    // Determine the current confirmed answer from props (to avoid loop)
    const currentAnswerForQuestion = answers[currentIndex];
    // Parse Pairs from "A -> B" strings
    // Need state to track user's matches: { [leftText]: rightText }

    // --- Translation Mapping Helpers ---
    // 1. Map ID -> Translated Left/Right Parts
    const translatedPairsMap = useMemo(() => {
        if (!translatedQuestion?.options) return {};
        const map: Record<string, any> = {};
        
        // Iterate original options to find corresponding translation
        question.shuffledOptions.forEach(opt => {
             const translatedText = translatedQuestion.options[opt.id];
             if (translatedText) {
                 const parts = parseMatchingOption(translatedText);
                 if (parts) {
                     map[opt.id] = {
                         left: parts.left,
                         right: parts.right
                     };
                 }
             }
        });
        return map;
    }, [translatedQuestion, question.shuffledOptions]);

    // 2. Map Original Right Text -> Translated Right Text
    const rightTranslationMap = useMemo(() => {
        const map: Record<string, any> = {};
        question.shuffledOptions.forEach(opt => {
            const originalParts = parseMatchingOption(opt.text);
            const transText = translatedQuestion?.options?.[opt.id];
            
            if (originalParts && transText) {
                const transParts = parseMatchingOption(transText);
                if (transParts) {
                    // Map original right -> translated right
                    // Note: If multiple identical rights exist, they get same translation (expected)
                    map[originalParts.right] = transParts.right;
                }
            }
        });
        return map;
    }, [question.shuffledOptions, translatedQuestion]);

    const isGodMode = activatedCheats?.includes('godmode');

    // Parse correct answer IDs
    const correctIds = useMemo(() => {
        return (question.correct_answer || "").split(',').map(s => s.trim());
    }, [question]);

    // Let's parse all potential options first.
    const allPairs = useMemo(() => {
        return question.shuffledOptions.map(opt => {
            const parts = parseMatchingOption(opt.text);
            return {
                id: opt.id,
                left: parts?.left || opt.text,
                right: parts?.right || opt.text, // This is the Correct Right for this Left
            };
        });
    }, [question]);

    // Filter to get only the slots we need to fill (Left Side)
    const activePairs = useMemo(() => {
        // Only create slots for options that exist in the correct answer key
        return allPairs.filter(p => correctIds.includes(p.id));
    }, [allPairs, correctIds]);

    // Initialize local state for the Drag/Drop interaction
    // Left items are now based on activePairs only.

    // Provide Right items pool shuffled - BUT include ALL options (distractors too)
    const [rightPool, setRightPool] = useState(() => {
        const rights = allPairs.map(p => p.right);
        // Shuffle
        return rights.sort(() => Math.random() - 0.5);
    });

    const [matches, setMatches] = useState({}); // { leftText: rightText }
    const [draggedText, setDraggedText] = useState(null);

    // Track how many hints have been applied to auto-place correct matches
    const [hintsApplied, setHintsApplied] = useState(0);

    // When revealedHints changes, auto-place one correct match for each new hint
    useEffect(() => {
        const currentHints = revealedHints[currentIndex] || [];
        const newHintCount = currentHints.length;

        // If new hints were added, auto-place correct matches
        if (newHintCount > hintsApplied) {
            const hintsToApply = newHintCount - hintsApplied;

            setMatches(prevMatches => {
                const newMatches = { ...prevMatches };
                let applied = 0;

                // Find unmatched pairs and auto-place correct matches
                // We only care about activePairs slots
                for (const pair of activePairs) {
                    // Skip if already matched correctly
                    if (newMatches[pair.left] === pair.right) continue;

                    // Auto-place the correct match
                    // First, remove this right value if used elsewhere
                    Object.keys(newMatches).forEach(key => {
                        if (newMatches[key] === pair.right) delete newMatches[key];
                    });

                    newMatches[pair.left] = pair.right;
                    applied++;

                    if (applied >= hintsToApply) break;
                }

                return newMatches;
            });

            setHintsApplied(newHintCount);
        }
    }, [revealedHints, currentIndex, activePairs, hintsApplied]);

    const handleMatch = (left, right) => {
        setMatches(prev => {
            const newMatches = { ...prev };
            // If right was already used elsewhere, remove it from there
            Object.keys(newMatches).forEach(key => {
                if (newMatches[key] === right) delete newMatches[key];
            });

            if (newMatches[left] === right) {
                delete newMatches[left]; // Toggle off if clicked again? Or just set.
            } else {
                newMatches[left] = right;
            }
            return newMatches;
        });
    };

    useEffect(() => {
        const userMatchedIDs = [];
        let allFilled = true;

        // Check every Left Item (Active Slots Only)
        activePairs.forEach(p => {
            const userRight = matches[p.left];
            if (!userRight) {
                allFilled = false;
            }

            // Did user match correctly?
            if (userRight === p.right) {
                userMatchedIDs.push(p.id);
            }
        });

        const derivedAnswer = userMatchedIDs.sort().join(', ');
        let finalAnswer = derivedAnswer === "" ? "NO_MATCH" : derivedAnswer;

        // STUDY MODE: Only submit answer if ALL slots are filled.
        // This ensures the "Next" button remains hidden until the user has filled every drop zone.
        if (difficultyMode === 'study') {
            if (!allFilled) {
                finalAnswer = ""; // Empty answer = No Next Button in TestRunner
            }
        }

        // Prevent infinite loop by checking if answer changed
        if (finalAnswer !== currentAnswerForQuestion) {
            handleAnswer(finalAnswer, true);
        }

        if (handleVisualUpdate) {
            handleVisualUpdate(matches);
        }

    }, [matches, activePairs, handleAnswer, handleVisualUpdate, currentAnswerForQuestion, difficultyMode]);

    return (
        <div className="space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg text-sm text-blue-700 dark:text-blue-300 flex items-center gap-2 mb-2">
                <Settings size={16} />
                <span>Match the items on the left with the correct category on the right.</span>
            </div>

            <div className={clsx(
                "select-none",
                activePairs.length === 3 ? "grid grid-cols-1 md:grid-cols-3 gap-4" : "space-y-3"
            )}>
                {activePairs.map((p, i) => {
                    // Is this pair correct in God Mode? Yes, activePairs are by definition correct slots.
                    // But we might want color consistency from original index?
                    // Let's just use index in activePairs for color.
                    const godModeColor = isGodMode ? MATCH_COLORS[i % MATCH_COLORS.length] : null;
                    const filled = matches[p.left];

                    // STUDY MODE: Instant Feedback Styles
                    let studyStyle = null;
                    if (difficultyMode === 'study' && filled) {
                         if (filled === p.right) {
                             studyStyle = { border: "border-green-500", bg: "bg-green-50", text: "text-green-700" };
                         } else {
                             studyStyle = { border: "border-red-500", bg: "bg-red-50", text: "text-red-700" };
                         }
                    }

                    return (
                        <div key={p.id} className={clsx(
                            activePairs.length === 3 ? "flex flex-col gap-2" : "grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
                        )}>
                            {/* Left Side */}
                            <div
                                className={clsx(
                                    "flex items-center justify-between p-3 bg-white dark:bg-gray-800 border-2 rounded-xl transition-all h-full",
                                    godModeColor
                                        ? `${godModeColor.border} ${godModeColor.bg}`
                                        : "border-gray-100 dark:border-gray-700"
                                )}
                            >
                                <span className={clsx(
                                    "font-bold",
                                    godModeColor ? godModeColor.text : "text-gray-800 dark:text-gray-200"
                                )}>
                                    <TranslatableText 
                                        text={p.left} 
                                        translation={showTranslation ? translatedPairsMap[p.id]?.left : null} 
                                    />
                                </span>
                                <div className={clsx("h-4 w-4", godModeColor ? godModeColor.text : "text-gray-400", activePairs.length === 3 && "rotate-90 md:rotate-0")}>
                                    <ArrowRight size={16} />
                                </div>
                            </div>

                            {/* Right Side */}
                            <div
                                className={clsx(
                                    "p-3 rounded-xl border-2 border-dashed flex items-center justify-between min-h-[52px] transition-all h-full",
                                    studyStyle ? `${studyStyle.border} ${studyStyle.bg}` :
                                    godModeColor
                                        ? `${godModeColor.border} ${godModeColor.bg}`
                                        : filled
                                            ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                                            : (draggedText ? "border-blue-400 bg-blue-50/50 animate-pulse scale-[1.02]" : "border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50")
                                )}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    if (draggedText) {
                                        handleMatch(p.left, draggedText);
                                        setDraggedText(null);
                                    }
                                }}
                            >
                                {filled ? (
                                    <div className="flex items-center justify-between w-full">
                                        <span className={clsx(
                                            "font-semibold",
                                            studyStyle ? studyStyle.text :
                                            godModeColor ? godModeColor.text : "text-blue-700 dark:text-blue-300"
                                        )}>
                                            <TranslatableText 
                                                text={filled} 
                                                translation={showTranslation ? rightTranslationMap[filled] : null} 
                                            />
                                        </span>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setMatches(curr => {
                                                    const next = { ...curr };
                                                    delete next[p.left];
                                                    return next;
                                                });
                                            }}
                                            className="p-1 hover:bg-red-100 rounded-full text-blue-400 hover:text-red-500 transition-colors"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ) : (
                                    <span className={clsx(
                                        "text-sm italic",
                                        godModeColor ? godModeColor.text : "text-gray-400"
                                    )}>Drop item here...</span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Pool of Options */}
            <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Available Options (Drag and Drop)</p>
                <div className="flex flex-wrap gap-2">
                    {rightPool.map((text, idx) => {
                        // Check if used
                        const isUsed = Object.values(matches).includes(text);
                        if (isUsed) return null; // Hide used options

                        // In godmode, find which pair this right text belongs to and use that color
                        // We must search in ACTIVE pairs for godMode matching color
                        const pairIndex = isGodMode ? activePairs.findIndex(p => p.right === text) : -1;
                        const godModeColor = pairIndex >= 0 ? MATCH_COLORS[pairIndex % MATCH_COLORS.length] : null;

                        return (
                            <div
                                key={idx}
                                draggable
                                onDragStart={(e) => {
                                    setDraggedText(text);
                                    e.dataTransfer.setData('text/plain', text);
                                    e.dataTransfer.effectAllowed = "move";
                                }}
                                onClick={() => {
                                    // Find first empty slot
                                    const firstEmptyLeft = activePairs.find(p => !matches[p.left]);
                                    if (firstEmptyLeft) {
                                        handleMatch(firstEmptyLeft.left, text);
                                    }
                                }}
                                className={clsx(
                                    "px-3 py-2 rounded-lg shadow-sm hover:shadow-md transition-all font-medium text-sm border-2 cursor-grab active:cursor-grabbing hover:cursor-pointer select-none",
                                    godModeColor
                                        ? `${godModeColor.border} ${godModeColor.bg} ${godModeColor.text}`
                                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-400 text-gray-700 dark:text-gray-300"
                                )}
                            >
                                <TranslatableText 
                                    text={text} 
                                    translation={showTranslation ? rightTranslationMap[text] : null} 
                                />
                            </div>
                        );
                    })}
                    {rightPool.every(t => Object.values(matches).includes(t)) && (
                        <span className="text-sm text-gray-400 italic py-2">All items placed. Review your matches.</span>
                    )}
                </div>
            </div>
        </div>
    );
}

// Public Comments Component for Tests
function TestComments({ testId, userName }) {
    const [comments, setComments] = useState([]);
    const [newComment, setNewComment] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [commentBlockInfo, setCommentBlockInfo] = useState(null);

    const fetchComments = useCallback(async () => {
        try {
            const res = await fetch(`/api/comments?testId=${encodeURIComponent(testId)}`);
            if (res.ok) {
                const data = await res.json();
                setComments(data);
            }
        } catch (e) {
            console.error('Failed to fetch comments', e);
        } finally {
            setIsLoading(false);
        }
    }, [testId]);

    useEffect(() => {
        fetchComments();
    }, [fetchComments]);

    const handleSubmitComment = async () => {
        if (!newComment.trim() || isSubmitting || commentBlockInfo?.isBlocked) return;
        setIsSubmitting(true);
        try {
            const res = await fetch('/api/comments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ testId, userName, text: newComment.trim() }),
            });
            if (res.ok) {
                setNewComment('');
                setCommentBlockInfo(null);
                fetchComments();
            } else {
                let data = null;
                try {
                    data = await res.json();
                } catch {
                    data = null;
                }

                if (res.status === 403) {
                    setCommentBlockInfo({
                        isBlocked: true,
                        reason: data?.reason || data?.error || 'Blocked by admin',
                    });
                }
            }
        } catch (e) {
            console.error('Failed to post comment', e);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="mt-6 lg-panel rounded-2xl overflow-hidden">
            <div className="lg-subpanel p-4 border-b flex items-center gap-2">
                <MessageSquare className="text-blue-500" size={18} />
                <h3 className="font-bold text-gray-800 dark:text-gray-200">Comments ({comments.length})</h3>
            </div>

            {/* Comment Input */}
            <div className="p-4 border-b border-gray-50 dark:border-gray-700/30">
                <div className="flex gap-2">
                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
                        {userName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                        {commentBlockInfo?.isBlocked && (
                            <div className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-900/20 dark:text-amber-200">
                                <div className="flex items-start gap-2">
                                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                                    <div>
                                        <p className="font-semibold">You are blocked from posting comments.</p>
                                        <p className="opacity-90">Reason: {commentBlockInfo.reason}</p>
                                    </div>
                                </div>
                            </div>
                        )}
                        <textarea
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            placeholder="Share your thoughts about this test..."
                            disabled={commentBlockInfo?.isBlocked}
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none text-gray-900 dark:text-gray-100"
                            rows={2}
                            maxLength={5000}
                        />
                        <div className="flex justify-between items-center mt-2">
                            <span className="text-[10px] text-gray-400">{newComment.length}/5000</span>
                            <button
                                onClick={handleSubmitComment}
                                disabled={!newComment.trim() || isSubmitting || commentBlockInfo?.isBlocked}
                                className="px-4 py-1.5 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                            >
                                {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                {commentBlockInfo?.isBlocked ? 'Blocked' : 'Post'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Comments List */}
            <div className="max-h-[400px] overflow-y-auto">
                {isLoading ? (
                    <div className="p-6 text-center text-gray-400">
                        <Loader2 size={24} className="animate-spin mx-auto mb-2" />
                        <p className="text-sm">Loading comments...</p>
                    </div>
                ) : comments.length === 0 ? (
                    <div className="p-6 text-center text-gray-400">
                        <MessageSquare size={32} className="mx-auto mb-2 opacity-20" />
                        <p className="text-sm">No comments yet. Be the first to comment!</p>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-50 dark:divide-gray-700/30">
                        {comments.map((comment) => (
                            <div key={comment._id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700/20 transition-colors">
                                <div className="flex gap-3">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/30 dark:to-purple-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0">
                                        {comment.userName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{comment.userName}</span>
                                            <span className="text-[10px] text-gray-400">{timeAgo(comment.createdAt)}</span>
                                        </div>
                                        <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap break-words">{comment.text}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function TestRunner({ test, userName, userId, sessionId, userCountry, userLocation, onFinish, onRetake, onProgressUpdate, onBack, onLeaveWithoutResult, userStars, unlockedLeagues, updateUserStars, updateUserUnlocks, spendStars, activatedCheats, soundVolume = 0.8, showTranslation = true, playClickSound, addToast }) {
    const { resolvedTheme } = useTheme();
    const [currentIndex, setCurrentIndex] = useState(test.currentQuestionIndex || 0);
    const [answers, setAnswers] = useState(test.answers || {});
    const [visualStates, setVisualStates] = useState({});
    const [isFinished, setIsFinished] = useState(test.isFinished || false);
    const [animatedScorePercent, setAnimatedScorePercent] = useState(0);
    const [showLegendaryEffect, setShowLegendaryEffect] = useState(false);
    const celebrationAudioRef = useRef(null);
    const bellAudioRef = useRef(null);
    const bellWarningsPlayedRef = useRef(new Set());
    const [needsSoundTap, setNeedsSoundTap] = useState(false);
    const [showCheatSheet, setShowCheatSheet] = useState(false);
    const [expandedImage, setExpandedImage] = useState(null);
    const [skipConfirmationDisabled, setSkipConfirmationDisabled] = useState(false);
    const [dontAskAgain, setDontAskAgain] = useState(false);
    const cheatGuardEnabled = CAMERA_GUARD_MODES.has(test.difficultyMode) && !(activatedCheats?.includes('godmode'));
    const [cheatAttemptsUsed, setCheatAttemptsUsed] = useState(0);
    const [cheatGuardStatus, setCheatGuardStatus] = useState('inactive');
    const [cheatGuardMessage, setCheatGuardMessage] = useState('');
    const cheatAttemptsRef = useRef(0);
    const cheatAutoFinishRef = useRef(false);
    const [cameraRetryCount, setCameraRetryCount] = useState(0);
    const [cameraGuardProgress, setCameraGuardProgress] = useState(0);
    const [cameraGuardErrorType, setCameraGuardErrorType] = useState('');
    const violationCooldownRef = useRef({});
    const cameraStatusRef = useRef('inactive');
    const cameraSnapshotRef = useRef(null);
    const lastSnapshotAtRef = useRef(0);
    const isCameraGuardPreparing = cheatGuardEnabled && ['inactive', 'starting'].includes(cheatGuardStatus);

    useEffect(() => {
        cameraStatusRef.current = cheatGuardStatus;
    }, [cheatGuardStatus]);

    const captureCameraSnapshot = useCallback((videoEl) => {
        if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return null;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 180;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.42);
        } catch {
            return null;
        }
    }, []);

    const stopCelebrationSound = () => {
        const audio = celebrationAudioRef.current;
        if (!audio) return;
        try {
            audio.pause();
            audio.currentTime = 0;
        } catch { }
    };

    const playCelebrationSound = async () => {
        const audio = celebrationAudioRef.current;
        if (!audio) return;
        try {
            audio.currentTime = 0;
            await audio.play();
            setNeedsSoundTap(false);
        } catch (e) {
            // Autoplay may be blocked unless user taps/clicks
            setNeedsSoundTap(true);
        }
    };

    // Prepare celebration audio once
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (celebrationAudioRef.current) return;
        createSafeAudio('celebration').then(audio => {
            if (audio) {
                // eslint-disable-next-line
                try {
                    audio.preload = 'auto';
                    audio.volume = Math.max(0, Math.min(1, soundVolume));
                    celebrationAudioRef.current = audio;
                } catch { }
            }
        });

        return () => {
            stopCelebrationSound();
        };
    }, []);

    // Prepare bell warning audio once (short ding-dong for last seconds warning)
    useEffect(() => {
        if (typeof window === "undefined") return;
        if (bellAudioRef.current) return;
        createSafeAudio('clock').then(audio => {
            if (audio) {
                try {
                    audio.preload = 'auto';
                    audio.volume = Math.max(0, Math.min(1, soundVolume));
                    bellAudioRef.current = audio;
                } catch { }
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Keep bell volume in sync
    useEffect(() => {
        const audio = bellAudioRef.current;
        if (!audio) return;
        audio.volume = Math.max(0, Math.min(1, soundVolume));

    }, [soundVolume]);
    useEffect(() => {
        const audio = celebrationAudioRef.current;
        if (!audio) return;
        audio.volume = Math.max(0, Math.min(1, soundVolume));
    }, [soundVolume]);

    // Try to play as soon as the congratulations/finished screen shows
    useEffect(() => {
        if (!isFinished) {
            setNeedsSoundTap(false);
            stopCelebrationSound();
            return;
        }
        const score = test.questions.reduce((acc, q, idx) => {
            const ua = answers[idx];
            const ca = q.correct_answer;
            const norm = (s) => s ? s.split(',').map(x => x.trim()).sort().join(',') : '';
            if (norm(ua) === norm(ca)) return acc + 1;
            if (ca && ca.includes(',')) {
                const correctIds = ca.split(',').map(s => s.trim());
                const userIds = (ua || '').split(',').map(s => s.trim()).filter(id => id && id !== 'NO_MATCH');
                const correctMatches = userIds.filter(id => correctIds.includes(id)).length;
                if (correctIds.length > 0) return acc + (correctMatches / correctIds.length);
            }
            return acc;
        }, 0);
        const totalQuestions = test.questions.length;
        const percentage = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;

        if (percentage >= 70) {
            playCelebrationSound();
        } else {
            setNeedsSoundTap(false);
            stopCelebrationSound();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isFinished, test.questions, answers]);

    // Fallback: if autoplay blocked, play on the next user click/tap anywhere
    useEffect(() => {
        if (!needsSoundTap || typeof window === 'undefined') return;
        const handler = () => {
            playCelebrationSound();
        };
        window.addEventListener('click', handler, { once: true });
        return () => window.removeEventListener('click', handler);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [needsSoundTap]);

    useEffect(() => {
        if (isFinished) {
            const score = test.questions.reduce((acc, q, idx) => {
                const ua = answers[idx];
                const ca = q.correct_answer;
                const norm = (s) => s ? s.split(',').map(x => x.trim()).sort().join(',') : '';
                if (norm(ua) === norm(ca)) return acc + 1;
                if (ca && ca.includes(',')) {
                    const correctIds = ca.split(',').map(s => s.trim());
                    const userIds = (ua || '').split(',').map(s => s.trim()).filter(id => id && id !== 'NO_MATCH');
                    const correctMatches = userIds.filter(id => correctIds.includes(id)).length;
                    if (correctIds.length > 0) return acc + (correctMatches / correctIds.length);
                }
                return acc;
            }, 0);
            const totalQuestions = test.questions.length;
            const percentage = Math.round((score / totalQuestions) * 100);

            // Small delay to allow render before animating
            const timer = setTimeout(() => {
                setAnimatedScorePercent(percentage);
                if (percentage === 100) {
                    setShowLegendaryEffect(true);
                    confetti({
                        particleCount: 100,
                        spread: 70,
                        origin: { y: 0.6 },
                        zIndex: 9999
                    });

                    setTimeout(() => setShowLegendaryEffect(false), 3000);
                }
            }, 100);
            return () => clearTimeout(timer);
        } else {
            setAnimatedScorePercent(0);
        }
    }, [isFinished, test.questions, answers]);

    // Determine max hints based on unlocks
    const getMaxHints = (mode) => {
        let max = 0;
        const diffConfig = DIFFICULTIES.find(d => d.id === mode);
        if (diffConfig) max = diffConfig.hints; // Default

        // Apply Multipliers
        // Legendary: ~3.33x -> Easy(3->10)
        // Mythic: ~5x -> Easy(3->15)

        let multiplier = 1;
        if (unlockedLeagues && unlockedLeagues.includes('Mythic')) multiplier = 5;
        else if (unlockedLeagues && unlockedLeagues.includes('Legendary')) multiplier = 3.33;

        // Apply to base. 
        // Easy (3): 3 * 3.33 ~ 10. 3 * 5 = 15.
        // Middle (1): 1 * 3.33 ~ 3. 1 * 5 = 5.
        // Hard/Insane/Impossible (0). Multiplier doesn't help if base is 0.
        // But user said: "qolgan mode larda mos ravishda bolsin" which implies they should also get bonuses?
        // Usually Hard/Insane have 0 hints. 10 * 0 = 0.
        // Let's assume user wants *some* hints even in hard modes if they are Legendary?
        // Or strictly proportional. 
        // Let's assume strictly proportional to *Easy* base if base is 0? No, that's cheating.
        // Let's stick to Easy/Middle multipliers first.
        // If mode is 'hard' (0), maybe give 1 for Legendary, 2 for Mythic?
        // If mode is hard (0), hints stay 0 — no bonus for Legendary/Mythic
        if (max === 0) {
            return 0;
        }
        max = Math.round(max * multiplier);

        return max;
    };

    const initialHintsCount = test.hintsLeft !== undefined ? test.hintsLeft : getMaxHints(test.difficultyMode);
    const [hintsLeft, setHintsLeft] = useState(initialHintsCount);
    const [revealedHints, setRevealedHints] = useState(test.revealedHints || {}); // { qIdx: [id1, id2] }

    // Logic for Spinner Bonus Hints
    const [extraHints, setExtraHints] = useState(0);
    useEffect(() => {
        const storedExtra = localStorage.getItem('examApp_extraHints');
        if (storedExtra) setExtraHints(parseInt(storedExtra, 10));
    }, []);

    // Timed Mode State
    const difficultyConfig = DIFFICULTIES.find(d => d.id === test.difficultyMode) || DIFFICULTIES[0];
    const baseTimeLimit = difficultyConfig.timeLimit; // seconds or null

    // Initial Time is Base + Banked (only for current question, but careful about resuming)
    // If resuming, `test.timeLeft` might be saved? `timeLeft` isn't in onProgressUpdate schema explicitly I think?
    // Let's assume new question or reset.
    // If we have saved progress, we probably should have saved `timeLeft`.
    // For now, let's treat "initialTime" as the starting pool for the *current* question.

    // If we are strictly following "Impossible" mode per-question timer:
    // When index changes, we reset `timeLeft`.

    // Restore BankedTime State
    const [bankedTime, setBankedTime] = useState(test.bankedTime || 0);

    const getQuestionsTimeLimit = () => {
        if (test.difficultyMode === 'impossible' && baseTimeLimit) {
            return baseTimeLimit + bankedTime;
        }
        return baseTimeLimit;
    };

    const [currentQuestionTimeLimit, setCurrentQuestionTimeLimit] = useState(getQuestionsTimeLimit());
    const [timeLeft, setTimeLeft] = useState(test.timeLeft !== undefined ? test.timeLeft : currentQuestionTimeLimit);

    // Track first render to handle resume gracefully
    const isFirstRender = useRef(true);

    // Reset logic when question changes (Standard for Impossible mode which is usually per question)
    useEffect(() => {
        // Skip reset on first render if we have a resumed time to preserve it
        if (isFirstRender.current) {
            isFirstRender.current = false;
            if (test.timeLeft !== undefined) return;
        }

        // When index changes, reset timer
        if (baseTimeLimit !== null && !isFinished) {
            // Reset to base time limit + bonus
            const newLimit = (test.difficultyMode === 'impossible' ? baseTimeLimit + bankedTime : baseTimeLimit);
            setCurrentQuestionTimeLimit(newLimit);
            setTimeLeft(newLimit);
        }
    }, [currentIndex, baseTimeLimit, isFinished]); // Removed bankedTime from deps because we act on index change

    // Reset bell warnings when question changes
    useEffect(() => {
        bellWarningsPlayedRef.current = new Set();
    }, [currentIndex]);

    // Timer Countdown Effect
    useEffect(() => {
        if (baseTimeLimit === null || isFinished || isCameraGuardPreparing) return;

        const timer = setInterval(() => {
            setTimeLeft(prev => {
                // Bell warning: play ding-dong at 6s, 4s, 2s remaining
                const bellMilestones = [6, 4, 2];
                if (bellMilestones.includes(prev) && !bellWarningsPlayedRef.current.has(prev)) {
                    bellWarningsPlayedRef.current.add(prev);
                    const bell = bellAudioRef.current;
                    if (bell) {
                        try {
                            bell.currentTime = 0;
                            bell.play().catch(() => {});
                        } catch { }
                    }
                }

                if (prev <= 1) {
                    clearInterval(timer);
                    proceedToNext(0); // Auto-skip with 0 time left
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [currentIndex, isFinished, answers, baseTimeLimit, isCameraGuardPreparing]); // Re-start when index changes

    const [showConfirmFinish, setShowConfirmFinish] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    // Report System State
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportReason, setReportReason] = useState("");
    const [isReporting, setIsReporting] = useState(false);
    const [activeReportQuestion, setActiveReportQuestion] = useState(null);
    const [showConfirmSkip, setShowConfirmSkip] = useState(false);

    // AI Help State
    const [aiAnalysis, setAiAnalysis] = useState(null);
    const [captchaToken, setCaptchaToken] = useState(null);
    const [captchaTriggered, setCaptchaTriggered] = useState(false);
    const [isAiLoading, setIsAiLoading] = useState(false);
    const captchaPendingRef = useRef(false);
    const onCaptchaToken = useCallback((t) => {
        setCaptchaToken(t);
        setCaptchaTriggered(false);
        // If captcha was pending (triggered by Ask AI), proceed with API call
        if (captchaPendingRef.current) {
            captchaPendingRef.current = false;
            setIsAiLoading(true);
            // Small delay to let state settle before doAskAI runs
            setTimeout(() => doAskAI(t), 50);
        }
    }, []);
    
    // Voice Control State
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef(null);
    const isListeningRef = useRef(false);

    useEffect(() => {
        isListeningRef.current = isListening;
    }, [isListening]);

    const toggleVoiceControl = () => {
        if (isCameraGuardPreparing) return;
        if (!recognitionRef.current) {
            alert("Voice control is not supported in this browser.");
            return;
        }

        if (isListening) {
            recognitionRef.current.stop();
            setIsListening(false);
        } else {
            try {
                recognitionRef.current.start();
                setIsListening(true);
            } catch (e) {
                console.error("Failed to start speech recognition", e);
            }
        }
    };
    


    // Reset AI analysis when question changes
    useEffect(() => {
        setAiAnalysis(null);
    }, [currentIndex]);

    const doAskAI = async (token) => {
        const currentQ = test.questions[currentIndex];
        if (!currentQ) return;

        try {
            const response = await fetch('/api/ai-help', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question: currentQ.question,
                    options: currentQ.shuffledOptions.map(o => ({ id: o.id, text: o.text })),
                    captchaToken: token
                })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok && response.status === 429) {
                setAiAnalysis("AI limitga yetdi. Birozdan keyin qayta urinib ko'ring.");
                return;
            }
            if (data.analysis) {
                setAiAnalysis(data.analysis);
            } else if (data.error) {
                const details = data.details ? `\n\nDetails: ${data.details}${data.score !== undefined ? ` (score: ${data.score})` : ''}` : '';
                setAiAnalysis(`${data.error}${details}`);
            } else {
                setAiAnalysis("Sorry, I couldn't analyze this question.");
            }
        } catch (error) {
            console.error("Failed to get AI help", error);
            setAiAnalysis("Error connecting to AI service.");
        } finally {
            setIsAiLoading(false);
            setCaptchaToken(null);
        }
    };

    const handleAskAI = () => {
        if (isCameraGuardPreparing) return;
        const currentQ = test.questions[currentIndex];
        if (!currentQ) return;

        setAiAnalysis(null);

        if (captchaToken) {
            setIsAiLoading(true);
            doAskAI(captchaToken);
        } else {
            // Captcha token yo'q - trigger captcha challenge
            captchaPendingRef.current = true;
            setCaptchaTriggered(true);
            setIsAiLoading(true);
        }
    };

    const [activeUsers, setActiveUsers] = useState([]);

    // User local country state isn't available inside TestRunner props unless passed.
    // However, we need to send it in heartbeat.
    // We can fetch it again or pass it. 
    // Fetching again is easiest to avoid prop drilling mania for now, or just use localStorage if we saved it.
    // To keep it clean, let's grab it from localStorage if available or re-fetch lightly.
    // Actually, TestRunner is child of Home, but Home holds the state `userCountry`.
    // Let's pass `userCountry` as prop to TestRunner.

    // question was already defined above, so we don't need to define it again.
    // However, the above definition variable name was changed to 'currentQuestionItem'.
    // BUT the 'handleUseHint' function below uses valid 'question' variable which was previously defined here.
    // So if we removed this line, 'question' would be undefined in handleUseHint.
    // Wait, the error said "question is defined MULTIPLE times".
    // This means it IS defined somewhere else in the same scope.
    // Let's check where else 'question' is defined.
    // Ah, I see I added `const question = test.questions[currentIndex]` in my previous edit block, 
    // but it seems there was ALREADY one defined at line 4892.
    // AND I added `currentQuestionItem` in the fix above, but kept the old variable name in `handleUseHint`.

    // The fix is: Ensure only ONE definition exists.
    // My previous edit removed the DUPLICATE definition I introduced, but I renamed it `currentQuestionItem`.
    // So now we have `currentQuestionItem` (from my fix) AND `question` (from line 4892).
    // But wait, the error is likely because I pasted the code block that introduced a NEW `question` variable while one existed.
    // Since I renamed my new variable to `currentQuestionItem`, the clash should be gone IF the scopes are correct.
    
    // However, I see line 4892 in the `read_file` output above: `const question = test.questions[currentIndex];`
    
    // Let's simply use the existing `question` variable everywhere and remove my `currentQuestionItem` alias if it confuses things,
    // OR just remove the re-declaration.
    
    // Since the code above (lines 5360+) uses `question` variable extensively, we should keep `const question`.
    // The error happened because I pasted a block into the bottom of the component that declared `const question = ...` AGAIN.
    // Now that I renamed the bottom one to `currentQuestionItem`, the code below it (that I also pasted) might be using `currentQuestionItem`.
    
    // Let's check where I used `currentQuestionItem`.
    // `const rawCorrect = currentQuestionItem.correct_answer;`
    
    // This looks correct. I renamed the local variable in the bottom block.
    // So the top block (line 4892) still defines `question`.
    // And my bottom block defines `currentQuestionItem`.
    
    // BUT, `handleUseHint` (line 4895) uses `question`. That is fine, it uses the top one.
    
    // So why did the compilation fail? 
    // Because in my PREVIOUS edit (before the rename), I had:
    // `const question = test.questions[currentIndex];` (at bottom)
    // AND `const question = test.questions[currentIndex];` (at top, line 4892).
    
    // My last edit fixed the variable name collision by renaming the bottom one to `currentQuestionItem`.
    // So the compilation error "question is defined multiple times" SHOULD be resolved now.
    
    // The user just reported the error. I have APPLIED the fix.
    // I should now verify if there are any other conflicts or if I need to clean up.
    
    // Let's just remove the top definition if it's redundant? No, `handleUseHint` is defined right after it and uses it.
    // The structure is:
    // function TestRunner(...) {
    //    ...
    //    const question = test.questions[currentIndex]; // LINE 4892
    //    ...
    //    const handleUseHint = ... uses question ...
    //    ...
    //    // MY ADDED CODE AT BOTTOM:
    //    const currentQuestionItem = test.questions[currentIndex];
    //    ...
    // }
    
    // This is valid JS (two different variables, same value).
    // Compilation should pass.
    
    // Wait, the user error message showed the error at line 4892:
    // 4892 |     const question = test.questions[currentIndex];
    //      |           ^^^^^^^^
    //      |               previous definition of `question` here
    
    // This implies there was a SUBSEQUENT definition that caused the error.
    // My previous edit (`currentQuestionItem`) fixed the *subsequent* definition.
    
    // So I just need to confirm to the user that it is fixed.
    // BUT, I should check if `handleAnswer` or other functions inside the component depend on `question` variable being available globally in the scope.
    // Yes, `handleAnswer` uses `question` in dependency array and body.
    
    // So `const question` at line 4892 is VITAL.
    // My new `currentQuestionItem` at the bottom is redundant but harmless.
    // I will remove `currentQuestionItem` and just reuse `question` to be cleaner.
    
    // Let's find where `currentQuestionItem` is defined and replace it with `question` (since `question` is already in scope).
    
    const question = test.questions[currentIndex];

    // Hint Logic
    const handleUseHint = (shouldBuy = false) => {
        if (isCameraGuardPreparing) return;
        
        // Hard/Insane/Impossible modes: no hints allowed (except godmode)
        const diffConfig = DIFFICULTIES.find(d => d.id === test.difficultyMode);
        if (diffConfig?.hints === 0 && !activatedCheats?.includes('godmode')) return;
        
        const infiniteHints = activatedCheats?.includes('dontgiveup') || activatedCheats?.includes('godmode');
        
        let purchased = false;

        // Check if we have hints available
        const hasHints = hintsLeft > 0 || extraHints > 0 || infiniteHints;

        if (!hasHints) {
            if (shouldBuy) {
               if (userStars >= 5) {
                   if (spendStars(5)) {
                       purchased = true;
                   } else {
                       return; // Transaction failed
                   }
               } else {
                   alert("Not enough stars! You need 5 stars for a hint.");
                   return;
               }
            } else {
                return; // No hints and no purchase
            }
        }
        
        if (isFinished) return;

        const currentRevealed = revealedHints[currentIndex] || [];

        // Multi-choice correct answer parsing
        const correctIds = question.correct_answer.includes(',')
            ? question.correct_answer.split(',').map(s => s.trim())
            : [question.correct_answer];

        // Check if matching question (Drag & Drop)
        const isMatching = question.shuffledOptions.some(o => isMatchingOptionText(o.text));

        if (isMatching) {
            // Limit hints to number of correct pairs
            if (currentRevealed.length >= correctIds.length) return;

            const newRevealed = [...currentRevealed, `HINT_${Date.now()}`];
            setRevealedHints(prev => ({
                ...prev,
                [currentIndex]: newRevealed
            }));

            // Consume hint
            if (infiniteHints) return;
            
            if (purchased) return; // Consumed stars instead of hint count

            if (hintsLeft > 0) {
                setHintsLeft(prev => prev - 1);
            } else if (extraHints > 0) {
                const newVal = extraHints - 1;
                setExtraHints(newVal);
                localStorage.setItem('examApp_extraHints', newVal.toString());
            }
            return;
        }

        // Only consider options that are WRONG and NOT YET REVEALED
        const incorrectOptions = question.shuffledOptions.filter(o =>
            !correctIds.includes(o.id) &&
            !currentRevealed.includes(o.id)
        );

        if (incorrectOptions.length === 0) return; // No more hints possible

        // Eliminate one random incorrect option
        const toEliminate = incorrectOptions[Math.floor(Math.random() * incorrectOptions.length)];

        const newRevealed = [...(revealedHints[currentIndex] || []), toEliminate.id];

        setRevealedHints(prev => ({
            ...prev,
            [currentIndex]: newRevealed
        }));

        // Auto-select if ONLY correct answers remain
        // Check if we have eliminated ALL incorrect options
        const totalIncorrectCount = question.shuffledOptions.length - correctIds.length;

        if (newRevealed.length >= totalIncorrectCount) {
            // Auto-fill logic checks
            if (question.correct_answer.includes(',')) {
                // For multi: verify we haven't already answered fully? 
                // Just set the answer to the normalized correct string if empty
                if (!answers[currentIndex]) {
                    const sortedCorrect = correctIds.sort().join(', ');
                    setAnswers(prev => ({ ...prev, [currentIndex]: sortedCorrect }));
                }
            } else {
                // Single choice
                if (!answers[currentIndex]) {
                    // Can safely call handleAnswer for single ID
                    handleAnswer(question.correct_answer);
                }
            }
        }

        if (infiniteHints) return; // Don't consume hints
        
        if (purchased) return; // Consumed stars

        if (hintsLeft > 0) {
            setHintsLeft(prev => prev - 1);
        } else if (extraHints > 0) {
            const newVal = extraHints - 1;
            setExtraHints(newVal);
            localStorage.setItem('examApp_extraHints', newVal.toString());
        }
    };

    // Find translation if available
    const translatedQuestion = test.translationContent?.test_questions?.find(q => q.id === question.id);

    const totalQuestions = test.questions.length;

    // Determine which question is being reported (default to current if not set)
    const reportingQuestion = activeReportQuestion || question;

    // Use a ref to access current onProgressUpdate without triggering effect
    const onProgressUpdateRef = useRef(onProgressUpdate);
    useEffect(() => {
        onProgressUpdateRef.current = onProgressUpdate;
    });

    // Report progress to parent whenever state changes
    useEffect(() => {
        if (!isFinished) {
            if (onProgressUpdateRef.current) {
                onProgressUpdateRef.current({
                    questions: test.questions, // Keep the same shuffled order
                    currentQuestionIndex: currentIndex,
                    answers: answers,
                    hintsLeft,
                    revealedHints,
                    difficultyMode: test.difficultyMode, // SAVE DIFFICULTY MODE
                    bankedTime, // Save banked time too for correct resume
                    timeLeft: timeLeft // Save remaining time for exact resume
                });
            }

            // Post to active sessions
            fetch('/api/active', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    testId: test.id,
                    userId: userId, // Use stable ID
                    sessionId,
                    name: userName,
                    progress: currentIndex,
                    total: totalQuestions,
                    difficulty: test.difficultyMode,
                    device: getDeviceType(),
                    country: userCountry,
                    questionId: question.id,
                    currentAnswer: answers[currentIndex], // Send the selected answer for the current question
                    visualState: visualStates[currentIndex],
                    cameraStatus: cameraStatusRef.current,
                    cameraSnapshot: cameraSnapshotRef.current,
                    cameraUpdatedAt: lastSnapshotAtRef.current,
                    stars: userStars, // Send star count
                    theme: resolvedTheme
                })
            }).catch(e => console.error("Active status update failed", e));
        }
    }, [currentIndex, answers, isFinished, test.questions, test.id, userName, userId, totalQuestions, userCountry, hintsLeft, revealedHints, userStars, resolvedTheme, question.id]);

    // Keep in-test presence alive even if the user pauses (no answers for a while).
    useEffect(() => {
        if (isFinished) return;
        if (!userId || !userName || !test?.id) return;

        const ping = () => {
            const hasFocus = typeof document !== 'undefined' && typeof document.hasFocus === 'function'
                ? document.hasFocus()
                : true;
            const isAfk = typeof document !== 'undefined' ? (document.hidden || !hasFocus) : false;
            const status = isAfk ? 'afk' : 'in-test';

            fetch('/api/active', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    testId: test.id,
                    userId: userId,
                    sessionId,
                    name: userName,
                    progress: currentIndex,
                    total: totalQuestions,
                    difficulty: test.difficultyMode,
                    questionId: question.id,
                    status,
                    device: getDeviceType(),
                    country: userCountry,
                    currentAnswer: answers[currentIndex],
                    visualState: visualStates[currentIndex],
                    cameraStatus: cameraStatusRef.current,
                    cameraSnapshot: cameraSnapshotRef.current,
                    cameraUpdatedAt: lastSnapshotAtRef.current,
                    stars: userStars,
                    theme: resolvedTheme
                })
            }).catch(() => { });
        };

        ping();
        const interval = setInterval(ping, 3000);
        return () => clearInterval(interval);
    }, [isFinished, test?.id, userId, userName, currentIndex, totalQuestions, userCountry, userStars, resolvedTheme, question.id, answers, visualStates]);

    // Poll for other active users
    useEffect(() => {
        const fetchActive = async () => {
            try {
                const res = await fetch(`/api/active?testId=${test.id}`);
                const data = await res.json();
                // Filter out self by ID
                const others = data.filter(u => u.userId !== userId);
                setActiveUsers(others);
            } catch (e) { console.error(e); }
        };

        const interval = setInterval(fetchActive, 5000);
        fetchActive();

        return () => clearInterval(interval);
    }, [test.id, userId]);

    const handleReportSubmit = async () => {
        if (!reportReason.trim()) return;

        setIsReporting(true);
        try {
            await fetch('/api/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    testId: test.id,
                    questionId: reportingQuestion.id,
                    questionText: reportingQuestion.question,
                    reason: reportReason,
                    user: userName
                })
            });

            setShowReportModal(false);
            setReportReason("");
            setActiveReportQuestion(null);
            alert("Thanks! We'll review this question.");
        } catch (error) {
            console.error(error);
            alert("Failed to submit report");
        } finally {
            setIsReporting(false);
        }
    };

    const handleVisualUpdate = useCallback((state) => {
        setVisualStates(prev => {
            // Only update if actually changed to prevent loop
            if (JSON.stringify(prev[currentIndex]) === JSON.stringify(state)) {
                return prev;
            }
            return { ...prev, [currentIndex]: state };
        });
    }, [currentIndex]);

    const handleAnswer = useCallback((optionId, forceOverride = false) => {
        if (isCameraGuardPreparing) return;
        playClickSound?.();

        if (forceOverride) {
            setAnswers(prev => {
                if (prev[currentIndex] === optionId) return prev;
                return ({ ...prev, [currentIndex]: optionId });
            });
            return;
        }

        // Determine if multi-select
        // Robust check: Check correct answer commas OR text label
        const isMulti = (question?.correct_answer?.includes(',')) || 
                        (question?.question && question.question.toLowerCase().includes('select all'));

        // STUDY MODE LOGIC
        if (test.difficultyMode === 'study') {
            if (isMulti) {
                 // For Multi-Select Study Mode: allow toggling (adding/removing) even if "answered"
                 // We only lock it if "Complete"? No, user should be able to experiment.
                 // So we fall through to the Multi logic below instead of returning early.
            } else {
                 // Single Choice Study: One shot only.
                 if (answers[currentIndex]) return;
                 setAnswers(prev => ({ ...prev, [currentIndex]: optionId }));
                 return;
            }
        }

        if (isMulti) {
            setAnswers(prev => {
                const currentStr = prev[currentIndex] || "";
                let currentIds = currentStr ? currentStr.split(',').map(s => s.trim()).filter(Boolean) : [];

                if (currentIds.includes(optionId)) {
                    currentIds = currentIds.filter(id => id !== optionId);
                } else {
                    currentIds.push(optionId);
                }

                // Sort alphabetically to be safe and clean
                currentIds.sort();

                const newAnswer = currentIds.join(', ');
                if (prev[currentIndex] === newAnswer) return prev;
                return { ...prev, [currentIndex]: newAnswer };
            });
        } else {
            setAnswers(prev => {
                if (prev[currentIndex] === optionId) return prev;
                return ({ ...prev, [currentIndex]: optionId });
            });
        }
    }, [currentIndex, question, playClickSound, isCameraGuardPreparing]);

    const proceedToNext = (remainingTimeOverride?: number) => {
        // Time Banking Logic
        if (test.difficultyMode === 'impossible' && baseTimeLimit !== null) {
            // FIX: Use override if provided (e.g. 0 from timeout)
            const finalTimeLabel = remainingTimeOverride !== undefined ? remainingTimeOverride : timeLeft;
            const unusedTime = Math.max(0, finalTimeLabel);
            setBankedTime(unusedTime);
        }

        const isLastQuestion = currentIndex >= totalQuestions - 1;
        const isAutoTimeout = remainingTimeOverride !== undefined && remainingTimeOverride <= 0;

        // If timer ended on the last question, finish directly without confirmation modal.
        if (isLastQuestion && isAutoTimeout) {
            confirmFinish();
            return;
        }

        if (!isLastQuestion) {
            setCurrentIndex(currentIndex + 1);
            setShowConfirmSkip(false);
        } else {
            setShowConfirmFinish(true);
        }
    };

    const handleNext = () => {
        if (isCameraGuardPreparing) return;
        // Check if answered
        if (!answers[currentIndex]) {
            if (skipConfirmationDisabled) {
                proceedToNext();
            } else {
                setShowConfirmSkip(true);
            }
            return;
        }
        proceedToNext();
    };

    // Keep latest handlers/state for recognition callbacks.
    const voiceStateRef = useRef({
        currentIndex,
        test,
        handleNext,
        handleAnswer,
        addToast
    });

    useEffect(() => {
        voiceStateRef.current = {
            currentIndex,
            test,
            handleNext,
            handleAnswer,
            addToast
        };
    }, [currentIndex, test, handleNext, handleAnswer, addToast]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) return;

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.lang = navigator.language || 'en-US';
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
            const { currentIndex, test, handleNext, handleAnswer, addToast } = voiceStateRef.current;

            const last = event.results.length - 1;
            const transcript = event.results[last][0].transcript
                .trim()
                .toLowerCase()
                .replace(/[.?!,]/g, '');

            if (addToast) {
                addToast('Mic', `Heard: "${transcript}"`, 'info');
            }

            let selectedIndex = -1;
            if (['a', 'hey', 'ay', 'option a', 'а', 'эй'].includes(transcript)) selectedIndex = 0;
            else if (['b', 'bee', 'be', 'bi', 'baby', 'option b', 'б', 'би', 'бе'].includes(transcript)) selectedIndex = 1;
            else if (['c', 'see', 'sea', 'si', 'ci', 'option c', 'с', 'си'].includes(transcript)) selectedIndex = 2;
            else if (['d', 'dee', 'di', 'die', 'option d', 'д', 'ди'].includes(transcript)) selectedIndex = 3;
            else if (['next', 'next question', 'go next', 'skip', 'continue', 'keyingi', 'davom et'].includes(transcript)) {
                handleNext();
                return;
            }

            if (selectedIndex !== -1) {
                const options = test.questions[currentIndex]?.shuffledOptions;
                if (options && options[selectedIndex]) {
                    handleAnswer(options[selectedIndex].id);
                }
            }
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error', event.error);
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
                setIsListening(false);
                return;
            }

            if (isListeningRef.current && ['no-speech', 'aborted', 'audio-capture'].includes(event.error)) {
                try {
                    recognition.start();
                } catch {
                    setIsListening(false);
                }
            }
        };

        recognition.onend = () => {
            if (isListeningRef.current) {
                try {
                    recognition.start();
                    return;
                } catch {
                    // fall through and stop listening
                }
            }
            setIsListening(false);
        };

        recognitionRef.current = recognition;

        return () => {
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.onend = null;
                    recognitionRef.current.stop();
                } catch {
                    // ignore cleanup errors
                }
            }
        };
    }, []);




    // Clear active user session on unmount or finish
    useEffect(() => {
        const cleanup = () => {
            fetch(`/api/active?userId=${userId}`, { method: 'DELETE', keepalive: true });
        };
        // Add beforeunload for tab close
        window.addEventListener('beforeunload', cleanup);

        return () => {
            window.removeEventListener('beforeunload', cleanup);
            cleanup();
        };
    }, [test.id, userId]);

    // Force scroll to current question if it rendered off-screen
    // (Only if not study mode or if needed)
    
    
    // Study Mode Instant Result Helpers
    const isStudyMode = test.difficultyMode === 'study';
    const userAnswer = answers[currentIndex];
    
    // NEW: Logic for "Checkboxes" (Multi-Select) in Study Mode
    // 1. Next button only appears when ALL correct answers are selected.
    // 2. Wrong answers are marked red immediately, but do NOT stop the user from finding the rest.
    const isMultiSelect = (question.correct_answer && String(question.correct_answer).includes(',')) || 
                          (question.question && question.question.toLowerCase().includes('select all'));
                          
    const correctIds = (question.correct_answer && String(question.correct_answer).includes(',')) ? String(question.correct_answer).split(',').map(s => s.trim()) : [String(question.correct_answer || "")];
    const isMatching = question.shuffledOptions?.every(o => isMatchingOptionText(o.text)) ?? false;

    let isStudyComplete = false;
    
    if (isStudyMode) {
        if (isMatching) {
             // For Matching: "Complete" means user filled all slots.
             // Our component sends a value (even NO_MATCH) ONLY when all filled in study mode.
             // So existence of answer is enough.
             isStudyComplete = !!userAnswer;
        } else if (isMultiSelect) {
            // Check if user has found ALL correct IDs
            const userSelected = userAnswer ? userAnswer.split(',').map(s => s.trim()) : [];
            // COMPLETE if every Correct ID is in userSelected
            const allFound = correctIds.every(id => userSelected.includes(id));
            isStudyComplete = allFound;
        } else {
            // Single choice: Complete as soon as defined
            isStudyComplete = !!userAnswer;
        }
    }

    // "studyHasAnswered" previously blocked inputs. 
    // Now we split behavior:
    // - Inputs Disabled?
    //   - Single: YES, if answered.
    //   - Multi: NO, even if answered some, keep open until complete? Or never disable? 
    //     Let's disable INDIVIDUAL buttons in render loop instead.
    
    // Keep 'studyHasAnswered' for compatibility with single-choice logic if used elsewhere, 
    // but prefer 'isStudyComplete' for Next Button visibility.
    const studyHasAnswered = isStudyComplete; 

    // Next Question Button handler for Study Mode
    const handleStudyNext = () => {
        proceedToNext();
    };

    const confirmFinish = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);

        try {
            let score = 0;
            test.questions.forEach((q, idx) => {
                if (isTextInputQuestion(q) && q.grading === 'manual') return;

                const ua = answers[idx];
                const ca = q.correct_answer;

                // Normalize helper
                const norm = (s) => s ? s.split(',').map(x => x.trim()).sort().join(',') : '';

                if (norm(ua) === norm(ca)) {
                    score++;
                } else if (ca && ca.includes(',')) {
                    // Partial Credit for Multi/Matching
                    const correctIds = ca.split(',').map(s => s.trim());
                    const userIds = (ua || '').split(',').map(s => s.trim());

                    // Filter out empty or invalid "NO_MATCH"
                    const validUserIds = userIds.filter(id => id && id !== 'NO_MATCH');

                    // Count CORRECT matches (User selected specific correct option)
                    const correctMatches = validUserIds.filter(id => correctIds.includes(id)).length;

                    // Count WRONG selections (User selected an incorrect option)
                    // Usually in partial credit, wrong answers might penalize or just not count.
                    // User request: "1/3 per correct answer".
                    // Standard logic: Score = Correctly Selected / Total Correct Options.
                    // Does selecting a WRONG answer subtract? 
                    // Usually simple partial credit is just (Right / TotalRights).
                    // If I select A, B (Correct: A, B, C) -> 2/3.
                    // If I select A, B, D (Correct: A, B, C) -> 2/3 (D ignores) or penalty?
                    // Let's stick to simple ratio of covered correct answers.

                    if (correctIds.length > 0) {
                        score += (correctMatches / correctIds.length);
                    }
                }
            });

            // Calculate duration
            const endTime = Date.now();
            const durationMs = endTime - (test.startTime || endTime); // prevent negative if startTime missing based on reload

            // Remove from active users list specifically on finish
            try {
                await fetch(`/api/active?userId=${userId}`, { method: 'DELETE' });
            } catch (e) {
                console.error("Failed to clear active session", e);
            }

            // Submit to leaderboard (Skip for study mode)
            if (test.difficultyMode !== 'study') {
                await fetch('/api/leaderboard', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: userName,
                        testId: test.id, // Save ID for filtering
                        testName: test.name, // Ensure this matches schema
                        category: test.category, // Save subject/folder name
                        score: score,
                        total: test.questions.filter(q => !(isTextInputQuestion(q) && q.grading === 'manual')).length,
                        date: new Date().toISOString(),
                        duration: durationMs,
                        questions: test.questions, // Store snapshot
                        answers: answers,
                        difficulty: test.difficultyMode, // Save Difficulty to Leaderboard
                        country: (userLocation && userLocation.country_code) || userCountry || null,
                        city: (userLocation && userLocation.city) || null,
                        region: (userLocation && userLocation.region) || null
                    })
                });
            }

            setIsFinished(true);
            setShowConfirmFinish(false);

            // --- NEW REWARD LOGIC ---
            // 1. Stars: "har bir togri savolga yulduz berilsin"
            let starMultiplier = 1;
            if (unlockedLeagues && unlockedLeagues.includes('Mythic')) starMultiplier = 2;
            else if (unlockedLeagues && unlockedLeagues.includes('Legendary')) starMultiplier = 1.5;

            const starsEarned = Math.floor(score * starMultiplier);

            if (updateUserStars) {
                // Add score to current stars
                updateUserStars(starsEarned);
            }

            // 2. Achievements (Unlocks)
            // Check if achieved Mythic/Legendary
            const league = getLeague(score, totalQuestions, test.difficultyMode, durationMs, test.questions, answers);
            if (updateUserUnlocks && league.name) {
                updateUserUnlocks(league.name);
            }

            // Pass up results
            onFinish({ answers, isFinished: true, score });
        } catch (error) {
            console.error("Finish error", error);
            alert("Error submitting results. Please try again.");
            setIsSubmitting(false);
        }
    };

    const reportCheatViolation = async (violationType, message, meta = {}, instantBlock = false) => {
        const now = Date.now();
        const cooldownKey = String(violationType || 'unknown');
        const lastAt = violationCooldownRef.current[cooldownKey] || 0;
        if (!instantBlock && now - lastAt < 7000) return;
        violationCooldownRef.current[cooldownKey] = now;

        let nextUsed, attemptsLeft;
        if (instantBlock) {
            nextUsed = CAMERA_GUARD_MAX_ATTEMPTS;
            attemptsLeft = 0;
            cheatAttemptsRef.current = CAMERA_GUARD_MAX_ATTEMPTS;
            setCheatAttemptsUsed(CAMERA_GUARD_MAX_ATTEMPTS);
            setCheatGuardMessage(`${message}. Test avtomatik tugatildi.`);
        } else {
            nextUsed = Math.min(CAMERA_GUARD_MAX_ATTEMPTS, cheatAttemptsRef.current + 1);
            attemptsLeft = Math.max(0, CAMERA_GUARD_MAX_ATTEMPTS - nextUsed);
            cheatAttemptsRef.current = nextUsed;
            setCheatAttemptsUsed(nextUsed);
            setCheatGuardMessage(`${message}. ${attemptsLeft} attempts qoldi.`);
        }

        if (addToast) {
            addToast(
                attemptsLeft > 0 ? '\u26a0\ufe0f Warning' : '\ud83d\uded1 Test Auto-Finished',
                attemptsLeft > 0
                    ? `${message}. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} qoldi.`
                    : `${message}. Test avtomatik tugatildi.`,
                attemptsLeft > 0 ? 'warning' : 'error'
            );
        }

        fetch('/api/cheat/violation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId,
                userName,
                testId: test.id,
                testName: test.name,
                difficulty: test.difficultyMode,
                violationType,
                message,
                attemptsUsed: nextUsed,
                attemptsLeft,
                meta: { ...meta, instantBlock },
            }),
        }).catch(() => { });

        if (attemptsLeft <= 0 && !cheatAutoFinishRef.current && !isSubmitting) {
            cheatAutoFinishRef.current = true;
            setTimeout(() => {
                confirmFinish();
            }, 150);
        }
    };

    useEffect(() => {
        if (isFinished) return;
        if (activatedCheats?.includes('godmode')) return;

        const startedAt = Date.now();
        let hiddenSince = null;
        let blurSince = null;

        const REPORT_AFTER_HIDDEN_MS = 900;
        const REPORT_AFTER_BLUR_MS = 1500;
        const WARMUP_MS = 7000;

        const shouldIgnoreWarmup = () => (Date.now() - startedAt) < WARMUP_MS;

        const reportFocusLoss = (source, durationMs) => {
            if (shouldIgnoreWarmup()) return;
            void reportCheatViolation(
                'external_navigation',
                'Test oynasidan chiqish aniqlandi',
                {
                    source,
                    durationMs: Math.max(0, Math.round(durationMs || 0)),
                    hidden: Boolean(document.hidden),
                    hasFocus: typeof document.hasFocus === 'function' ? document.hasFocus() : true,
                }
            );
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                hiddenSince = Date.now();
                return;
            }

            if (hiddenSince) {
                const duration = Date.now() - hiddenSince;
                hiddenSince = null;
                if (duration >= REPORT_AFTER_HIDDEN_MS) {
                    reportFocusLoss('visibilitychange', duration);
                }
            }
        };

        const handleBlur = () => {
            blurSince = Date.now();
        };

        const handleFocus = () => {
            if (!blurSince) return;
            const duration = Date.now() - blurSince;
            blurSince = null;
            if (duration >= REPORT_AFTER_BLUR_MS) {
                reportFocusLoss('blur', duration);
            }
        };

        const handleKeyDown = (e) => {
            const key = (e.key || '').toLowerCase();
            const ctrlOrMeta = e.ctrlKey || e.metaKey;

            const suspiciousShortcut =
                (ctrlOrMeta && ['t', 'n', 'l', 'k', 'w'].includes(key)) ||
                (e.altKey && key === 'tab') ||
                (e.metaKey && key === 'tab');

            if (!suspiciousShortcut || shouldIgnoreWarmup()) return;

            void reportCheatViolation(
                'external_navigation_shortcut',
                'Tashqi tab yoki oynaga o`tish shortcut urinish aniqlandi',
                {
                    key,
                    ctrlKey: e.ctrlKey,
                    shiftKey: e.shiftKey,
                    altKey: e.altKey,
                    metaKey: e.metaKey,
                }
            );
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('blur', handleBlur);
        window.addEventListener('focus', handleFocus);
        window.addEventListener('keydown', handleKeyDown, true);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('blur', handleBlur);
            window.removeEventListener('focus', handleFocus);
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [isFinished, activatedCheats, reportCheatViolation]);

    useEffect(() => {
        if (!cheatGuardEnabled || isFinished) {
            setCheatGuardStatus('inactive');
            return;
        }

        let isStopped = false;
        let stream = null;
        let tickTimer = null;
        let objectDetector = null;
        let faceDetector = null;
        let lookingAwaySince = null;
        let faceDistanceSince = null;

        const video = document.createElement('video');
        video.setAttribute('playsinline', 'true');
        video.muted = true;
        video.autoplay = true;

        const detectDelay = test.difficultyMode === 'impossible' ? 1100 : 1500;

        const getEyePoint = (keypoints, side) => {
            const name = side === 'left' ? 'leftEye' : 'rightEye';
            return keypoints.find(k => k?.name === name) || keypoints[side === 'left' ? 33 : 263];
        };

        const runTick = async () => {
            if (isStopped) return;

            try {
                if (video.readyState < 2 || !video.videoWidth) {
                    tickTimer = setTimeout(runTick, detectDelay);
                    return;
                }

                // --- Phone Detection (instant block) ---
                if (objectDetector) {
                    const detections = await objectDetector.detect(video, 8, 0.55);
                    const phone = detections.find(d => d.class === 'cell phone' && d.score >= 0.55);
                    if (phone) {
                        await reportCheatViolation(
                            'phone_detected',
                            'Kamerada mobile phone aniqlandi! Test bloklandi.',
                            { confidence: Number(phone.score?.toFixed?.(3) || 0) },
                            true
                        );
                        lookingAwaySince = null;
                    }
                }

                // --- Face Detection: both insane and impossible ---
                if (faceDetector) {
                    const faces = await faceDetector.estimateFaces(video, { flipHorizontal: true });

                    // Multi-face detection (2+ faces = someone is helping)
                    if (faces?.length >= 2) {
                        await reportCheatViolation(
                            'multiple_faces',
                            'Kamerada ' + faces.length + ' ta yuz aniqlandi! Yordam berish taqiqlangan!',
                            { faceCount: faces.length },
                            true
                        );
                        lookingAwaySince = null;
                    }

                    // Gaze tracking + distance monitoring: only if exactly 1 face detected
                    if (faces?.length === 1) {
                        const face = faces[0];
                        const keypoints = face.keypoints || [];
                        const nose = keypoints.find(k => k?.name === 'noseTip') || keypoints[1];
                        const leftEye = getEyePoint(keypoints, 'left');
                        const rightEye = getEyePoint(keypoints, 'right');

                        if (nose && leftEye && rightEye) {
                            // --- Gaze (looking away) detection ---
                            const leftDist = Math.max(1, Math.abs(nose.x - leftEye.x));
                            const rightDist = Math.max(1, Math.abs(rightEye.x - nose.x));
                            const ratio = leftDist / rightDist;
                            const awayThreshold = test.difficultyMode === 'impossible' ? 1.5 : 1.8;
                            const towardThreshold = test.difficultyMode === 'impossible' ? 0.5 : 0.55;
                            const lookingAway = ratio > awayThreshold || ratio < towardThreshold;

                            if (lookingAway) {
                                if (!lookingAwaySince) lookingAwaySince = Date.now();
                                const awayFor = Date.now() - lookingAwaySince;
                                const awayMs = test.difficultyMode === 'impossible' ? 1800 : 2200;
                                if (awayFor >= awayMs) {
                                    await reportCheatViolation(
                                        'backward_look',
                                        'Orqaga/yon tomonga uzoq qarash aniqlandi',
                                        { ratio: Number(ratio.toFixed(3)), durationMs: awayFor }
                                    );
                                    lookingAwaySince = Date.now();
                                }
                            } else {
                                lookingAwaySince = null;
                            }

                            // --- Face distance detection (too close / too far) ---
                            const interEyeDist = Math.sqrt(
                                Math.pow(rightEye.x - leftEye.x, 2) +
                                Math.pow(rightEye.y - leftEye.y, 2)
                            );
                            const normDist = interEyeDist / Math.max(1, video.videoWidth);
                            // Thresholds: too close = inter-eye fills >30% of frame; too far = <5%
                            const distTooClose = normDist > 0.30;
                            const distTooFar = normDist < 0.05;
                            const distViolation = distTooClose || distTooFar;

                            if (distViolation) {
                                if (!faceDistanceSince) faceDistanceSince = Date.now();
                                const distFor = Date.now() - faceDistanceSince;
                                const distMs = 2500; // 2.5s sustained violation
                                if (distFor >= distMs) {
                                    if (distTooClose) {
                                        await reportCheatViolation(
                                            'face_too_close',
                                            'Yuz kameraga juda yaqin! Iltimos, normal masofadan turing.',
                                            {
                                                normDist: Number(normDist.toFixed(3)),
                                                durationMs: distFor,
                                                threshold: 0.30,
                                            }
                                        );
                                    }
                                    if (distTooFar) {
                                        await reportCheatViolation(
                                            'face_too_far',
                                            'Yuz kameradan juda uzoq! Iltimos, kameraga qarab turing.',
                                            {
                                                normDist: Number(normDist.toFixed(3)),
                                                durationMs: distFor,
                                                threshold: 0.05,
                                            }
                                        );
                                    }
                                    faceDistanceSince = Date.now();
                                }
                            } else {
                                faceDistanceSince = null;
                            }
                        }
                    } else {
                        lookingAwaySince = null;
                        faceDistanceSince = null;
                    }
                }

                const now = Date.now();
                if (now - lastSnapshotAtRef.current >= 3000) {
                    const snap = captureCameraSnapshot(video);
                    if (snap) {
                        cameraSnapshotRef.current = snap;
                        lastSnapshotAtRef.current = now;
                    }
                }

                setCheatGuardStatus('active');
            } catch (error) {
                console.error('Camera guard tick error:', error);
                setCheatGuardStatus('degraded');
            } finally {
                if (!isStopped) {
                    tickTimer = setTimeout(runTick, detectDelay);
                }
            }
        };

        const start = async () => {
            setCheatGuardStatus('starting');
            setCameraGuardErrorType('');
            setCameraGuardProgress(0);
            setCheatGuardMessage("Kamera yoqilmoqda...");
            cameraSnapshotRef.current = null;
            lastSnapshotAtRef.current = 0;
            try {
                const isMobileDevice = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
                const constraintsQueue = isMobileDevice
                    ? [
                        { video: { facingMode: { exact: 'user' }, width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                        { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                        { video: { width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                    ]
                    : [
                        { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } }, audio: false },
                        { video: true, audio: false },
                    ];

                for (const constraints of constraintsQueue) {
                    try {
                        stream = await navigator.mediaDevices.getUserMedia(constraints);
                        if (stream) break;
                    } catch {
                        // Try next variant.
                    }
                }

                if (!stream) {
                    throw new Error('No usable camera stream');
                }
                video.srcObject = stream;
                await video.play();

                const firstSnap = captureCameraSnapshot(video);
                if (firstSnap) {
                    cameraSnapshotRef.current = firstSnap;
                    lastSnapshotAtRef.current = Date.now();
                }

                // Step 1: Import TensorFlow.js
                setCameraGuardProgress(1);
                setCheatGuardMessage("TensorFlow.js yuklanmoqda...");
                const tf = await import('@tensorflow/tfjs');

                // Step 2: WebGL backend
                setCameraGuardProgress(2);
                setCheatGuardMessage("WebGL backend tayyorlanmoqda...");
                await import('@tensorflow/tfjs-backend-webgl');

                // Check WebGL support before proceeding
                const hasWebGL = (() => {
                    try {
                        const canvas = document.createElement('canvas');
                        return !!(canvas.getContext('webgl') || canvas.getContext('webgl2'));
                    } catch { return false; }
                })();
                if (!hasWebGL) {
                    throw new Error('WEBGL_NOT_SUPPORTED');
                }

                await tf.setBackend('webgl').catch(() => { });
                await tf.ready();

                // Step 3: Object detection model
                setCameraGuardProgress(3);
                setCheatGuardMessage("Ob\'yekt deteksiya modeli yuklanmoqda...");
                const cocoSsd = await import('@tensorflow-models/coco-ssd');
                objectDetector = await cocoSsd.load({ base: 'lite_mobilenet_v2' });

                // Step 4: Face detection model (only for insane/impossible)
                setCameraGuardProgress(4);
                if (test.difficultyMode === 'impossible' || test.difficultyMode === 'insane') {
                    setCheatGuardMessage("Face tracking modeli yuklanmoqda...");
                    const faceLandmarks = await import('@tensorflow-models/face-landmarks-detection');
                    faceDetector = await faceLandmarks.createDetector(
                        faceLandmarks.SupportedModels.MediaPipeFaceMesh,
                        {
                            runtime: 'tfjs',
                            refineLandmarks: false,
                            maxFaces: 5,
                        }
                    );
                }

                // Step 5: Ready!
                setCameraGuardProgress(5);
                setCheatGuardMessage("Diqqat: kamera ishlayapti, nazorat faol.");
                runTick();
            } catch (error) {
                console.error('Camera guard start error:', error);
                const errMsg = error?.message || String(error);
                const errName = error?.name || '';

                const isPermissionError = errName === 'NotAllowedError' || errName === 'SecurityError' || errName === 'NotReadableError';
                const isWebGLError = errMsg === 'WEBGL_NOT_SUPPORTED' || errMsg?.includes('webgl') || errMsg?.includes('WebGL') || errName === 'WebGLNotSupported';
                const isModelError = errMsg?.includes("model") || errMsg?.includes("Model") || errMsg?.includes("load") || errMsg?.includes("fetch") || errMsg?.includes("network") || errName === "NetworkError";
                const isNetworkError = errMsg?.includes('network') || errMsg?.includes('Network') || errMsg?.includes('timeout') || errName === 'TimeoutError' || errName === 'AbortError';

                let errorType = 'unknown';
                let userMessage = '';
                let toastMessage = '';

                if (isPermissionError) {
                    errorType = 'camera';
                    userMessage = '📷 Kamera ruxsati berilmagan. Pastdagi tugma orqali ruxsat bering.';
                    toastMessage = 'Kamera ruxsati kerak. Iltimos, ruxsat bering.';
                } else if (isWebGLError) {
                    errorType = 'webgl';
                    userMessage = '🖥️ Qurilmangiz WebGL ni qo\'llamaydi. Insane/Impossible rejimi ishlamaydi. Iltimos, boshqa rejim tanlang yoki Chrome brauzeridan foydalaning.';
                    toastMessage = 'WebGL qo\'llab-quvvatlanmaydi. Brauzeringizni yangilang yoki Chrome dan foydalaning.';
                } else if (isModelError) {
                    errorType = 'model';
                    userMessage = '🧠 AI modeli yuklanmadi. Internet tezligini tekshiring yoki WiFi ga ulaning. Agar VPN ishlatsangiz, o\'chirib ko\'ring.';
                    toastMessage = 'AI modeli yuklanmadi. Internet aloqasini tekshiring.';
                } else if (isNetworkError) {
                    errorType = 'network';
                    userMessage = '🌐 Internet aloqasida muammo. Model fayllari yuklanmadi. Internetni tekshirib, qayta urinib ko\'ring.';
                    toastMessage = 'Internet aloqasi zaif. Model yuklanmadi.';
                } else {
                    errorType = 'unknown';
                    userMessage = '❌ Kamera yoqilmadi. Browser ruxsatini tekshiring yoki qayta urinib ko\'ring.';
                    toastMessage = 'Kamera yoqilmadi. Browser ruxsatini tekshiring.';
                }

                setCameraGuardErrorType(errorType);
                setCheatGuardStatus('error');
                setCheatGuardMessage(userMessage);
                cameraSnapshotRef.current = null;
                if (addToast) {
                    addToast('Camera Guard Error', toastMessage, 'error');
                }
            }
        };

        start();

        return () => {
            isStopped = true;
            if (tickTimer) clearTimeout(tickTimer);
            if (stream) {
                stream.getTracks().forEach(track => track.stop());
            }
            if (objectDetector?.dispose) objectDetector.dispose();
            if (faceDetector?.dispose) faceDetector.dispose();
            cameraSnapshotRef.current = null;
            lastSnapshotAtRef.current = 0;
            setCheatGuardStatus('inactive');
        };
    }, [cheatGuardEnabled, isFinished, test.difficultyMode, captureCameraSnapshot, cameraRetryCount]);

    const leaveWithoutResult = async () => {
        if (isSubmitting) return;
        stopCelebrationSound();
        setNeedsSoundTap(false);
        setShowConfirmFinish(false);
        try {
            await fetch(`/api/active?userId=${userId}`, { method: 'DELETE', keepalive: true });
        } catch { }
        if (onLeaveWithoutResult) {
            onLeaveWithoutResult();
        } else if (onBack) {
            onBack();
        }
    };

    if (isFinished) {
        // Calculate score with partial credit logic for display
        const score = test.questions.reduce((acc, q, idx) => {
            const ua = answers[idx];
            const ca = q.correct_answer;
            const norm = (s) => s ? s.split(',').map(x => x.trim()).sort().join(',') : '';

            if (norm(ua) === norm(ca)) {
                return acc + 1;
            } else if (ca && ca.includes(',')) {
                const correctIds = ca.split(',').map(s => s.trim());
                const userIds = (ua || '').split(',').map(s => s.trim());
                const validUserIds = userIds.filter(id => id && id !== 'NO_MATCH');
                const correctMatches = validUserIds.filter(id => correctIds.includes(id)).length;

                if (correctIds.length > 0) {
                    return acc + (correctMatches / correctIds.length);
                }
            }
            return acc;
        }, 0);

        const percentage = Math.round((score / totalQuestions) * 100);

        let starMultiplier = 1;
        if (unlockedLeagues && unlockedLeagues.includes('Mythic')) starMultiplier = 2;
        else if (unlockedLeagues && unlockedLeagues.includes('Legendary')) starMultiplier = 1.5;

        const starsEarned = Math.floor(score * starMultiplier);

        return (
            <>
                {showLegendaryEffect && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
                        <svg viewBox="0 0 500 200" className="w-[80vw] max-w-2xl animate-in zoom-in-50 duration-500 drop-shadow-[0_0_15px_rgba(234,179,8,0.8)]">
                            <defs>
                                <path id="curve" d="M 50 150 Q 250 20 450 150" fill="transparent" />
                                <linearGradient id="gold-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stopColor="#FDE68A" />
                                    <stop offset="50%" stopColor="#F59E0B" />
                                    <stop offset="100%" stopColor="#B45309" />
                                </linearGradient>
                            </defs>
                            <text width="500">
                                <textPath xlinkHref="#curve" startOffset="50%" textAnchor="middle" className="text-6xl font-black uppercase tracking-widest" style={{ fill: "url(#gold-grad)", fontSize: "60px", fontWeight: "900", fontFamily: "cursive, sans-serif" }}>
                                    LEGENDARY
                                </textPath>
                            </text>
                        </svg>
                    </div>
                )}
                {/* Back Button for Finished View */}
                <button
                    onClick={() => {
                        playClickSound?.();
                        stopCelebrationSound();
                        onBack();
                    }}
                    className="mb-6 lg-pill flex items-center gap-2 text-gray-600 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 font-medium px-4 py-2 rounded-xl"
                >
                    <ArrowLeft size={16} /> Back to List
                </button>

                <div className="lg-panel rounded-2xl overflow-hidden">
                    <div className="p-8 text-center bg-gray-900 text-white flex flex-col items-center">
                        <h2 className="text-3xl font-bold mb-2">Test Completed!</h2>
                        <p className="opacity-80 mb-8">Here is how you performed</p>

                        {needsSoundTap && (
                            <button
                                onClick={playCelebrationSound}
                                className="mb-4 text-xs font-bold tracking-wide px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 transition-colors"
                            >
                                Tap to play celebration sound
                            </button>
                        )}

                        {/* Speedometer Gauge - Full Neon Style */}
                        <div className="relative w-72 h-36 overflow-hidden mb-4 p-4">
                            {/* Outer Neon Glow Ring */}
                            <div
                                className="absolute bottom-4 left-1/2 -translate-x-1/2 w-64 h-32 overflow-hidden pointer-events-none"
                                style={{
                                    filter: 'blur(8px)',
                                    opacity: 0.6
                                }}
                            >
                                <div className="w-64 h-64 rounded-full"
                                    style={{
                                        background: `conic-gradient(from 180deg, 
                                        #ef4444 0deg, #ef4444 54deg,
                                        #eab308 54deg, #eab308 90deg,
                                        #3b82f6 90deg, #3b82f6 126deg,
                                        #22c55e 126deg, #22c55e 180deg,
                                        transparent 180deg, transparent 360deg)`,
                                        maskImage: 'radial-gradient(transparent 55%, black 56%, black 66%, transparent 67%)',
                                        WebkitMaskImage: 'radial-gradient(transparent 55%, black 56%, black 66%, transparent 67%)'
                                    }}
                                ></div>
                            </div>

                            {/* Scale Ticks (Lines) - Neon Cyan */}
                            {Array.from({ length: 11 }).map((_, i) => {
                                const deg = (i * 10 / 100) * 180 - 90;
                                return (
                                    <div
                                        key={i}
                                        className="absolute bottom-4 left-1/2 w-0.5 h-36 origin-bottom z-20 pointer-events-none"
                                        style={{ transform: `translateX(-50%) rotate(${deg}deg)` }}
                                    >
                                        <div
                                            className="w-full h-3 bg-cyan-400 absolute top-0"
                                            style={{
                                                boxShadow: '0 0 4px #22d3ee, 0 0 8px #22d3ee'
                                            }}
                                        ></div>
                                    </div>
                                );
                            })}

                            {/* Gauge Background (Colored Segments) - With Neon Glow */}
                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-64 h-32 overflow-hidden">
                                <div className="w-64 h-64 rounded-full"
                                    style={{
                                        background: `conic-gradient(from 180deg, 
                                        #ef4444 0deg, #ef4444 54deg,
                                        #eab308 54deg, #eab308 90deg,
                                        #3b82f6 90deg, #3b82f6 126deg,
                                        #22c55e 126deg, #22c55e 180deg,
                                        transparent 180deg, transparent 360deg)`,
                                        maskImage: 'radial-gradient(transparent 60%, black 61%)',
                                        WebkitMaskImage: 'radial-gradient(transparent 60%, black 61%)',
                                        boxShadow: 'inset 0 0 20px rgba(34, 211, 238, 0.3), 0 0 30px rgba(34, 211, 238, 0.2)'
                                    }}
                                ></div>
                            </div>

                            {/* Needle - Neon Style */}
                            <div
                                className="absolute bottom-4 left-1/2 w-1 h-32 origin-bottom transition-transform duration-[2000ms] cubic-bezier(0.34, 1.56, 0.64, 1) z-30"
                                style={{
                                    transform: `translateX(-50%) rotate(${(animatedScorePercent / 100) * 180 - 90}deg)`
                                }}
                            >
                                <div
                                    className="w-1.5 h-[90%] bg-cyan-400 rounded-t-full mx-auto mt-[10%]"
                                    style={{
                                        boxShadow: '0 0 6px #22d3ee, 0 0 12px #22d3ee, 0 0 24px #06b6d4'
                                    }}
                                ></div>
                                <div
                                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-6 h-6 bg-cyan-400 rounded-full z-40"
                                    style={{
                                        boxShadow: '0 0 10px #22d3ee, 0 0 20px #22d3ee, 0 0 40px #06b6d4'
                                    }}
                                ></div>
                            </div>

                            {/* Internal Text - Neon Speedometer Style */}
                            <div className="absolute bottom-10 left-0 w-full text-center z-30">
                                <div
                                    className="text-5xl font-black text-cyan-400"
                                    style={{
                                        textShadow: '0 0 5px #22d3ee, 0 0 10px #22d3ee, 0 0 20px #22d3ee, 0 0 40px #06b6d4, 0 0 80px #06b6d4'
                                    }}
                                >
                                    {formatScore(score)}
                                </div>
                                <div
                                    className="text-xs text-cyan-200 uppercase tracking-widest mt-1"
                                    style={{
                                        textShadow: '0 0 5px #22d3ee, 0 0 10px #22d3ee'
                                    }}
                                >
                                    of {totalQuestions}
                                </div>
                            </div>
                        </div>

                        <div className="mt-2 text-3xl font-bold bg-gradient-to-r from-blue-200 to-white bg-clip-text text-transparent">
                            {percentage}% Score
                        </div>

                        {/* Stars and Multiplier Display */}
                        <div className="mt-4 flex items-center justify-center gap-4 bg-gray-800/50 py-2 px-6 rounded-full border border-gray-700/50 backdrop-blur-sm">
                            <div className="flex items-center gap-2 text-yellow-400 font-bold text-xl">
                                <Star className="fill-yellow-400" size={24} />
                                <span>+{starsEarned}</span>
                            </div>

                            <div className={clsx(
                                "text-xs font-bold px-2 py-1 rounded uppercase tracking-wider",
                                starMultiplier > 1 ? "bg-purple-900 text-purple-200 border border-purple-700" : "bg-gray-700 text-gray-400 border border-gray-600"
                            )}>
                                Multiplier x{starMultiplier}
                            </div>
                        </div>
                    </div>

                    <div className="p-0">
                        <div className="bg-gray-50 dark:bg-gray-950 px-6 py-4 border-b border-gray-100 dark:border-gray-800/50 flex justify-between items-center">
                            <h3 className="font-bold text-gray-700">Detailed Review</h3>
                        </div>
                        <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
                            {test.questions.map((q, idx) => {
                                const userAnswer = answers[idx];
                                // Normalize for comparison (ignore whitespace around commas)
                                const norm = (s) => s ? s.split(',').map(x => x.trim()).sort().join(',') : '';
                                const isCorrect = norm(userAnswer) === norm(q.correct_answer);

                                // Multi-Answer / Matching Logic check
                                const isMulti = q.correct_answer && q.correct_answer.includes(',');
                                const isManualInput = isTextInputQuestion(q) && q.grading === 'manual';

                                // Helper to formatting
                                const formatAnswer = (ansStr) => {
                                    if (!ansStr || ansStr === 'NO_MATCH') return "No valid selection";
                                    if (!ansStr.includes(',')) {
                                        const opt = q.shuffledOptions.find(o => o.id === ansStr);
                                        return opt ? opt.text : ansStr;
                                    }
                                    // Multi handling
                                    return ansStr.split(',').map(id => {
                                        const trimmedId = id.trim();
                                        const opt = q.shuffledOptions.find(o => o.id === trimmedId);
                                        // For matching, option text is "Left -> Right"
                                        return opt ? `[${trimmedId}] ${opt.text}` : id;
                                    }).join('  |  ');
                                };

                                return (
                                    <div key={q.id} className="p-6 hover:bg-gray-50 dark:bg-gray-950 transition-colors group">
                                        <div className="flex gap-4">
                                            <div className="mt-1">
                                                {isManualInput ? (
                                                    <Pencil className="text-amber-500" size={24} />
                                                ) : isCorrect ? (
                                                    <CheckCircle2 className="text-green-500" size={24} />
                                                ) : (
                                                    <div className="relative">
                                                        <XCircle className="text-red-500" size={24} />
                                                        {isMulti && (
                                                            <span className="absolute -bottom-2 -right-2 text-[10px] bg-blue-100 text-blue-800 px-1 rounded border border-blue-200">
                                                                Partial
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex justify-between items-start mb-2">
                                                    <p className="font-medium text-gray-900 dark:text-gray-100 pr-4">
                                                        <span className="text-gray-400 mr-2">#{idx + 1}</span>
                                                        {q.question}
                                                    </p>
                                                    <button
                                                        onClick={() => {
                                                            setActiveReportQuestion(q);
                                                            setShowReportModal(true);
                                                        }}
                                                        className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                                        title="Report Issue"
                                                    >
                                                        <Flag size={16} fill="currentColor" />
                                                    </button>
                                                </div>
                                                <div className="text-sm space-y-2 mt-3 p-3 bg-gray-50/50 dark:bg-gray-900/30 rounded-lg border border-gray-100 dark:border-gray-800/50">
                                                    <div className={clsx("flex flex-col gap-1", isManualInput ? "text-amber-700 dark:text-amber-400" : isCorrect ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400")}>
                                                        <span className="font-bold text-xs uppercase tracking-wider opacity-70">Your Answer</span>
                                                        {isManualInput ? (
                                                            <div className="font-medium bg-white dark:bg-gray-800 px-3 py-2 rounded-md shadow-sm border border-gray-100 dark:border-gray-700/50 whitespace-pre-wrap">
                                                                {normalizeManualAnswer(userAnswer) || "No answer"}
                                                                <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                                                    Manual review required
                                                                </div>
                                                            </div>
                                                        ) : isMulti ? (
                                                            <div className="flex flex-col gap-2 mt-1">
                                                                {(() => {
                                                                    const selections = (userAnswer || "").split(',').filter(Boolean);
                                                                    if (selections.length === 0) {
                                                                        return (
                                                                            <div className="px-3 py-2 rounded-md border flex items-start gap-2 text-sm bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800">
                                                                                <div className="mt-0.5 shrink-0">
                                                                                    <XCircle size={16} />
                                                                                </div>
                                                                                <span className="italic">No valid selection</span>
                                                                            </div>
                                                                        );
                                                                    }
                                                                    return selections.map((idRaw, i) => {
                                                                        const id = idRaw.trim();
                                                                        if (id === "NO_MATCH") return <span key={i} className="text-gray-500 italic">No Selection</span>;

                                                                        const correctIds = q.correct_answer.split(',').map(s => s.trim());
                                                                        const isItemCorrect = correctIds.includes(id);
                                                                        const opt = q.shuffledOptions.find(o => o.id === id);
                                                                        const text = opt ? (opt.text.includes('→') ? `${opt.text}` : opt.text) : id;

                                                                        return (
                                                                            <div key={i} className={clsx(
                                                                                "px-3 py-2 rounded-md border flex items-start gap-2 text-sm",
                                                                                isItemCorrect
                                                                                    ? "bg-green-50 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800"
                                                                                    : "bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
                                                                            )}>
                                                                                <div className="mt-0.5 shrink-0">
                                                                                    {isItemCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                                                                                </div>
                                                                                <span><span className="font-bold">[{id}]</span> {text}</span>
                                                                            </div>
                                                                        )
                                                                    });
                                                                })()}
                                                            </div>
                                                        ) : (
                                                            <span className="font-medium bg-white dark:bg-gray-800 px-3 py-2 rounded-md shadow-sm border border-gray-100 dark:border-gray-700/50">
                                                                {formatAnswer(userAnswer)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {!isManualInput && !isCorrect && (
                                                        <div className="flex flex-col gap-1 text-green-700 dark:text-green-400 mobile-mt-2">
                                                            <span className="font-bold text-xs uppercase tracking-wider opacity-70">Correct Answer</span>
                                                            {isMulti ? (
                                                                <div className="flex flex-col gap-2 mt-1">
                                                                    {q.correct_answer.split(',').map((idRaw, i) => {
                                                                        const id = idRaw.trim();
                                                                        const opt = q.shuffledOptions.find(o => o.id === id);
                                                                        const text = opt ? (opt.text.includes('→') ? `${opt.text}` : opt.text) : id;

                                                                        return (
                                                                            <div key={i} className="px-3 py-2 rounded-md border flex items-start gap-2 text-sm bg-green-50 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800">
                                                                                <div className="mt-0.5 shrink-0">
                                                                                    <CheckCircle2 size={16} />
                                                                                </div>
                                                                                <span><span className="font-bold">[{id}]</span> {text}</span>
                                                                            </div>
                                                                        )
                                                                    })}
                                                                </div>
                                                            ) : (
                                                                <span className="font-medium bg-white dark:bg-gray-800 px-3 py-2 rounded-md shadow-sm border border-green-100 dark:border-green-900/30 bg-green-50/10">
                                                                    {formatAnswer(q.correct_answer)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    <div className="p-6 bg-gray-50 dark:bg-gray-950 border-t border-gray-100 dark:border-gray-800/50 flex justify-center">
                        <button
                            onClick={() => {
                                stopCelebrationSound();
                                onRetake();
                            }}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                        >
                            <RefreshCcw size={20} /> Retake Test
                        </button>
                    </div>
                </div>

                {/* Public Comments Section - Visible only after test completion */}
                <TestComments testId={test.id} userName={userName} />

                {/* Report Modal (Duplicate for Finished State) */}
                {showReportModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
                        <div className="lg-panel rounded-3xl max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
                            <div className="flex items-center gap-3 text-gray-900 dark:text-gray-100 mb-4">
                                <div className="p-2 bg-red-100 text-red-600 rounded-lg">
                                    <Flag size={20} fill="currentColor" />
                                </div>
                                <h3 className="text-lg font-bold">Report Issue</h3>
                            </div>
                            <p className="text-gray-500 mb-4 text-sm">
                                Help us improve! What's wrong with Question <span className="font-mono bg-gray-100 px-1 rounded">#{reportingQuestion.id}</span>?
                            </p>

                            {/* Quick Reason Buttons */}
                            <div className="flex flex-wrap gap-2 mb-4">
                                {["Answer is incorrect", "Question is incomplete", "Spelling mistake", "Duplicate question"].map((reason) => (
                                    <button
                                        key={reason}
                                        onClick={() => setReportReason(prev => prev ? prev + ", " + reason : reason)}
                                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-medium rounded-full transition-colors border border-gray-200"
                                    >
                                        {reason}
                                    </button>
                                ))}
                            </div>

                            <textarea
                                value={reportReason}
                                onChange={(e) => setReportReason(e.target.value)}
                                placeholder="E.g. The correct answer should be B because..."
                                className="w-full border border-gray-200 bg-gray-50 dark:bg-gray-950 rounded-xl p-4 text-sm focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none mb-4 min-h-[120px] resize-none transition-all placeholder:text-gray-400"
                                autoFocus
                            />
                            <div className="flex gap-3">
                                <button
                                    onClick={() => {
                                        setShowReportModal(false);
                                        setReportReason("");
                                        setActiveReportQuestion(null);
                                    }}
                                    className="flex-1 py-2.5 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 dark:bg-gray-950 transition-colors text-sm"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleReportSubmit}
                                    disabled={!reportReason.trim() || isReporting}
                                    className="flex-1 py-2.5 rounded-xl bg-red-600 font-semibold text-white hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm"
                                >
                                    {isReporting ? 'Submitting...' : 'Submit Report'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </>
        );
    }

    if (!question) {
        return (
            <div className="lg-panel flex flex-col items-center justify-center min-h-[400px] rounded-2xl p-8 text-center mt-12">
                <div className="text-4xl mb-4">⚠️</div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2">Error Loading Question</h3>
                <p className="text-gray-500 mb-6">Unable to load question #{currentIndex + 1}.</p>
                <button
                    onClick={() => window.location.reload()}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition"
                >
                    Refresh Application
                </button>
            </div>
        );
    }

    return (
        <>
            <div className="lg-panel rounded-2xl flex flex-col min-h-[500px] mt-12 relative">
                {/* Progress Bar */}
                <div className="h-8 bg-gray-200 w-full relative rounded-t-2xl">
                    {/* Steps */}
                    <div className="flex h-full rounded-t-2xl overflow-hidden divide-x divide-white/20">
                        {Array.from({ length: totalQuestions }).map((_, i) => {
                            let statusColor = "bg-gray-200 dark:bg-gray-700"; // Default/Pending
                            if (i === currentIndex) {
                                statusColor = "progress-wave bg-blue-600 shadow-[0_0_10px_rgba(37,99,235,0.5)] z-10"; // Current with wave animation
                            } else if (answers[i]) {
                                statusColor = "bg-green-500"; // Answered
                            } else if (i < currentIndex) {
                                statusColor = "bg-yellow-400"; // Skipped/Unanswered passed
                            }

                            return (
                                <div
                                    key={i}
                                    className={`flex-1 transition-all duration-300 ${statusColor}`}
                                />
                            );
                        })}
                    </div>
                    {/* Active User Markers */}
                    {/* Current User Marker */}
                    <div
                        className="absolute bottom-full z-20 group transition-all duration-300 ease-out -translate-x-1/2"
                        style={{ left: `calc(${((currentIndex + 0.5) / totalQuestions) * 100}%)` }}
                    >
                        <div className="flex flex-col items-center animate-float">
                            <div className="bg-green-600 text-white text-[10px] uppercase font-bold px-1.5 py-0.5 rounded mb-0.5 shadow-sm whitespace-nowrap">You</div>
                            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-green-600"></div>
                        </div>
                    </div>

                    {activeUsers.map((user, idx) => (
                        <div
                            key={idx}
                            className="absolute bottom-full flex flex-col items-center z-10 transition-all duration-500 ease-out -translate-x-1/2"
                            style={{ left: `calc(${((user.progress + 0.5) / totalQuestions) * 100}%)` }}
                            title={`${user.name} is here`}
                        >
                            <div className="bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded shadow-sm mb-0.5 whitespace-nowrap min-w-[20px] text-center">
                                {user.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-amber-400"></div>
                        </div>
                    ))}
                </div>

                <div className="p-6 md:p-10 flex-1 flex flex-col">
                    <div className="flex justify-between items-center mb-6 text-sm text-gray-500">
                        <div className="flex items-center gap-3">
                            {/* Stars Display */}
                            <div className="flex items-center gap-1.5 px-2 py-1 bg-yellow-50 text-yellow-700 border border-yellow-200 dark:bg-[#282b33] dark:text-yellow-500 dark:border-transparent rounded-lg font-bold text-xs" title="Your Stars">
                                <span>⭐</span>
                                <span>{userStars}</span>
                            </div>
                            <button
                                onClick={() => { playClickSound?.(); onBack(); }}
                                className="text-gray-400 hover:text-gray-600 transition-colors mr-1 hover:bg-gray-100 p-1 rounded-lg"
                                title="Back to list"
                            >
                                <ArrowLeft size={20} />
                            </button>
                            <span>Question {currentIndex + 1} of {totalQuestions}</span>
                        </div>

                        {/* Timer Display */}
                        {timeLeft !== null && (
                            <div className={clsx(
                                "flex items-center gap-1.5 font-bold font-mono text-lg rounded px-2 py-0.5",
                                timeLeft <= 5 ? "text-red-600 bg-red-100 animate-pulse" : timeLeft <= 15 ? "text-amber-600 bg-amber-100" : "text-gray-700 bg-gray-100"
                            )}>
                                <Clock size={16} />
                                {timeLeft}s
                            </div>
                        )}

                        <div className="flex items-center gap-2">
                            {/* Helper Data Button (Using JSON Configuration) */}
                            {question?.cheatSheet && (
                                <button
                                    onClick={() => setShowCheatSheet(true)}
                                    className="p-1.5 rounded-full border-2 border-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 transition-colors mr-2 animate-pulse"
                                    title="View Helper Material"
                                >
                                    <HelpCircle size={20} strokeWidth={2.5} />
                                </button>
                            )}
                            {/* Hint Button */}
                            {DIFFICULTIES.find(d => d.id === test.difficultyMode)?.hints === 0 && !activatedCheats?.includes('godmode') ? (
                                <button
                                    disabled
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800/40 text-gray-400 border border-gray-200 dark:border-gray-700/50 rounded-lg text-xs font-bold mr-2 cursor-not-allowed"
                                    title={`No hints available in ${DIFFICULTIES.find(d => d.id === test.difficultyMode)?.name || test.difficultyMode} mode — this difficulty does not allow hints`}
                                >
                                    <Lightbulb size={14} className="text-gray-300 dark:text-gray-600" />
                                    <span>No Hints</span>
                                </button>
                            ) : (
                                (hintsLeft > 0 || extraHints > 0 || activatedCheats?.includes('dontgiveup') || activatedCheats?.includes('godmode')) ? (
                                    <button
                                        onClick={() => handleUseHint()}
                                        className="flex items-center gap-1.5 px-3 py-1.5 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border border-yellow-200 dark:bg-[#282b33] dark:hover:bg-[#323640] dark:text-yellow-500 dark:border-transparent rounded-lg transition-colors text-xs font-bold mr-2 animate-in fade-in"
                                        title="Use a hint to remove one wrong answer"
                                    >
                                        <Lightbulb size={14} className="fill-yellow-500 text-yellow-500" />
                                        <span>Use Hint ({(activatedCheats?.includes('dontgiveup') || activatedCheats?.includes('godmode')) ? '∞' : hintsLeft + extraHints})</span>
                                    </button>
                                ) : (
                                    /* Buy Hint Button */
                                    <button
                                        onClick={() => handleUseHint(true)}
                                        className={clsx(
                                            "flex items-center gap-1.5 px-3 py-1.5 border rounded-lg transition-colors text-xs font-bold mr-2",
                                            userStars >= 5
                                                ? "bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 cursor-pointer"
                                                : "bg-gray-50 dark:bg-gray-950 text-gray-400 border-gray-200 cursor-not-allowed"
                                        )}
                                        title="Buy a hint (5 stars) and use immediately"
                                    >
                                        <div className='flex items-center gap-1'>
                                            <span>⭐ 5</span>
                                            <span>Use Hint</span>
                                        </div>
                                    </button>
                                )
                            )}
                            <span className="bg-gray-100 px-2 py-1 rounded text-xs font-mono text-gray-600">ID: {question.id}</span>
                            <button
                                onClick={() => setShowReportModal(true)}
                                className="text-red-400 hover:text-red-600 transition-colors mr-1 hover:bg-red-50 dark:hover:bg-red-950/30 p-1 rounded-lg"
                                title="Report Issue"
                            >
                                <Flag size={14} fill="currentColor" />
                            </button>
                        </div>
                    </div>

                    {cheatGuardEnabled && (
                        <div className={clsx(
                            'mb-5 rounded-xl border px-4 py-3 text-sm',
                            cheatGuardStatus === 'active'
                                ? 'border-amber-200 bg-amber-50 text-amber-900'
                                : cheatGuardStatus === 'error'
                                    ? 'border-red-200 bg-red-50 text-red-800'
                                    : 'border-gray-200 bg-gray-50 text-gray-700'
                        )}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 font-semibold">
                                    <AlertTriangle size={16} />
                                    <span>
                                        Camera Guard ({test.difficultyMode === 'impossible' ? 'Impossible+' : 'Insane'})
                                    </span>
                                </div>
                                {cheatAttemptsUsed > 0 && (
                                    <div className="font-bold text-red-700">
                                        {Math.max(0, CAMERA_GUARD_MAX_ATTEMPTS - cheatAttemptsUsed)} attempts qoldi
                                    </div>
                                )}
                            </div>
                            <p className="mt-1 text-xs opacity-90">
                                {cheatGuardMessage || 'Phone va head-movement kuzatuvi ishlayapti.'}
                            </p>
                            {cheatGuardStatus === 'error' && cheatGuardEnabled && (
                                <div className="space-y-2 mt-2">
                                    {/* Error detail hint */}
                                    {cameraGuardErrorType === 'webgl' && (
                                        <div className="text-xs text-yellow-600 bg-yellow-50 rounded px-2 py-1">
                                            💡 Yechim: Google Chrome brauzeridan foydalaning yoki qurilmangizni yangilang
                                        </div>
                                    )}
                                    {cameraGuardErrorType === 'model' && (
                                        <div className="text-xs text-yellow-600 bg-yellow-50 rounded px-2 py-1">
                                            💡 Yechim: Internetni tekshiring, WiFi ga ulaning, VPN ni o\'chiring
                                        </div>
                                    )}
                                    {cameraGuardErrorType === 'network' && (
                                        <div className="text-xs text-yellow-600 bg-yellow-50 rounded px-2 py-1">
                                            💡 Yechim: Internet aloqasini tekshiring va qayta urinib ko\'ring
                                        </div>
                                    )}
                                    {cameraGuardErrorType === 'unknown' && (
                                        <div className="text-xs text-yellow-600 bg-yellow-50 rounded px-2 py-1">
                                            💡 Yechim: Boshqa brauzer sinab ko\'ring yoki qurilmani qayta yoqing
                                        </div>
                                    )}
                                    <button
                                        onClick={() => {
                                            setCameraRetryCount(c => c + 1);
                                        }}
                                        className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-bold rounded-lg transition-all flex items-center justify-center gap-2 shadow-md"
                                    >
                                        {cameraGuardErrorType === 'model' || cameraGuardErrorType === 'network'
                                            ? '🔄 Qayta urinish'
                                            : '📷 Kameraga ruxsat berish'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {isCameraGuardPreparing && (
                        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                            <div className="flex items-center gap-2 mb-1">
                                <Loader2 size={16} className="animate-spin text-blue-600" />
                                <span>{cheatGuardMessage || 'Kamera ishga tushmoqda...'}</span>
                            </div>
                            {/* Progress bar */}
                            <div className="w-full bg-blue-100 rounded-full h-1.5 mt-1">
                                <div
                                    className="bg-blue-600 h-1.5 rounded-full transition-all duration-500"
                                    style={{ width: `${
                                        Math.max(5, (cameraGuardProgress / 5) * 100)
                                    }%` }}
                                />
                            </div>
                            <div className="flex justify-between mt-1">
                                <span className="text-[10px] text-blue-500">Kamera</span>
                                <span className="text-[10px] text-blue-500">WebGL</span>
                                <span className="text-[10px] text-blue-500">Model</span>
                                <span className="text-[10px] text-blue-500">Tayyor</span>
                            </div>
                        </div>
                    )}

                    <div className="text-xl md:text-2xl font-bold text-gray-900 dark:text-gray-100 mb-8 leading-relaxed">
                        <TranslatableText
                            text={question.question}
                            translation={showTranslation ? translatedQuestion?.question : null}
                        />
                    </div>

                    {/* Image Support */}
                    {(question.image || question.image_url) && (
                        <div
                            onClick={() => setExpandedImage(question.image || question.image_url)}
                            className="mb-8 rounded-2xl overflow-hidden shadow-sm border border-gray-100 dark:border-gray-800 bg-gray-50 flex justify-center cursor-zoom-in hover:opacity-95 transition-opacity"
                        >
                            <img
                                src={(question.image || question.image_url)?.startsWith('http') ? `/api/blob?url=${encodeURIComponent(question.image || question.image_url)}` : (question.image || question.image_url)}
                                alt="Question diagram"
                                className="max-w-full h-auto max-h-[400px] object-contain"
                            />
                        </div>
                    )}

                    <div className="space-y-3 flex-1">
                        {/* Check if it's a Matching Question (contains '→') */}
                        {isTextInputQuestion(question) ? (
                            <div className="space-y-3">
                                <textarea
                                    value={answers[currentIndex] || ''}
                                    onChange={(e) => handleAnswer(e.target.value, true)}
                                    disabled={isCameraGuardPreparing}
                                    placeholder={question.placeholder || "Write your answer here..."}
                                    className="w-full min-h-[180px] rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-4 py-3 text-sm text-gray-900 dark:text-gray-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-y"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                                    <span>Grading: manual review by admin</span>
                                    <span>Format: {question.answer_format === 'code' || (question.answer_format === 'auto' && looksLikeCode(answers[currentIndex])) ? 'code' : 'plain text'}</span>
                                </div>
                                {(question.answer_format === 'code' || (question.answer_format === 'auto' && looksLikeCode(answers[currentIndex]))) && (
                                    <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-950 p-4 overflow-x-auto">
                                        <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
                                            {"```" + (question.language || '') + "\n" + (answers[currentIndex] || '') + "\n```"}
                                        </ReactMarkdown>
                                    </div>
                                )}
                            </div>
                        ) : question.shuffledOptions?.every(o => isMatchingOptionText(o.text)) ? (
                            <MatchingQuestionComponent
                                key={question.id} // Reset state on new question
                                question={question}
                                answers={answers}
                                currentIndex={currentIndex}
                                handleAnswer={handleAnswer}
                                handleVisualUpdate={handleVisualUpdate}
                                revealedHints={revealedHints}
                                activatedCheats={activatedCheats}
                                translatedQuestion={translatedQuestion}
                                difficultyMode={test.difficultyMode}
                                showTranslation={showTranslation}
                            />
                        ) : (
                            <div className={clsx(
                                question.layout === 'grid' ? "grid grid-cols-1 md:grid-cols-2 gap-3" : "space-y-3"
                            )}>
                                {question.shuffledOptions.map((option, idx) => {
                                    // Multi logic
                                const isMulti = question.correct_answer && question.correct_answer.includes(',');
                                const answerStr = answers[currentIndex] || '';
                                const userSelectedIds = isMulti
                                    ? answerStr.split(',').map(s => s.trim())
                                    : [answerStr];

                                const isSelected = userSelectedIds.includes(option.id);

                                const isEliminated = (revealedHints[currentIndex] || []).includes(option.id);
                                const translatedOptionText = translatedQuestion?.options?.[option.id];

                                // Godmode logic
                                const correctIds = isMulti
                                    ? question.correct_answer.split(',').map(s => s.trim())
                                    : [question.correct_answer];
                                const isCorrect = correctIds.includes(option.id);
                                const isGodMode = activatedCheats?.includes('godmode');

                                // STUDY MODE LOGIC
                                // If study mode:
                                // Single: Reveal all immediately after choice.
                                // Multi: Reveal Status of THIS OPTION immediately upon selection. 
                                //        Do NOT reveal others unless "Complete".
                                
                                let studyClass = "";
                                if (isStudyMode) {
                                    if (isMultiSelect) {
                                        // Multi-Select Logic
                                        if (isSelected) {
                                            // I picked this. Is it right?
                                            if (isCorrect) studyClass = "!bg-green-100 !border-green-500 !text-green-900";
                                            else studyClass = "!bg-red-100 !border-red-500 !text-red-900";
                                        }
                                        // Unlike Single choice, we do NOT reveal unselected correct answers yet
                                        // UNLESS the question is fully complete (optional, but user asked for "Next button when complete")
                                        // If complete, maybe we lock everything?
                                        else if (isStudyComplete && isCorrect) {
                                             studyClass = "!bg-green-50 !border-green-400 !text-green-800 opacity-70";
                                        }

                                    } else {
                                        // Single Choice Logic (Original)
                                        if (userAnswer) { // Any answer given
                                            if (isSelected) {
                                                if (isCorrect) studyClass = "!bg-green-100 !border-green-500 !text-green-900";
                                                else studyClass = "!bg-red-100 !border-red-500 !text-red-900";
                                            } else if (isCorrect) {
                                                studyClass = "!bg-green-50 !border-green-400 !text-green-800 opacity-70";
                                            }
                                        }
                                    }
                                }

                                return (
                                    <button
                                        key={idx}
                                        disabled={isCameraGuardPreparing || isEliminated || (isStudyMode && (!isMultiSelect ? !!userAnswer : false))} 
                                        onClick={() => !isEliminated && handleAnswer(option.id)}
                                        className={clsx(
                                            "w-full text-left p-4 rounded-xl border-2 transition-all duration-200 flex items-center gap-3",
                                            studyClass, // Apply study override classes
                                            !studyClass && ( // Standard classes if not overridden
                                              isEliminated ? "opacity-30 cursor-not-allowed border-gray-100 dark:border-gray-800/50 bg-gray-50 dark:bg-gray-950 grayscale" : (
                                                  isSelected
                                                      ? "border-blue-600 bg-blue-50 text-blue-900 shadow-sm"
                                                      : (isGodMode && isCorrect)
                                                          ? "border-green-500 bg-green-50 text-green-900 shadow-sm ring-2 ring-green-400"
                                                          : "border-white/45 dark:border-white/10 bg-white/35 dark:bg-white/[0.04] hover:border-blue-400/50 hover:bg-white/60 dark:hover:bg-white/[0.08] text-gray-800 dark:text-gray-100 backdrop-blur-sm"
                                              )
                                            )
                                        )}
                                    >
                                        <div className={clsx(
                                            "w-8 h-8 flex items-center justify-center font-bold text-sm border transition-colors",
                                            isMulti ? "rounded-md" : "rounded-full",
                                            isSelected ? "bg-blue-600 border-blue-600 text-white" : "bg-white/60 dark:bg-white/10 border-white/50 dark:border-white/15 text-gray-500 dark:text-gray-300"
                                        )}>
                                            {isMulti && isSelected ? (
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            ) : (
                                                String.fromCharCode(65 + idx)
                                            )}
                                        </div>
                                        <div className="font-medium text-left flex-1 min-w-0">
                                            <TranslatableText
                                                text={option.text}
                                                translation={showTranslation ? translatedOptionText : null}
                                            />
                                        </div>
                                    </button>
                                );
                            })}
                            </div>
                        )}
                    </div>

                    {isStudyMode && (aiAnalysis || isAiLoading) && (
                        <div className="mt-6 p-4 rounded-xl bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 border border-indigo-100 dark:border-indigo-800 animate-in fade-in slide-in-from-bottom-2">
                             <div className="flex items-center gap-2 mb-2 text-indigo-700 dark:text-indigo-300 font-bold">
                                 <Sparkles size={20} />
                                 <span>AI Analysis</span>
                             </div>
                             {isAiLoading ? (
                                 <div className="flex items-center gap-2 text-gray-500 italic">
                                     <Loader2 size={16} className="animate-spin" />
                                     Analyzing question...
                                 </div>
                             ) : (
                                 <div className="prose prose-sm dark:prose-invert max-w-none text-gray-700 dark:text-gray-300">
                                     <ReactMarkdown>{aiAnalysis}</ReactMarkdown>
                                 </div>
                             )}
                        </div>
                    )}

                    <div className="mt-10 flex justify-between items-center">
                        <button
                            onClick={() => {
                                // Explicit early finish
                                setShowConfirmFinish(true);
                            }}
                            disabled={isCameraGuardPreparing}
                            className="text-gray-500 hover:text-red-600 font-medium text-sm px-4 py-2 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                        >
                            End Test Now
                        </button>

                        <div className="flex justify-end gap-2">
                            <button
                                onClick={toggleVoiceControl}
                                disabled={isCameraGuardPreparing}
                                className={clsx(
                                    "px-3 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all border",
                                    isListening
                                        ? "bg-red-100 text-red-600 border-red-200 animate-pulse"
                                        : "lg-pill text-gray-600 dark:text-gray-300"
                                )}
                                title="Voice Control (Say A, B, C, D)"
                            >
                                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                            </button>

                            {isStudyMode && (
                                <button
                                onClick={handleAskAI}
                                disabled={isAiLoading || isCameraGuardPreparing}
                                className="px-4 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all bg-indigo-100 text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:hover:bg-indigo-800/50"
                                title="Get AI Help"
                            >
                                {isAiLoading ? <Loader2 size={18} className="animate-spin" /> : <Bot size={18} />}
                                <span className="hidden sm:inline">Ask AI</span>
                            </button>
                            )}
                            {isStudyMode && isStudyComplete && currentIndex < totalQuestions - 1 && (
                                <button
                                    onClick={() => { playClickSound?.(); handleStudyNext(); }}
                                     className="px-8 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all bg-green-600 hover:bg-green-700 text-white shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 animate-in fade-in"
                                >
                                    Next Question <ChevronRight size={18} />
                                </button>
                            )}

                            {!isStudyMode && (
                                <button
                                    onClick={() => { playClickSound?.(); handleNext(); }}
                                    disabled={isCameraGuardPreparing}
                                    className={clsx(
                                        "px-8 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all",
                                        answers[currentIndex]
                                            ? "bg-blue-600 hover:bg-blue-700 text-white shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                                            : "bg-orange-500 hover:bg-orange-600 text-white shadow-md hover:shadow-lg cursor-pointer"
                                    )}
                                >
                                    {currentIndex === totalQuestions - 1 ? 'Finish Test' : 'Next Question'}
                                </button>
                            )}
                            
                            {/* Study Mode Finish Button for Last Question */}
                            {isStudyMode && isStudyComplete && currentIndex === totalQuestions - 1 && (
                                <button
                                    onClick={() => { playClickSound?.(); handleNext(); }}
                                    className="px-8 py-3 rounded-lg font-semibold flex items-center gap-2 transition-all bg-blue-600 hover:bg-blue-700 text-white shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                                >
                                    Finish Test
                                </button>
                            )}
                        </div>
                    </div>
                    {isStudyMode && <LazyYandexCaptcha trigger={captchaTriggered} onToken={onCaptchaToken} />}
                </div>
            </div>

            {/* Confirmation Modal */}
            {showConfirmFinish && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
                    <div className="lg-panel rounded-3xl max-w-sm w-full p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 text-amber-600 mb-4">
                            <AlertTriangle size={28} />
                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Finish Test?</h3>
                        </div>
                        <p className="text-gray-600 mb-6">
                            Are you sure you want to finish? {Object.keys(answers).length < totalQuestions && (
                                <span className="block mt-2 text-red-600 font-medium">
                                    You have {totalQuestions - Object.keys(answers).length} unanswered questions.
                                </span>
                            )}
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={leaveWithoutResult}
                                disabled={isSubmitting}
                                className="w-full py-2.5 rounded-lg border border-red-200 bg-red-50 font-semibold text-red-700 hover:bg-red-100 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                Leave (no result)
                            </button>
                            <button
                                onClick={() => setShowConfirmFinish(false)}
                                className="w-full py-2.5 rounded-lg border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 dark:bg-gray-950 transition-colors"
                            >
                                No, Continue
                            </button>
                            <button
                                onClick={confirmFinish}
                                disabled={isSubmitting}
                                className="w-full py-2.5 rounded-lg bg-blue-600 font-semibold text-white hover:bg-blue-700 transition-colors shadow-md disabled:bg-blue-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="animate-spin" size={18} />
                                        Saving...
                                    </>
                                ) : "Yes, Finish"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Image Expansion Modal */}
            {expandedImage && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-200"
                    onClick={() => setExpandedImage(null)}
                >
                    <div
                        className="relative max-w-full max-h-full flex items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setExpandedImage(null)}
                            className="absolute -top-12 right-0 md:-right-12 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors"
                        >
                            <X size={24} />
                        </button>
                        <img
                            src={expandedImage}
                            alt="Expanded View"
                            className="max-w-[95vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
                        />
                    </div>
                </div>
            )}

            {/* Report Modal */}
            {showReportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
                    <div className="lg-panel rounded-3xl max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 text-gray-900 dark:text-gray-100 mb-4">
                            <div className="p-2 bg-red-100 text-red-600 rounded-lg">
                                <Flag size={20} fill="currentColor" />
                            </div>
                            <h3 className="text-lg font-bold">Report Issue</h3>
                        </div>
                        <p className="text-gray-500 mb-4 text-sm">
                            Help us improve! What's wrong with Question <span className="font-mono bg-gray-100 px-1 rounded">#{reportingQuestion.id}</span>?
                        </p>

                        {/* Quick Reason Buttons */}
                        <div className="flex flex-wrap gap-2 mb-4">
                            {["Answer is incorrect", "Question is incomplete", "Spelling mistake", "Duplicate question"].map((reason) => (
                                <button
                                    key={reason}
                                    onClick={() => setReportReason(prev => prev ? prev + ", " + reason : reason)}
                                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-medium rounded-full transition-colors border border-gray-200"
                                >
                                    {reason}
                                </button>
                            ))}
                        </div>

                        <textarea
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            placeholder="E.g. The correct answer should be B because..."
                            className="w-full border border-gray-200 bg-gray-50 dark:bg-gray-950 rounded-xl p-4 text-sm focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none mb-4 min-h-[120px] resize-none transition-all placeholder:text-gray-400"
                            autoFocus
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    setShowReportModal(false);
                                    setReportReason("");
                                    setActiveReportQuestion(null);
                                }}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 dark:bg-gray-950 transition-colors text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleReportSubmit}
                                disabled={!reportReason.trim() || isReporting}
                                className="flex-1 py-2.5 rounded-xl bg-red-600 font-semibold text-white hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm"
                            >
                                {isReporting ? 'Submitting...' : 'Submit Report'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cheat Sheet Modal (Custom Feature) */}
            <AnimatePresence>
                {showCheatSheet && (
                    <div 
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
                        onClick={() => setShowCheatSheet(false)}
                    >
                        <div 
                            className="lg-panel rounded-3xl max-w-5xl w-full p-2 relative overflow-hidden flex flex-col items-center"
                            onClick={e => e.stopPropagation()}
                        >
                            <button 
                                onClick={() => setShowCheatSheet(false)}
                                className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors backdrop-blur-md"
                            >
                                <X size={24} />
                            </button>
                            <div className="relative w-full h-[85vh] bg-gray-900/5 dark:bg-black/20 flex items-center justify-center rounded-xl overflow-auto select-none">
                                <img 
                                    src={`/${question?.cheatSheet || 'mongodb_crud.png'}`} 
                                    alt="Helper Material"
                                    className="max-w-full max-h-full object-contain shadow-sm"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>


            {/* Skip Confirmation Modal */}
            {showConfirmSkip && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
                    <div className="lg-panel rounded-3xl max-w-sm w-full p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 text-amber-600 mb-4">
                            <AlertTriangle size={28} />
                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Skip Question?</h3>
                        </div>
                        <p className="text-gray-600 mb-6">
                            Are you sure you want to skip this question without answering? It will be marked as incorrect.
                        </p>

                        <div className="flex items-center gap-2 mb-6">
                            <input
                                type="checkbox"
                                id="dontAskAgain"
                                checked={dontAskAgain}
                                onChange={(e) => setDontAskAgain(e.target.checked)}
                                className="w-5 h-5 rounded border-gray-300 text-yellow-500 focus:ring-yellow-500 cursor-pointer"
                            />
                            <label htmlFor="dontAskAgain" className="text-sm text-gray-600 dark:text-gray-400 cursor-pointer select-none">
                                Don't ask again for this test
                            </label>
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowConfirmSkip(false)}
                                className="flex-1 py-2.5 rounded-lg border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 dark:bg-gray-950 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    playClickSound?.();
                                    if (dontAskAgain) {
                                        setSkipConfirmationDisabled(true);
                                    }
                                    setShowConfirmSkip(false); // Close modal first
                                    proceedToNext();
                                }}
                                className="flex-1 py-2.5 rounded-lg bg-yellow-500 font-semibold text-white hover:bg-yellow-600 transition-colors shadow-md"
                            >
                                Yes, Skip
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

// Additional components like TranslatableText should remain if not imported?
// Assuming they are defined elsewhere or above in scope if this was a full replace.
// But since we are multi-replacing, they are fine.
