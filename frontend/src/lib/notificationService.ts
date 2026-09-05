import api from '@/lib/api';
import type { AppNotification, NotificationListResponse } from '@/types/notifications';

const normalizeNotification = (notification: Partial<AppNotification>): AppNotification => ({
  _id: notification._id || `socket-${Date.now()}`,
  type: notification.type || 'other',
  title: notification.title || 'Notification',
  message: notification.message || '',
  isRead: !!notification.isRead,
  relatedId: notification.relatedId,
  actionUrl: notification.actionUrl,
  createdAt: notification.createdAt || new Date().toISOString(),
});

export const notificationService = {
  normalize: normalizeNotification,

  async get(id: string): Promise<AppNotification> {
    const res = await api.get(`/notifications/${id}`);
    return normalizeNotification(res.data.data || res.data);
  },

  async list(page = 1, limit = 30): Promise<NotificationListResponse> {
    const res = await api.get('/notifications', { params: { page, limit } });
    return {
      ...res.data,
      data: (res.data.data || []).map(normalizeNotification),
    };
  },

  async unreadCount(): Promise<number> {
    const res = await api.get('/notifications/unread-count');
    return Number(res.data?.unread) || 0;
  },

  async markRead(id: string) {
    if (id.startsWith('socket-')) return;
    await api.put(`/notifications/${id}/read`);
  },

  async markUnread(id: string) {
    if (id.startsWith('socket-')) return;
    await api.put(`/notifications/${id}/unread`);
  },

  async markAllRead() {
    await api.put('/notifications/read-all');
  },

  async bulk(ids: string[], action: 'read' | 'delete') {
    const realIds = ids.filter((id) => !id.startsWith('socket-'));
    if (realIds.length === 0) return;
    await api.put('/notifications/bulk', { ids: realIds, action });
  },

  async delete(id: string) {
    if (id.startsWith('socket-')) return;
    await api.delete(`/notifications/${id}`);
  },
};
