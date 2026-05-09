import type { AppNotification } from '@/types/notifications';

export const getNotificationTarget = (notification: AppNotification): string => {
  if (notification.actionUrl?.startsWith('/')) {
    return notification.actionUrl;
  }

  switch (notification.type) {
    case 'incident_alert':
      return notification.relatedId ? `/notifications?incident=${notification.relatedId}` : '/notifications';
    case 'checkin_reminder':
      return '/safe-checkin';
    case 'premium_offer':
      return '/premium';
    case 'system':
      return '/notifications';
    default:
      return '/notifications';
  }
};
