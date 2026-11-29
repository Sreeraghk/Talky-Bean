import { CloudStatsService } from './CloudStatsService';
import { ApiService } from './ApiService';
import { platformService } from './PlatformService';
import type { AppNotification } from './ReferralService';

export type DeviceNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

interface CapacitorPluginsBridge {
  LocalNotifications?: {
    checkPermissions?: () => Promise<{ display?: string }>;
    requestPermissions?: () => Promise<{ display?: string }>;
    schedule?: (options: {
      notifications: Array<{
        id: number;
        title: string;
        body: string;
        schedule?: { at: Date };
        extra?: Record<string, unknown>;
      }>;
    }) => Promise<void>;
  };
  PushNotifications?: {
    checkPermissions?: () => Promise<{ receive?: string }>;
    requestPermissions?: () => Promise<{ receive?: string }>;
    register?: () => Promise<void>;
    addListener?: (eventName: string, cb: (payload: any) => void) => Promise<void> | void;
  };
}

function getCapacitorPlugins(): CapacitorPluginsBridge | null {
  const cap = (window as any)?.Capacitor;
  if (!cap || !cap.Plugins) return null;
  return cap.Plugins as CapacitorPluginsBridge;
}

/**
 * Unified OS / Phone Notification Service.
 * - On Android / iOS (Capacitor): integrates with native PushNotifications (FCM/APNs)
 *   and LocalNotifications so incoming admin broadcasts & billing alerts appear in the
 *   phone's system notification tray.
 * - On Web / PWA: uses the standard Notification API & Service Worker showNotification.
 */
export class DeviceNotificationService {
  private static pushListenerBound = false;
  private static shownNotificationIds = new Set<string>();

  static getPermissionStatus(): DeviceNotificationPermission {
    if (typeof window === 'undefined') return 'unsupported';
    if ('Notification' in window && typeof window.Notification !== 'undefined') {
      const p = window.Notification.permission;
      if (p === 'granted' || p === 'denied' || p === 'default') return p;
    }
    const plugins = getCapacitorPlugins();
    if (plugins?.LocalNotifications || plugins?.PushNotifications) {
      return 'default';
    }
    return 'unsupported';
  }

  /**
   * Requests OS notification permission and registers native push tokens with the backend.
   */
  static async requestPermissionAndRegister(): Promise<DeviceNotificationPermission> {
    if (typeof window === 'undefined') return 'unsupported';

    const plugins = getCapacitorPlugins();
    const isNative = platformService.isNative();

    // 1. Native Android / iOS via Capacitor PushNotifications + LocalNotifications
    if (isNative && plugins) {
      let granted = false;
      try {
        if (plugins.LocalNotifications?.requestPermissions) {
          const localRes = await plugins.LocalNotifications.requestPermissions();
          if (localRes?.display === 'granted') granted = true;
        }
      } catch (err) {
        console.warn('[DeviceNotificationService] LocalNotifications permission notice:', err);
      }

      try {
        if (plugins.PushNotifications?.requestPermissions) {
          const pushRes = await plugins.PushNotifications.requestPermissions();
          if (pushRes?.receive === 'granted') {
            granted = true;
            this.bindNativePushTokenListener(plugins);
            await plugins.PushNotifications.register?.();
          }
        }
      } catch (err) {
        console.warn('[DeviceNotificationService] PushNotifications register notice:', err);
      }

      return granted ? 'granted' : 'denied';
    }

    // 2. Web / Mobile Browser / PWA Notification API
    if ('Notification' in window && typeof window.Notification !== 'undefined') {
      try {
        const result = await window.Notification.requestPermission();
        if (result === 'granted' || result === 'denied' || result === 'default') {
          return result;
        }
      } catch (err) {
        console.warn('[DeviceNotificationService] Browser Notification permission notice:', err);
      }
    }

    return this.getPermissionStatus();
  }

  private static bindNativePushTokenListener(plugins: CapacitorPluginsBridge): void {
    if (this.pushListenerBound || !plugins.PushNotifications?.addListener) return;
    this.pushListenerBound = true;

    try {
      void plugins.PushNotifications.addListener('registration', async (tokenEvent: { value?: string }) => {
        const token = tokenEvent?.value;
        if (!token) return;
        await this.syncTokenWithBackend(token, platformService.isIOS() ? 'ios' : 'android');
      });
    } catch (err) {
      console.warn('[DeviceNotificationService] Push listener notice:', err);
    }
  }

  static async syncTokenWithBackend(token: string, platform: 'android' | 'ios' | 'web'): Promise<void> {
    try {
      const idToken = await CloudStatsService.getIdToken();
      if (!idToken) return;
      await fetch(ApiService.getEndpointUrl('/api/notifications/device-token'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ token, platform })
      });
    } catch (err) {
      console.warn('[DeviceNotificationService] Token sync notice:', err);
    }
  }

  /**
   * Surfaces a real phone/OS system notification banner when a new notification arrives.
   */
  static async deliverPhoneNotification(notification: AppNotification): Promise<void> {
    if (typeof window === 'undefined') return;
    if (this.shownNotificationIds.has(notification.id)) return;
    this.shownNotificationIds.add(notification.id);
    if (this.shownNotificationIds.size > 200) {
      const first = this.shownNotificationIds.values().next().value;
      if (first) this.shownNotificationIds.delete(first);
    }

    const attachments = Array.isArray(notification.metadata_json?.attachments)
      ? notification.metadata_json.attachments
      : [];
    const bodyText =
      attachments.length > 0
        ? `${notification.message} (${attachments.length} attachment${attachments.length > 1 ? 's' : ''})`
        : notification.message;

    // 1. Try native Capacitor LocalNotifications first on Android/iOS
    const plugins = getCapacitorPlugins();
    if (platformService.isNative() && plugins?.LocalNotifications?.schedule) {
      try {
        const numericId = Math.floor(Date.now() % 2147483000);
        await plugins.LocalNotifications.schedule({
          notifications: [
            {
              id: numericId,
              title: notification.title,
              body: bodyText.slice(0, 220),
              schedule: { at: new Date(Date.now() + 250) },
              extra: {
                notificationId: notification.id,
                category: notification.category
              }
            }
          ]
        });
        return;
      } catch (err) {
        console.warn('[DeviceNotificationService] Native local notification notice:', err);
      }
    }

    // 2. Fallback to Web Notification API / Service Worker notification (mobile PWA & desktop)
    if (
      'Notification' in window &&
      typeof window.Notification !== 'undefined' &&
      window.Notification.permission === 'granted'
    ) {
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(notification.title, {
              body: bodyText.slice(0, 220),
              tag: notification.id,
              data: { notificationId: notification.id, category: notification.category }
            });
            return;
          }
        }
        const sysNotif = new window.Notification(notification.title, {
          body: bodyText.slice(0, 220),
          tag: notification.id
        });
        sysNotif.onclick = () => {
          window.focus();
          sysNotif.close();
        };
      } catch (err) {
        console.warn('[DeviceNotificationService] Web Notification notice:', err);
      }
    }
  }
}
