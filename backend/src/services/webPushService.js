import { generateVAPIDKeys, sendNotification as defaultSendNotification } from 'web-push';
import { ADMIN_PUSH_CATEGORIES, AdminPushSubscription, Setting } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

const VAPID_SETTING_KEY = 'admin_web_push_vapid';
let pushTransport = { sendNotification: defaultSendNotification };

export function setWebPushTransportForTests(customTransport) {
  pushTransport = customTransport || { sendNotification: defaultSendNotification };
}

function normalizeSubject(subject) {
  const raw = String(subject || '').trim();
  if (!raw) return 'mailto:astarperfumes01@gmail.com';
  if (raw.startsWith('mailto:') || raw.startsWith('https://')) return raw;
  return `mailto:${raw}`;
}

/**
 * Retrieve persistent VAPID keys (env override or auto-generated once in MongoDB Setting).
 * Never returns the private key outside backend services.
 */
export async function getOrCreateVapidKeys() {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: normalizeSubject(env.VAPID_SUBJECT)
    };
  }

  const existing = await Setting.findOne({ key: VAPID_SETTING_KEY }).lean();
  if (existing?.value?.publicKey && existing?.value?.privateKey) {
    return {
      publicKey: existing.value.publicKey,
      privateKey: existing.value.privateKey,
      subject: normalizeSubject(existing.value.subject || env.VAPID_SUBJECT)
    };
  }

  const generated = generateVAPIDKeys();
  const doc = await Setting.findOneAndUpdate(
    { key: VAPID_SETTING_KEY },
    {
      $setOnInsert: {
        key: VAPID_SETTING_KEY,
        value: {
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          subject: normalizeSubject(env.VAPID_SUBJECT)
        }
      }
    },
    { upsert: true, new: true }
  ).lean();

  return {
    publicKey: doc.value.publicKey,
    privateKey: doc.value.privateKey,
    subject: normalizeSubject(doc.value.subject || env.VAPID_SUBJECT)
  };
}

export async function getPublicVapidKey() {
  const keys = await getOrCreateVapidKeys();
  return keys.publicKey;
}

export function sanitizePushCategories(categories) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return ['order', 'payment'];
  }
  const filtered = [...new Set(categories.map((c) => String(c || '').trim()).filter((c) => ADMIN_PUSH_CATEGORIES.includes(c)))];
  return filtered.length ? filtered : ['order', 'payment'];
}

async function deliverToSubscriptions(subscriptions, payloadObject, { urgency = 'high' } = {}) {
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) {
    return { sentCount: 0, failedCount: 0, prunedCount: 0, totalDevices: 0 };
  }

  const vapid = await getOrCreateVapidKeys();
  const payload = JSON.stringify(payloadObject);
  let sentCount = 0;
  let failedCount = 0;
  let prunedCount = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
        failedCount += 1;
        return;
      }

      try {
        await pushTransport.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth
            }
          },
          payload,
          {
            vapidDetails: {
              subject: vapid.subject,
              publicKey: vapid.publicKey,
              privateKey: vapid.privateKey
            },
            TTL: 60 * 60 * 24,
            urgency,
            timeout: 5000
          }
        );
        sentCount += 1;
        await AdminPushSubscription.updateOne(
          { _id: sub._id },
          { $set: { lastSuccessAt: new Date(), lastError: '' } }
        );
      } catch (err) {
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          prunedCount += 1;
          await AdminPushSubscription.deleteOne({ _id: sub._id });
          logger.info('Removed expired admin push subscription', {
            subscriptionId: String(sub._id),
            statusCode
          });
        } else {
          failedCount += 1;
          const errMessage = String(err?.body || err?.message || 'Push delivery failed').slice(0, 450);
          await AdminPushSubscription.updateOne({ _id: sub._id }, { $set: { lastError: errMessage } });
          logger.warn('Admin push notification delivery failed', {
            subscriptionId: String(sub._id),
            statusCode: statusCode || undefined,
            error: errMessage
          });
        }
      }
    })
  );

  return {
    sentCount,
    failedCount,
    prunedCount,
    totalDevices: subscriptions.length
  };
}

/**
 * Push urgent admin alerts (such as new orders and confirmed payments) to all subscribed admin devices.
 * Never throws so order creation & webhooks never fail due to push gateway issues.
 */
export async function sendAdminPushNotifications({
  category = 'order',
  title,
  message,
  link = '/astar-portal/orders',
  metadata = {}
}) {
  try {
    const cleanTitle = String(title || 'Astar Perfumes Admin Alert').trim();
    // Skip failed checkout attempts so mobile notifications only wake admin for real/new orders & inquiries.
    if (category === 'payment' && cleanTitle.startsWith('Payment Failed')) {
      return { sentCount: 0, failedCount: 0, prunedCount: 0, skipped: true };
    }

    const subscriptions = await AdminPushSubscription.find({
      isActive: true,
      categories: category
    }).lean();

    if (!subscriptions.length) {
      return { sentCount: 0, failedCount: 0, prunedCount: 0, totalDevices: 0 };
    }

    const orderNumber = metadata?.orderNumber ? String(metadata.orderNumber) : '';
    const tag = orderNumber ? `astar-admin-${category}-${orderNumber}` : `astar-admin-${category}`;

    return await deliverToSubscriptions(
      subscriptions,
      {
        title: cleanTitle,
        body: String(message || 'Open Admin Portal for details.').trim(),
        icon: '/brand/favicon-192x192.png',
        badge: '/brand/favicon-96x96.png',
        url: String(link || '/astar-portal/orders'),
        category,
        tag,
        orderNumber,
        requireInteraction: category === 'order' || category === 'payment',
        timestamp: Date.now()
      },
      { urgency: category === 'order' || category === 'payment' ? 'high' : 'normal' }
    );
  } catch (err) {
    logger.warn('Unexpected error in sendAdminPushNotifications', { error: err.message, category });
    return { sentCount: 0, failedCount: 0, prunedCount: 0, error: err.message };
  }
}

export async function sendAdminTestPush(adminUserId, specificEndpoint = '') {
  const filter = {
    adminUser: adminUserId,
    isActive: true
  };
  if (specificEndpoint) {
    filter.endpoint = String(specificEndpoint).trim();
  }

  const subscriptions = await AdminPushSubscription.find(filter).lean();
  if (!subscriptions.length) {
    return { sentCount: 0, failedCount: 0, prunedCount: 0, totalDevices: 0 };
  }

  return deliverToSubscriptions(
    subscriptions,
    {
      title: 'ASTAR PERFUME — Mobile Alerts Connected',
      body: 'New orders will ring directly on this device even when the browser or site is closed.',
      icon: '/brand/favicon-192x192.png',
      badge: '/brand/favicon-96x96.png',
      url: '/astar-portal/orders',
      category: 'system',
      tag: `astar-admin-test-${Date.now()}`,
      requireInteraction: true,
      timestamp: Date.now()
    },
    { urgency: 'high' }
  );
}
