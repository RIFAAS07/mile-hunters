import type { ReactNode } from 'react';
import {
  Bell,
  CalendarDays,
  Home,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  Settings,
  SkipForward,
  Sparkles,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type { MusicTrack, NavTab } from '../types';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onQuickAdd: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  timerRunning: boolean;
  currentTrack: MusicTrack | null;
  isPlayingMusic: boolean;
  onToggleMusicPlay: () => void;
  onSkipMusic: () => void;
  onCloseMusic: () => void;
  children: ReactNode;
}

export function Layout({
  activeTab,
  onTabChange,
  onQuickAdd,
  isDark,
  onToggleTheme,
  timerRunning,
  currentTrack,
  isPlayingMusic,
  onToggleMusicPlay,
  onSkipMusic,
  onCloseMusic,
  children,
}: LayoutProps) {
  const desktopTabs: Array<{ id: NavTab; label: string; icon: ReactNode }> = [
    { id: 'dashboard', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'timer', label: 'Timer', icon: <Timer className="w-4 h-4" /> },
    { id: 'alarms', label: 'Alarms', icon: <Bell className="w-4 h-4" /> },
    { id: 'music', label: 'Music', icon: <Music className="w-4 h-4" /> },
    { id: 'history', label: 'History', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'predictions', label: 'Predict', icon: <Sparkles className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[#F6F8FB] dark:bg-[#0B1120] transition-colors duration-200">
      {/* Top Sticky App Bar */}
      <header className="sticky top-0 z-40 bg-white/85 dark:bg-[#0B1120]/85 backdrop-blur-xl border-b border-slate-200/75 dark:border-slate-800/80 safe-top">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-4 pb-2.5 flex items-center justify-between gap-2">
          <button
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <img
              src="/app-logo.jpg"
              alt="Mile Hunters"
              className="w-9 h-9 rounded-xl object-cover shadow-md border border-amber-400/60 shrink-0"
            />
            <div className="leading-tight">
              <div className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">
                Mile Hunters
              </div>
              <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                Morning Walk &amp; Run
              </div>
            </div>
          </button>

          {/* Desktop Inline Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/70 p-1 rounded-xl">
            {desktopTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.id === 'timer' && timerRunning && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => onTabChange('predictions')}
              aria-label="Predictions"
              className={`md:hidden w-9 h-9 rounded-xl flex items-center justify-center transition ${
                activeTab === 'predictions'
                  ? 'bg-indigo-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            <button
              onClick={onToggleTheme}
              aria-label="Toggle dark mode"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => onTabChange('settings')}
              aria-label="Settings"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition ${
                activeTab === 'settings'
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={onQuickAdd}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-semibold shadow-glow"
            >
              <Plus className="w-4 h-4" />
              Log
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-4 pt-4 md:pb-12 ${
          currentTrack ? 'pb-44' : 'pb-28'
        }`}
      >
        {children}
      </main>

      {/* Persistent Mini Music Player */}
      {currentTrack && (
        <div className="fixed left-3 right-3 md:left-auto md:right-6 md:w-96 bottom-[78px] md:bottom-5 z-40 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-xl text-white px-3.5 py-2.5 flex items-center gap-3 shadow-2xl border border-white/10">
          <button
            onClick={() => onTabChange('music')}
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shrink-0 overflow-hidden"
          >
            {currentTrack.artwork ? (
              <img src={currentTrack.artwork} alt="" className="w-full h-full object-cover" />
            ) : (
              <Music className="w-5 h-5" />
            )}
          </button>
          <button onClick={() => onTabChange('music')} className="min-w-0 flex-1 text-left">
            <div className="text-xs font-bold truncate">{currentTrack.title}</div>
            <div className="text-[10px] text-slate-300 truncate">{currentTrack.artist}</div>
          </button>
          <button
            onClick={onToggleMusicPlay}
            className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0"
            aria-label="Play or pause music"
          >
            {isPlayingMusic ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button onClick={onSkipMusic} className="p-1.5 text-slate-300 hover:text-white" aria-label="Next track">
            <SkipForward className="w-4 h-4" />
          </button>
          <button onClick={onCloseMusic} className="p-1 text-slate-400 hover:text-white" aria-label="Close player">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Floating Quick-Add Button */}
      {!currentTrack && (
        <button
          onClick={onQuickAdd}
          aria-label="Quick add workout session"
          className="md:hidden fixed right-4 bottom-24 z-30 w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-glow flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus className="w-7 h-7 stroke-[2.5]" />
        </button>
      )}

      {/* Mobile Bottom Nav — Home | Timer | Alarms | Music | History */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-[#0F172A]/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800 safe-bottom">
        <div className="grid grid-cols-5 px-1 pt-1.5">
          {[
            { id: 'dashboard' as NavTab, label: 'Home', icon: Home },
            { id: 'timer' as NavTab, label: 'Timer', icon: Timer },
            { id: 'alarms' as NavTab, label: 'Alarms', icon: Bell },
            { id: 'music' as NavTab, label: 'Music', icon: Music },
            { id: 'history' as NavTab, label: 'History', icon: CalendarDays },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
                  active
                    ? 'text-orange-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                  {id === 'timer' && timerRunning && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                  {id === 'music' && isPlayingMusic && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  )}
                </div>
                <span className="text-[11px] font-semibold">{label}</span>
                {active && (
                  <span className="absolute top-0 w-7 h-0.5 rounded-full bg-orange-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
