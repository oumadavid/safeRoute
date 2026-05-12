import type { AppNotification } from '@/types/notifications';

export const getNotificationTarget = (notification: AppNotification): string => {
  return `/notifications/${notification._id}`;
};
