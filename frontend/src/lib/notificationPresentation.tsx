import {
  AlertTriangle,
  Bell,
  Clock,
  Crown,
  Shield,
  Users,
} from 'lucide-react';
import type { AppNotification } from '@/types/notifications';

export const getNotificationMeta = (type: AppNotification['type']) => {
  switch (type) {
    case 'incident_alert':
      return {
        label: 'Incident',
        icon: AlertTriangle,
        accent: 'text-red-600 bg-red-50 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900',
        dot: 'bg-red-500',
      };
    case 'checkin_reminder':
      return {
        label: 'Check-in',
        icon: Clock,
        accent: 'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-900',
        dot: 'bg-blue-500',
      };
    case 'premium_offer':
      return {
        label: 'Premium',
        icon: Crown,
        accent: 'text-purple-600 bg-purple-50 border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-900',
        dot: 'bg-purple-500',
      };
    case 'system':
      return {
        label: 'System',
        icon: Users,
        accent: 'text-gray-700 bg-gray-50 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700',
        dot: 'bg-gray-500',
      };
    default:
      return {
        label: 'Alert',
        icon: Bell,
        accent: 'text-orange-600 bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-900',
        dot: 'bg-orange-500',
      };
  }
};

export const formatNotificationTime = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);

  if (diffInMinutes < 1) return 'Just now';
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

export const getNotificationGroup = (dateString: string) => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return 'Earlier';
};

export const groupNotifications = (notifications: AppNotification[]) =>
  notifications.reduce<Record<string, AppNotification[]>>((groups, notification) => {
    const group = getNotificationGroup(notification.createdAt);
    groups[group] = groups[group] || [];
    groups[group].push(notification);
    return groups;
  }, {});

export const EmptyNotificationIcon = Shield;
