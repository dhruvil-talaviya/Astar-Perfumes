'use client';

import { adminFetch } from '@/lib/adminApi';

export const ADMIN_PUSH_CATEGORY_OPTIONS = [
  { key: 'order', label: 'New Orders', description: 'Instant alert whenever a customer places an order' },
  { key: 'payment', label: 'Confirmed Payments', description: 'Alert when Razorpay payment is captured' },
  { key: 'shipment', label: 'Shipment Updates', description: 'Tracking & delivery status updates' },
  { key: 'complaint', label: 'Complaints & Contact', description: 'Customer support & contact inquiries' }
];

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Admin Device';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone (ASTAR Admin)';
  if (/iPad/i.test(ua)) return 'iPad (ASTAR Admin)';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac Desktop';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'Admin Browser';
}

export function getPushEnvironmentInfo() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      permission: 'default' as NotificationPermission,
      isIOS: false,
      isStandalone: false,
      needsHomeScreenForIOS: false
    };
  }

  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const needsHomeScreenForIOS = isIOS && !isStandalone;

  return {
    supported: hasApis && !needsHomeScreenForIOS,
    permission: 'Notification' in window ? Notification.permission : ('denied' as NotificationPermission),
    isIOS,
    isStandalone,
    needsHomeScreenForIOS
  };
}

async function getAdminServiceWorkerRegistration() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Workers are not supported on this browser.');
  }
  const existing = await navigator.serviceWorker.getRegistration('/astar-portal/');
  const reg =
    existing ||
    (await navigator.serviceWorker.register('/sw-admin-push.js', {
      scope: '/astar-portal/'
    }));

  if (reg.installing) {
    await new Promise<void>((resolve) => {
      const worker = reg.installing;
      if (!worker) {
        resolve();
        return;
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          resolve();
        }
      });
    });
  }
  return reg;
}

export async function getCurrentBrowserPushEndpoint(): Promise<string | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/astar-portal/');
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}

export async function fetchAdminPushStatus(endpoint?: string | null) {
  const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
  const res = await adminFetch<{
    data: {
      publicKey: string;
      devices: Array<{
        _id: string;
        endpoint: string;
        deviceLabel: string;
        categories: string[];
        lastSuccessAt?: string | null;
        lastError?: string;
        updatedAt?: string;
      }>;
      currentDevice: {
        endpoint: string;
        deviceLabel: string;
        categories: string[];
      } | null;
      isCurrentDeviceSubscribed: boolean;
      totalActiveDevices: number;
    };
  }>(`/ops/push/status${qs}`);
  return res.data;
}

export async function enableAdminDevicePush(categories: string[] = ['order', 'payment']) {
  const info = getPushEnvironmentInfo();
  if (info.needsHomeScreenForIOS) {
    throw new Error('On iPhone/iPad, tap Share → "Add to Home Screen" first, then open ASTAR Admin from your Home Screen to enable alerts.');
  }
  if (!info.supported) {
    throw new Error('Push notifications are not supported on this browser.');
  }

  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was blocked. Please allow notifications in your browser settings.');
  }

  const statusData = await fetchAdminPushStatus();
  if (!statusData.publicKey) {
    throw new Error('Server push configuration is not ready.');
  }

  const reg = await getAdminServiceWorkerRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(statusData.publicKey) as unknown as BufferSource
    });
  }

  const subJson = sub.toJSON();
  const res = await adminFetch<{ data: any }>('/ops/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      subscription: {
        endpoint: sub.endpoint,
        keys: subJson.keys
      },
      deviceLabel: detectDeviceLabel(),
      categories
    })
  });

  return res.data;
}

export async function disableAdminDevicePush(explicitEndpoint?: string) {
  let targetEndpoint = explicitEndpoint || '';
  if (!targetEndpoint && 'serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration('/astar-portal/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      targetEndpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
    }
  } else if (explicitEndpoint && 'serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration('/astar-portal/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub && sub.endpoint === explicitEndpoint) {
      await sub.unsubscribe().catch(() => {});
    }
  }

  if (targetEndpoint) {
    await adminFetch('/ops/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint: targetEndpoint })
    });
  }
}

export async function updateAdminDevicePushCategories(endpoint: string, categories: string[]) {
  const res = await adminFetch<{ data: any }>('/ops/push/preferences', {
    method: 'PATCH',
    body: JSON.stringify({ endpoint, categories })
  });
  return res.data;
}

export async function sendAdminDeviceTestPush(endpoint?: string) {
  const res = await adminFetch<{ data: { sentCount: number; failedCount: number; totalDevices: number } }>('/ops/push/test', {
    method: 'POST',
    body: JSON.stringify(endpoint ? { endpoint } : {})
  });
  return res.data;
}
