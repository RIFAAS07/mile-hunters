import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const WATER_NOTIF_BASE_ID = 9000;

/**
 * Schedules real recurring Android Local Notification messages to remind
 * the user to drink water based on body temperature / weather!
 */
export async function scheduleWaterReminders(params: {
  enabled: boolean;
  intervalMins: number;
  message: string;
  totalGoalLiters: string;
}): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return false;
    }

    await LocalNotifications.createChannel({
      id: 'mile_hunters_water',
      name: 'Water Hydration Reminders',
      description: 'Temperature-based water drinking alert messages',
      importance: 4,
      visibility: 1,
      vibration: true,
    });

    // Clear previous water reminders (IDs 9000..9020)
    const oldIds = Array.from({ length: 16 }, (_, i) => ({ id: WATER_NOTIF_BASE_ID + i }));
    await LocalNotifications.cancel({ notifications: oldIds }).catch(() => undefined);

    if (!params.enabled) return true;

    const notifications = [];
    const now = Date.now();
    // Schedule next 10 smart hydration reminders across the waking day
    for (let i = 0; i < 10; i++) {
      const triggerAt = new Date(now + (i + 1) * params.intervalMins * 60 * 1000);
      const hour = triggerAt.getHours();
      if (hour >= 22 || hour < 5) continue; // skip sleep hours!

      notifications.push({
        id: WATER_NOTIF_BASE_ID + i,
        title: `💧 Water Alert (Goal: ${params.totalGoalLiters}L)`,
        body: params.message,
        channelId: 'mile_hunters_water',
        schedule: { at: triggerAt, allowWhileIdle: true },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestWaterAlert(message: string, totalGoalLiters: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== 'granted') return false;
    await LocalNotifications.createChannel({
      id: 'mile_hunters_water',
      name: 'Water Hydration Reminders',
      importance: 4,
      vibration: true,
    });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: WATER_NOTIF_BASE_ID + 15,
          title: `💧 Water Alert (Goal: ${totalGoalLiters}L)`,
          body: message,
          channelId: 'mile_hunters_water',
          schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
