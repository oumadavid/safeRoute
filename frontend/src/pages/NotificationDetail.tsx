import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '@/components/layout/PageHeader';
import NotificationSkeleton from '@/components/notifications/NotificationSkeleton';
import { formatNotificationTime, getNotificationMeta } from '@/lib/notificationPresentation';
import { getNotificationTarget, isNotificationDetailPath } from '@/lib/notificationRouting';
import { notificationService } from '@/lib/notificationService';
import type { AppNotification } from '@/types/notifications';

const NotificationDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [notification, setNotification] = useState<AppNotification | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadNotification = async () => {
      if (!id) {
        setLoading(false);
        return;
      }

      try {
        const found = await notificationService.get(id);
        if (!found.isRead) {
          notificationService.markRead(found._id).catch(() => undefined);
        }
        const marked = { ...found, isRead: true };
        const target = getNotificationTarget(marked);
        if (!isNotificationDetailPath(target)) {
          navigate(target, { replace: true });
          return;
        }
        setNotification(marked);
      } catch (error) {
        console.error('Failed to load notification detail:', error);
      } finally {
        setLoading(false);
      }
    };

    loadNotification();
  }, [id, navigate]);

  if (loading) {
    return (
      <div className="app-page">
        <PageHeader title="Alert" backTo="/notifications" />
        <div className="px-4 pt-4">
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            <NotificationSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (!notification) {
    return (
      <div className="app-page">
        <PageHeader title="Alert" backTo="/notifications" />
        <div className="px-4 pt-6">
          <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-12 px-6 text-center">
            <p className="text-[16px] font-bold text-gray-800">Alert not found</p>
            <p className="text-[13px] text-gray-400 mt-1.5 max-w-xs leading-snug">
              It may have been removed or is no longer available.
            </p>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="mt-6 h-11 px-5 rounded-2xl bg-cyan-500 text-white text-[14px] font-bold"
            >
              Back to alerts
            </button>
          </div>
        </div>
      </div>
    );
  }

  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;

  return (
    <div className="app-page">
      <PageHeader title={meta.label} subtitle={formatNotificationTime(notification.createdAt)} backTo="/notifications" />

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6">
        <div className="bg-white rounded-2xl shadow-sm p-5">
          <div className="flex items-start gap-3.5">
            <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border ${meta.accent}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold text-gray-900 leading-snug">{notification.title}</h2>
              <p className="mt-1 text-[12px] text-gray-400">{formatNotificationTime(notification.createdAt)}</p>
            </div>
          </div>
          <p className="mt-4 text-[14px] leading-6 text-gray-700">{notification.message}</p>
        </div>
      </div>
    </div>
  );
};

export default NotificationDetail;
