import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Crown,
  MapPin,
  Radio,
  Shield,
} from 'lucide-react';
import type { AppNotification } from '@/types/notifications';

export const getNotificationMeta = (type: AppNotification['type']) => {
  switch (type) {
    case 'incident_alert':
    case 'incident_nearby':
      return {
        label: 'Nearby',
        icon: AlertTriangle,
        accent: 'text-red-600 bg-red-50 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900',
        dot: 'bg-red-500',
      };
    case 'incident_resolved':
      return {
        label: 'Resolved',
        icon: CheckCircle2,
        accent: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900',
        dot: 'bg-emerald-500',
      };
    case 'live_share':
      return {
        label: 'Live location',
        icon: Radio,
        accent: 'text-violet-600 bg-violet-50 border-violet-200 dark:bg-violet-950/30 dark:text-violet-300 dark:border-violet-900',
        dot: 'bg-violet-500',
      };
    case 'checkin_reminder':
      return {
        label: 'Check-in',
        icon: Clock,
        accent: 'text-cyan-700 bg-cyan-50 border-cyan-200 dark:bg-cyan-950/30 dark:text-cyan-300 dark:border-cyan-900',
        dot: 'bg-cyan-500',
      };
    case 'checkin_expired':
      return {
        label: 'Check-in ended',
        icon: MapPin,
        accent: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900',
        dot: 'bg-amber-500',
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
        label: 'Update',
        icon: Bell,
        accent: 'text-gray-700 bg-gray-50 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700',
        dot: 'bg-gray-500',
      };
    default:
      return {
        label: 'Alert',
        icon: Bell,
        accent: 'text-cyan-700 bg-cyan-50 border-cyan-200 dark:bg-cyan-950/30 dark:text-cyan-300 dark:border-cyan-900',
        dot: 'bg-cyan-500',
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
