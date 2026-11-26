/**
 * The browser Notification API is missing on iPhone Safari outside an app added to the Home Screen
 * (and on iOS before 16.4). Touching `Notification` there throws "Can't find variable: Notification",
 * so always go through these helpers.
 */
export const notificationsSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

/** The current permission, or 'unsupported' when the browser has no Notification API. */
export const notificationPermission = (): NotificationPermission | 'unsupported' =>
  (notificationsSupported() ? window.Notification.permission : 'unsupported');
