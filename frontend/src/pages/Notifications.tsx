import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCheck,
  SquareCheckBig,
  Bell,
  Trash2,
  Loader2,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import NotificationCard from '@/components/notifications/NotificationCard';
import NotificationSkeleton from '@/components/notifications/NotificationSkeleton';
import { EmptyNotificationIcon, groupNotifications } from '@/lib/notificationPresentation';
import { getNotificationTarget } from '@/lib/notificationRouting';
import { notificationService } from '@/lib/notificationService';
import socketService from '@/lib/socket';
import { getCurrentUserId } from '@/lib/auth';
import type { AppNotification } from '@/types/notifications';

const PAGE_SIZE = 20;
const GROUP_ORDER = ['Today', 'Yesterday', 'Earlier'];

const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const groupedNotifications = useMemo(
    () => groupNotifications(notifications),
    [notifications]
  );

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userId = getCurrentUserId();

    fetchNotifications(1, true);

    if (!token || !userId) return;

    const socket = socketService.connect(token, userId);

    const handleNew = (data: Partial<AppNotification>) => {
      const notification = notificationService.normalize(data);
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notification._id)) return prev;
        return [notification, ...prev];
      });
    };
    socket.on('new-notification', handleNew);

    const handleDeleted = (data: { notificationId: string }) => {
      setNotifications((prev) => prev.filter((n) => n._id !== data.notificationId));
    };
    socket.on('notification-deleted', handleDeleted);

    return () => {
      socket.off('new-notification', handleNew);
      socket.off('notification-deleted', handleDeleted);
    };
  }, []);

  const fetchNotifications = async (nextPage = 1, replace = false) => {
    try {
      if (replace) setLoading(true);
      else setLoadingMore(true);
      const res = await notificationService.list(nextPage, PAGE_SIZE);
      setNotifications((prev) => {
        const merged = replace ? res.data : [...prev, ...res.data];
        return Array.from(new Map(merged.map((n) => [n._id, n])).values());
      });
      setPage(res.page);
      setHasMore(res.hasMore);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const openNotification = async (notification: AppNotification) => {
    if (!notification.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n))
      );
      notificationService.markRead(notification._id).catch(() => {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notification._id ? { ...n, isRead: false } : n))
        );
      });
    }
    navigate(getNotificationTarget(notification));
  };

  const toggleSelected = (notification: AppNotification) =>
    setSelected((prev) =>
      prev.includes(notification._id)
        ? prev.filter((id) => id !== notification._id)
        : [...prev, notification._id]
    );

  const exitSelectMode = () => {
    setIsSelectMode(false);
    setSelected([]);
  };

  const markSelectedRead = () => {
    if (selected.length === 0) return;
    const previous = notifications;
    setNotifications((prev) =>
      prev.map((n) => (selected.includes(n._id) ? { ...n, isRead: true } : n))
    );
    Promise.all(selected.map((id) => notificationService.markRead(id))).catch(() =>
      setNotifications(previous)
    );
  };

  const deleteSelected = () => {
    if (selected.length === 0) return;
    const previous = notifications;
    setNotifications((prev) => prev.filter((n) => !selected.includes(n._id)));
    Promise.all(selected.map((id) => notificationService.delete(id))).catch(() =>
      setNotifications(previous)
    );
    exitSelectMode();
  };

  const markAllAsRead = async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await notificationService.markAllRead();
    } catch {
      setNotifications(previous);
    }
  };

  const hasSelection = selected.length > 0;
  const EmptyIcon = EmptyNotificationIcon;

  return (
    <div className="app-page">
      <PageHeader
        title={isSelectMode ? (hasSelection ? `${selected.length} selected` : 'Select alerts') : 'Alerts'}
        subtitle={isSelectMode ? undefined : unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        backTo={isSelectMode ? undefined : '/dashboard'}
        onBack={isSelectMode ? exitSelectMode : undefined}
        close={isSelectMode}
        right={
          isSelectMode ? null : (
            <div className="flex items-center gap-1">
              <button
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors disabled:opacity-40"
                title="Mark all read"
              >
                <CheckCheck className="w-4 h-4 text-gray-500" />
              </button>
              <button
                onClick={() => setIsSelectMode(true)}
                disabled={notifications.length === 0}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors disabled:opacity-40"
                title="Select"
              >
                <SquareCheckBig className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          )
        }
      />

      <div className="flex-1 overflow-y-auto pb-4">
        {loading ? (
          <div className="px-4 pt-4">
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100">
              {Array.from({ length: 6 }).map((_, i) => (
                <NotificationSkeleton key={i} />
              ))}
            </div>
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-4 pt-6">
            <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-14 px-6">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                {EmptyIcon ? (
                  <EmptyIcon className="w-7 h-7 text-gray-300" />
                ) : (
                  <Bell className="w-7 h-7 text-gray-300" />
                )}
              </div>
              <p className="text-[16px] font-bold text-gray-800">All clear</p>
              <p className="text-[13px] text-gray-400 text-center mt-1.5 max-w-xs leading-snug">
                Nearby incidents, live location, and check-in reminders will show up here.
              </p>
            </div>
          </div>
        ) : (
          <div className="px-4 pt-4 space-y-5">
            {GROUP_ORDER.filter((group) => groupedNotifications[group]?.length).map((group) => {
              const items = groupedNotifications[group];
              return (
                <section key={group}>
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">
                    {group}
                  </p>
                  <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100">
                    {items.map((notification) => (
                      <NotificationCard
                        key={notification._id}
                        notification={notification}
                        grouped
                        selectable={isSelectMode}
                        selected={selected.includes(notification._id)}
                        onOpen={openNotification}
                        onSelect={toggleSelected}
                      />
                    ))}
                  </div>
                </section>
              );
            })}

            {hasMore && (
              <div className="flex justify-center pt-1 pb-2">
                <button
                  onClick={() => fetchNotifications(page + 1)}
                  disabled={loadingMore}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-gray-200 text-[13px] font-semibold text-gray-600 hover:bg-gray-50 active:scale-[0.97] transition-all disabled:opacity-50"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading…
                    </>
                  ) : (
                    'Load more'
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {isSelectMode && hasSelection && (
        <div className="flex-shrink-0 bg-white/95 backdrop-blur-sm border-t border-gray-100 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <button
              onClick={markSelectedRead}
              className="flex-1 h-11 rounded-2xl bg-cyan-50 text-cyan-700 text-[13px] font-bold flex items-center justify-center gap-1.5 active:bg-cyan-100"
            >
              <CheckCheck className="w-4 h-4" />
              Mark read
            </button>
            <button
              onClick={deleteSelected}
              className="flex-1 h-11 rounded-2xl bg-red-50 text-red-600 text-[13px] font-bold flex items-center justify-center gap-1.5 active:bg-red-100"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Notifications;
