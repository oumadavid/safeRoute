export type NotificationType =
  | 'incident_alert'
  | 'incident_nearby'
  | 'incident_resolved'
  | 'live_share'
  | 'checkin_expired'
  | 'checkin_reminder'
  | 'premium_offer'
  | 'system'
  | 'other';

export type AppNotification = {
  _id: string;
  type: NotificationType | string;
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: string;
  actionUrl?: string;
  createdAt: string;
};

export type NotificationListResponse = {
  success: boolean;
  count: number;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  data: AppNotification[];
};
