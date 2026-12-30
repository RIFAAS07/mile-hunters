import { Capacitor, registerPlugin } from '@capacitor/core';

export interface InstalledMusicApp {
  packageName: string;
  name: string;
  icon: string; // base64 PNG data URL
}

interface MusicLauncherNative {
  getInstalledMusicApps(): Promise<{ apps: InstalledMusicApp[] }>;
  getAllLaunchableApps(): Promise<{ apps: InstalledMusicApp[] }>;
  launchMusicApp(options: { packageName: string }): Promise<{ launched: boolean }>;
  openDefaultMusicPicker(): Promise<{ opened: boolean }>;
  mediaControl(options: { action: 'play_pause' | 'next' | 'previous' | 'play' | 'pause' }): Promise<{ ok: boolean }>;
}

const MusicLauncher = registerPlugin<MusicLauncherNative>('MusicLauncher');

export function isNativeMusicAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

export async function getInstalledMusicApps(): Promise<InstalledMusicApp[]> {
  if (!isNativeMusicAvailable()) return [];
  try {
    const res = await MusicLauncher.getInstalledMusicApps();
    return res.apps ?? [];
  } catch {
    return [];
  }
}

export async function getAllLaunchableApps(): Promise<InstalledMusicApp[]> {
  if (!isNativeMusicAvailable()) return [];
  try {
    const res = await MusicLauncher.getAllLaunchableApps();
    const list = res.apps ?? [];
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function launchMusicApp(packageName: string): Promise<boolean> {
  if (!isNativeMusicAvailable()) return false;
  try {
    await MusicLauncher.launchMusicApp({ packageName });
    return true;
  } catch {
    return false;
  }
}

export async function openDefaultMusicPicker(): Promise<boolean> {
  if (!isNativeMusicAvailable()) return false;
  try {
    await MusicLauncher.openDefaultMusicPicker();
    return true;
  } catch {
    return false;
  }
}

export async function sendMediaControl(
  action: 'play_pause' | 'next' | 'previous'
): Promise<boolean> {
  if (!isNativeMusicAvailable()) return false;
  try {
    await MusicLauncher.mediaControl({ action });
    return true;
  } catch {
    return false;
  }
}
