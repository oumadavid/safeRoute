import type { AppNotification } from '@/types/notifications';

const TYPE_TARGETS: Record<string, string> = {
  incident_alert: '/dashboard',
  incident_nearby: '/dashboard',
  incident_resolved: '/dashboard',
  live_share: '/dashboard',
  checkin_expired: '/safe-checkin',
  checkin_reminder: '/safe-checkin',
};

export const getNotificationTarget = (notification: AppNotification): string => {
  if (notification.actionUrl) return notification.actionUrl;
  return TYPE_TARGETS[notification.type] || `/notifications/${notification._id}`;
};

export const isNotificationDetailPath = (url?: string) =>
  !!url && url.startsWith('/notifications/');
