import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import NotificationSkeleton from '@/components/notifications/NotificationSkeleton';
import { formatNotificationTime, getNotificationMeta } from '@/lib/notificationPresentation';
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
        setNotification(found);
        if (!found.isRead) {
          notificationService.markRead(found._id).catch(() => undefined);
          setNotification((prev) => (prev ? { ...prev, isRead: true } : prev));
        }
      } catch (error) {
        console.error('Failed to load notification detail:', error);
      } finally {
        setLoading(false);
      }
    };

    loadNotification();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-4 dark:bg-background">
        <div className="mx-auto max-w-3xl space-y-3">
          <NotificationSkeleton />
          <NotificationSkeleton />
        </div>
      </div>
    );
  }

  if (!notification) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-4 dark:bg-background">
        <div className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-gray-800 dark:bg-card">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Notification not found</h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            The message may have been removed or is no longer available.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={() => navigate('/notifications')}>Back to notifications</Button>
            <Button variant="outline" onClick={() => navigate('/dashboard')}>Dashboard</Button>
          </div>
        </div>
      </div>
    );
  }

  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;

  return (
    <div className="min-h-screen bg-gray-50 pb-24 dark:bg-background">
      <div className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-gray-800 dark:bg-card/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/notifications" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-800">
              <ArrowLeft className="h-6 w-6 text-gray-600 dark:text-gray-300" />
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {meta.label}
              </p>
              <h1 className="text-lg font-bold text-gray-900 dark:text-gray-50">Message</h1>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/notifications')}
          >
            Back
          </Button>
        </div>
      </div>

      <main className="mx-auto max-w-3xl px-4 py-5">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-card sm:p-5">
          <div className="flex items-start gap-3 border-b border-gray-200 pb-4 dark:border-gray-800">
            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border ${meta.accent}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center gap-2">
                {!notification.isRead && <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-label="Unread" />}
                <span className="rounded-full border px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                  {meta.label}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">
                {notification.title}
              </h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {formatNotificationTime(notification.createdAt)}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-gray-50 p-4 dark:bg-gray-900">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Message
              </span>
            </div>
            <p className="mt-3 text-sm leading-6 text-gray-700 dark:text-gray-200">
              {notification.message}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => navigate('/notifications')}>
              Back to list
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                if (!id) return;
                const fresh = await notificationService.get(id);
                setNotification(fresh);
              }}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>
      </main>

      <BottomNavigation />
    </div>
  );
};

export default NotificationDetail;
