import { getEdupageTimetable } from '@/lib/edupage';
import { TimetableView } from '@/components/timetable-view';
import { Suspense } from 'react';
import { RefreshCcw, Calendar, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { LiquidGlass } from '@/components/liquid-glass';

export const revalidate = 3600; // Revalidate every hour
export const metadata = {
  title: 'Timetable | SE-22',
  description: 'Class schedule for SE-22',
};

export default async function TimetablePage() {
  let timetable = [];
  let error = null;
  let lastUpdated = new Date().toISOString();

  try {
    timetable = await getEdupageTimetable("SE-22");
  } catch (e) {
    console.error("Failed to load timetable", e);
    error = "Could not fetch the latest timetable. Please try again later.";
  }

  return (
    <div className="relative isolate min-h-screen bg-emerald-50 dark:bg-gray-950 text-foreground">
      <div aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full bg-emerald-300/25 dark:bg-emerald-500/10 blur-3xl" />
        <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-cyan-300/20 dark:bg-blue-600/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-[30rem] h-[30rem] rounded-full bg-indigo-300/20 dark:bg-purple-600/10 blur-3xl" />
      </div>

      {/* Header Section */}
      <div className="container mx-auto px-4 pt-4 sticky top-0 z-10">
        <LiquidGlass
          mode="standard"
          displacementScale={40}
          blurPx={10}
          saturation={180}
          tintClassName="bg-white/22 dark:bg-slate-900/50"
          className="rounded-[24px] border border-white/70 dark:border-white/15 shadow-[0_8px_28px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_12px_40px_-8px_rgba(15,23,42,0.22)] px-5 py-3.5 flex items-center justify-between"
          backdropContent={
            <>
              <div className="absolute -top-16 -left-16 w-48 h-48 bg-emerald-500/15 rounded-full blur-3xl animate-blob" />
              <div className="absolute -bottom-16 -right-16 w-48 h-48 bg-blue-500/15 rounded-full blur-3xl animate-blob animation-delay-2000" />
            </>
          }
        >
            <div className="relative z-10 flex items-center gap-4">
                <Link href="/" className="lg-pill p-2 -ml-1 rounded-full transition-all" title="Back to Home">
                    <ArrowLeft className="w-5 h-5" />
                </Link>
                <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-primary" />
                    <h1 className="text-xl font-bold">Timetable (SE-22)</h1>
                </div>
            </div>
            
            <div className="relative z-10 flex items-center gap-4 text-sm text-muted-foreground hidden sm:flex">
                <span>Updated: {new Date(lastUpdated).toLocaleTimeString()}</span>
            </div>
        </LiquidGlass>
      </div>

      <main className="container mx-auto py-8 px-4">
        {error ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-destructive/10 rounded-xl border border-destructive/20">
                <p className="text-destructive font-semibold mb-2">{error}</p>
                <p className="text-sm text-muted-foreground">Check server logs for details.</p>
            </div>
        ) : (
            <Suspense fallback={
                <div className="flex items-center justify-center py-20">
                    <RefreshCcw className="w-8 h-8 animate-spin text-primary" />
                </div>
            }>
                <TimetableView timetable={timetable} />
            </Suspense>
        )}
      </main>
    </div>
  );
}
