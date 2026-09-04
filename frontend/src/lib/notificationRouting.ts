import type { AppNotification } from '@/types/notifications';

export const getNotificationTarget = (notification: AppNotification): string => {
  if (notification.actionUrl) return notification.actionUrl;
  return `/notifications/${notification._id}`;
};
