import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app } from './firebase';
import { saveFirestoreFcmToken } from './firestore';

export interface PushSetupResult {
  enabled: boolean;
  permission: NotificationPermission | 'unsupported';
  message: string;
}

export async function enablePushNotifications(uid: string): Promise<PushSetupResult> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      enabled: false,
      permission: 'unsupported',
      message: 'Web Push notifications are not supported in this browser.',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      enabled: false,
      permission: 'unsupported',
      message: 'Push notifications are not supported on this device or browser.',
    };
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey || !vapidKey.trim()) {
    return {
      enabled: false,
      permission: Notification.permission,
      message: 'Push alerts are not available on this device right now.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      enabled: false,
      permission,
      message: 'Notification permission was declined. You can allow it anytime from browser settings.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        enabled: false,
        permission,
        message: 'Could not enable push alerts right now. Please try again later.',
      };
    }

    await saveFirestoreFcmToken(uid, token);
    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'Nexora fin-calculator';
      const body = payload.notification?.body || '';
      if (Notification.permission === 'granted' && body) {
        new Notification(title, { body, icon: '/assets/aistudio/file_0000000054908211b045ce449bcf6f76_5ba17b73.png' });
      }
    });

    return {
      enabled: true,
      permission,
      message: 'Push notifications enabled for this device.',
    };
  } catch {
    return {
      enabled: false,
      permission,
      message: 'Unable to register push notifications right now.',
    };
  }
}
