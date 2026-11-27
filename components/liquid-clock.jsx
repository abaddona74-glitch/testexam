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
            mode="shader"
            displacementScale={46}
            blurPx={12}
            saturation={170}
            aberrationIntensity={2}
            elasticity={0.08}
            tintClassName="bg-white/30 dark:bg-black/30"
            className="hidden lg:flex items-center justify-center p-3 rounded-2xl border border-white/25 dark:border-white/10 shadow-[0_8px_32px_0_rgba(31,38,135,0.28)] group select-none transition-transform duration-200"
            backdropContent={
                <>
                    <div className="absolute -top-10 -left-10 w-24 h-24 bg-blue-500/35 rounded-full blur-2xl animate-blob" />
                    <div className="absolute -bottom-10 -right-10 w-24 h-24 bg-purple-500/35 rounded-full blur-2xl animate-blob animation-delay-2000" />
                </>
            }
        >
            {/* Content */}
            <div className="relative z-10 flex items-baseline gap-1.5 text-gray-800 dark:text-white drop-shadow-sm font-mono tracking-widest">
                <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-gray-800 to-gray-600 dark:from-white dark:to-gray-300">
                    {timeStr}
                </span>
                <span className="text-xs font-medium opacity-60 w-[18px]">
                    {seconds}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-gray-100/80 dark:bg-gray-800/80 px-1 rounded text-gray-600 dark:text-gray-300">
                    {ampm}
                </span>
                <span className="ml-3 pl-3 border-l border-gray-300/80 dark:border-gray-600/80 flex items-center">
                    <WeatherWidget className="text-base font-medium" />
                </span>
            </div>
        </LiquidGlass>
    );
};
