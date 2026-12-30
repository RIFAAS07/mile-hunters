import { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipBack,
  SkipForward,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { MusicTrack } from '../types';
import {
  getAllLaunchableApps,
  getInstalledMusicApps,
  isNativeMusicAvailable,
  launchMusicApp,
  openDefaultMusicPicker,
  sendMediaControl,
  type InstalledMusicApp,
} from '../utils/nativeMusic';

interface CustomMusicShortcut {
  id: string;
  name: string;
  kind: 'website' | 'apk';
  target: string; // URL or Android packageName
}

const CUSTOM_KEY = 'mile_hunters_custom_music_shortcuts_v1';

function loadShortcuts(): CustomMusicShortcut[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    return raw ? (JSON.parse(raw) as CustomMusicShortcut[]) : [];
  } catch {
    return [];
  }
}

interface MusicViewProps {
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  localTracks: MusicTrack[];
  onPlayTrack: (track: MusicTrack, queue?: MusicTrack[]) => void;
  onTogglePlay: () => void;
  onSkipNext: () => void;
  onAddLocalTrack: (file: File) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function MusicView({
  currentTrack,
  isPlaying,
  localTracks,
  onPlayTrack,
  onTogglePlay,
  onAddLocalTrack,
  onNotify,
}: MusicViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [installedApps, setInstalledApps] = useState<InstalledMusicApp[]>([]);
  const [allApps, setAllApps] = useState<InstalledMusicApp[]>([]);
  const [scanning, setScanning] = useState(false);
  const [shortcuts, setShortcuts] = useState<CustomMusicShortcut[]>(loadShortcuts);
  const [selectedPkg, setSelectedPkg] = useState(
    () => localStorage.getItem('mile_hunters_preferred_music_pkg') ?? ''
  );

  // Add custom music app / website modal
  const [showAdd, setShowAdd] = useState(false);
  const [addKind, setAddKind] = useState<'website' | 'apk'>('website');
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [appFilter, setAppFilter] = useState('');

  const native = isNativeMusicAvailable();

  const scanApps = async () => {
    setScanning(true);
    try {
      const apps = await getInstalledMusicApps();
      setInstalledApps(apps);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (native) scanApps();
  }, [native]);

  const openAddModal = async (kind: 'website' | 'apk') => {
    setAddKind(kind);
    setCustomName('');
    setCustomUrl('');
    setShowAdd(true);
    if (kind === 'apk' && native && allApps.length === 0) {
      const list = await getAllLaunchableApps();
      setAllApps(list);
    }
  };

  const saveShortcuts = (next: CustomMusicShortcut[]) => {
    setShortcuts(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
  };

  const handleAddWebsite = (e: React.FormEvent) => {
    e.preventDefault();
    let url = customUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    const item: CustomMusicShortcut = {
      id: `web-${Date.now()}`,
      name: customName.trim() || url.replace(/^https?:\/\//, '').split('/')[0],
      kind: 'website',
      target: url,
    };
    saveShortcuts([item, ...shortcuts]);
    setShowAdd(false);
    onNotify('success', `Added "${item.name}" to your Music Hub!`);
  };

  const handleAttachAnyApk = (app: InstalledMusicApp) => {
    if (shortcuts.some((s) => s.kind === 'apk' && s.target === app.packageName)) {
      onNotify('info', `${app.name} is already attached.`);
      setShowAdd(false);
      return;
    }
    const item: CustomMusicShortcut = {
      id: `apk-${Date.now()}`,
      name: app.name,
      kind: 'apk',
      target: app.packageName,
    };
    saveShortcuts([item, ...shortcuts]);
    setShowAdd(false);
    onNotify('success', `Attached ${app.name} app!`);
  };

  const handleOpenApp = async (pkg: string, name: string) => {
    localStorage.setItem('mile_hunters_preferred_music_pkg', pkg);
    setSelectedPkg(pkg);
    const ok = await launchMusicApp(pkg);
    if (!ok) onNotify('error', `Could not open ${name}.`);
  };

  const handleControl = async (action: 'previous' | 'play_pause' | 'next') => {
    const ok = await sendMediaControl(action);
    if (!ok) onNotify('info', 'Play a song in YouTube / Music app first, then control it here!');
  };

  const handleLocalUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const f of files) onAddLocalTrack(f);
    if (files.length > 0) onNotify('success', `Added ${files.length} MP3 song(s)!`);
    if (fileRef.current) fileRef.current.value = '';
  };

  const preferredApp = installedApps.find((a) => a.packageName === selectedPkg);

  return (
    <div className="space-y-4">
      {/* Remote Playback Controller + YouTube Quick Access */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#1E1418] to-slate-950 text-white p-5 space-y-4 shadow-xl border border-amber-400/20">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Music Remote • YouTube &amp; Phone Apps
            </div>
            <h1 className="text-xl font-extrabold mt-0.5 flex items-center gap-2">
              <Music className="w-5 h-5 text-amber-400" />
              {preferredApp ? preferredApp.name : 'Workout Music Hub'}
            </h1>
          </div>
          {preferredApp?.icon && (
            <img src={preferredApp.icon} alt="" className="w-11 h-11 rounded-2xl shadow-lg" />
          )}
        </div>

        <div className="flex items-center justify-center gap-4">
          <button onClick={() => handleControl('previous')} className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95 transition">
            <SkipBack className="w-5 h-5" />
          </button>
          <button onClick={() => handleControl('play_pause')} className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-glow active:scale-95 transition">
            <Play className="w-7 h-7 fill-current ml-0.5" />
          </button>
          <button onClick={() => handleControl('next')} className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95 transition">
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        {/* Direct YouTube + YouTube Music Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={async () => {
              const ok = native ? await launchMusicApp('com.google.android.youtube') : false;
              if (!ok) window.open('https://www.youtube.com/results?search_query=tamil+workout+songs', '_blank');
            }}
            className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            ▶ YouTube
          </button>
          <button
            onClick={async () => {
              const ok = native ? await launchMusicApp('com.google.android.apps.youtube.music') : false;
              if (!ok) window.open('https://music.youtube.com', '_blank');
            }}
            className="py-2.5 px-3 rounded-xl bg-red-700 hover:bg-red-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            🎵 YT Music
          </button>
        </div>
      </section>

      {/* Custom Added Music Apps (APK) & Music Websites */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              My Custom Music Apps &amp; Websites
            </h2>
            <p className="text-[11px] text-slate-500">
              Add ANY music APK installed on your phone or ANY website link!
            </p>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => openAddModal('apk')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-bold">
              <Plus className="w-3.5 h-3.5" /> Add APK
            </button>
            <button onClick={() => openAddModal('website')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold">
              <Globe className="w-3.5 h-3.5" /> Add Site
            </button>
          </div>
        </div>

        {shortcuts.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-2">
            Tap <strong>+ Add APK</strong> or <strong>Add Site</strong> to pin any music app or playlist URL here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {shortcuts.map((sc) => (
              <div key={sc.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <button
                  onClick={() =>
                    sc.kind === 'apk'
                      ? handleOpenApp(sc.target, sc.name)
                      : window.open(sc.target, '_blank')
                  }
                  className="flex-1 flex items-center gap-2 text-left min-w-0"
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white ${sc.kind === 'apk' ? 'bg-amber-500' : 'bg-indigo-500'}`}>
                    {sc.kind === 'apk' ? <Smartphone className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate text-slate-900 dark:text-white">{sc.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {sc.kind === 'apk' ? 'Installed APK' : sc.target}
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-auto" />
                </button>
                <button
                  onClick={() => saveShortcuts(shortcuts.filter((x) => x.id !== sc.id))}
                  className="p-1.5 text-slate-400 hover:text-rose-500"
                  aria-label="Remove shortcut"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Auto-Detected Installed Music Apps */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-amber-500" />
            Installed Music Apps on Phone
          </h2>
          {native && (
            <button onClick={scanApps} disabled={scanning} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {!native ? (
          <div className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 text-center">
            Auto-detects installed Android apps inside the <strong>Mile Hunters APK</strong>.
          </div>
        ) : installedApps.length === 0 ? (
          <button onClick={() => openDefaultMusicPicker()} className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs">
            Open Phone Default Music Chooser
          </button>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {installedApps.map((app) => (
              <button
                key={app.packageName}
                onClick={() => handleOpenApp(app.packageName, app.name)}
                className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition active:scale-95 ${
                  selectedPkg === app.packageName
                    ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                {app.icon ? (
                  <img src={app.icon} alt={app.name} className="w-10 h-10 rounded-xl shadow-sm" />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center"><Music className="w-4 h-4" /></div>
                )}
                <span className="text-[10px] font-bold leading-tight line-clamp-2 text-slate-800 dark:text-slate-100">{app.name}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Attach Offline Phone MP3 */}
      <section className="card-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Volume2 className="w-4 h-4 text-emerald-500" />
            Play Phone MP3 Songs ({localTracks.length})
          </div>
          <input ref={fileRef} type="file" accept="audio/*" multiple onChange={handleLocalUpload} className="hidden" />
          <button onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-bold">
            <Upload className="w-3.5 h-3.5" /> Add MP3
          </button>
        </div>
        {localTracks.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {localTracks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <button key={track.id} onClick={() => (active ? onTogglePlay() : onPlayTrack(track, localTracks))} className="w-full py-2 flex items-center gap-2.5 text-left">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${active ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 dark:bg-slate-800'}`}>
                    {active && isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                  </div>
                  <span className="text-xs font-bold truncate text-slate-900 dark:text-white">{track.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal: Add Custom Music APK or Website */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[85dvh] overflow-y-auto bg-white dark:bg-[#131C31] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {addKind === 'apk' ? 'Pick Any Installed Phone App' : 'Add Music Website / Playlist'}
              </h3>
              <button onClick={() => setShowAdd(false)} className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800"><X className="w-4 h-4" /></button>
            </div>

            {addKind === 'website' ? (
              <form onSubmit={handleAddWebsite} className="space-y-3">
                <input type="text" required value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Name (e.g. My Tamil Playlist)" className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
                <input type="text" required value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="URL (e.g. https://music.youtube.com)" className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
                <button type="submit" className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm">Save Music Website</button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <input type="text" value={appFilter} onChange={(e) => setAppFilter(e.target.value)} placeholder="Search any app on your phone..." className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
                {!native ? (
                  <p className="text-xs text-slate-500 py-4 text-center">Works on your Android phone inside the Mile Hunters APK.</p>
                ) : allApps.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">Loading installed apps…</p>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {allApps
                      .filter((a) => a.name.toLowerCase().includes(appFilter.trim().toLowerCase()))
                      .map((app) => (
                        <button
                          key={app.packageName}
                          onClick={() => handleAttachAnyApk(app)}
                          className="w-full py-2.5 px-2 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl"
                        >
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{app.name}</span>
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">+ Attach</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
