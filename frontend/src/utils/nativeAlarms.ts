import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Alarm } from '../types';

/**
 * Syncs enabled Morning Stride alarms to native Android Local Notifications
 * when running inside the Capacitor APK.
 *
 * Gracefully no-ops in regular desktop/mobile browsers (where our in-app
 * Web Audio / TTS alarm scheduler runs).
 */
export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

export async function syncNativeAlarms(alarms: Alarm[]): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    const allowed = await ensureNotificationPermission();
    if (!allowed) return;

    // Create high-priority alarm notification channel on Android 8+
    await LocalNotifications.createChannel({
      id: 'morning_stride_alarms',
      name: 'Mile Hunters Alarms',
      description: 'Daily morning walking and running wake-up alarms',
      importance: 5,
      visibility: 1,
      vibration: true,
    });

    // Clear previously scheduled alarms and reschedule enabled ones cleanly
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const notifications = [];
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      const [hour, minute] = alarm.time_hhmm.split(':').map(Number);
      const bodyText =
        alarm.ring_mode === 'tts' && alarm.tts_message
          ? alarm.tts_message
          : `Time for your ${alarm.workout_type === 'run' ? 'Morning Run' : 'Morning Walk'}!`;

      const days = alarm.days.length > 0 ? alarm.days : [null];
      for (let i = 0; i < days.length; i++) {
        const jsDay = days[i];
        // Android / Capacitor weekday: 1=Sunday .. 7=Saturday
        const weekday = jsDay === null ? undefined : jsDay + 1;
        const notifId = alarm.id * 10 + i;

        notifications.push({
          id: notifId,
          title: `⏰ ${alarm.label}`,
          body: bodyText,
          channelId: 'morning_stride_alarms',
          schedule: {
            on: {
              hour,
              minute,
              ...(weekday !== undefined ? { weekday } : {}),
            },
            repeats: jsDay !== null,
            allowWhileIdle: true,
          },
          extra: {
            alarmId: alarm.id,
            workoutType: alarm.workout_type,
          },
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  } catch (err) {
    console.warn('Native alarm sync skipped:', err);
  }
}
