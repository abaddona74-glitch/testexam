'use client';

import { useState, useEffect } from 'react';
import { WeatherWidget } from '@/components/weather-widget';
import { LiquidGlass } from '@/components/liquid-glass';

export const LiquidGlassClock = () => {
    const [time, setTime] = useState(null);

    useEffect(() => {
        setTime(new Date());
        const timer = setInterval(() => {
            setTime(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    if (!time) return null; // Prevent hydration mismatch

    const formatTime = (date) => {
        let hours = date.getHours();
        const minutes = date.getMinutes();
        const seconds = date.getSeconds();
        const ampm = hours >= 12 ? 'PM' : 'AM';

        hours = hours % 12;
        hours = hours ? hours : 12;

        const pad = (num) => num.toString().padStart(2, '0');
        return {
            time: `${pad(hours)}:${pad(minutes)}`,
            seconds: pad(seconds),
            ampm
        };
    };

    const { time: timeStr, seconds, ampm } = formatTime(time);

    return (
        <LiquidGlass
            useDisplacement={false}
            blurPx={10}
            saturation={185}
            tintClassName="bg-white/18 dark:bg-white/[0.06]"
            className="hidden lg:flex items-center justify-center px-3.5 py-2 rounded-2xl border border-white/75 dark:border-white/14 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] select-none"
            backdropContent={
                <>
                    <div className="absolute -top-6 -left-6 w-20 h-20 bg-sky-400/14 rounded-full blur-xl" />
                    <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-indigo-400/12 rounded-full blur-xl" />
                </>
            }
        >
            {/* Content */}
            <div className="relative z-10 flex items-baseline gap-1.5 text-slate-800 dark:text-white font-mono tracking-widest">
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                    {timeStr}
                </span>
                <span className="text-xs font-medium opacity-60 w-[18px]">
                    {seconds}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/50 dark:bg-white/10 border border-white/60 dark:border-white/10 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300">
                    {ampm}
                </span>
                <span className="ml-3 pl-3 border-l border-slate-400/30 dark:border-white/15 flex items-center">
                    <WeatherWidget className="text-base font-medium" />
                </span>
            </div>
        </LiquidGlass>
    );
};
