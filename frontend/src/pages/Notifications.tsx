import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCheck, RefreshCw, SquareCheckBig } from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import NotificationCard from '@/components/notifications/NotificationCard';
import NotificationSkeleton from '@/components/notifications/NotificationSkeleton';
import { EmptyNotificationIcon, groupNotifications } from '@/lib/notificationPresentation';
import { getNotificationTarget } from '@/lib/notificationRouting';
import { notificationService } from '@/lib/notificationService';
import socketService from '@/lib/socket';
import { getCurrentUserId } from '@/lib/auth';
import type { AppNotification } from '@/types/notifications';

const PAGE_SIZE = 20;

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
    () => notifications.filter((notification) => !notification.isRead).length,
    [notifications]
  );
  const groupedNotifications = useMemo(() => groupNotifications(notifications), [notifications]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userId = getCurrentUserId();

    fetchNotifications(1, true);

    if (!token || !userId) return;

    const socket = socketService.connect(token, userId);

    socket.on('new-notification', (notificationData: Partial<AppNotification>) => {
      const notification = notificationService.normalize(notificationData);
      setNotifications((prev) => {
        if (prev.some((item) => item._id === notification._id)) return prev;
        return [notification, ...prev];
      });
    });

    socket.on('notification-deleted', (data: { notificationId: string }) => {
      setNotifications((prev) => prev.filter((notification) => notification._id !== data.notificationId));
    });

    return () => {
      socket.off('new-notification');
      socket.off('notification-deleted');
    };
  }, []);

  const fetchNotifications = async (nextPage = 1, replace = false) => {
    try {
      if (replace) setLoading(true);
      else setLoadingMore(true);

      const res = await notificationService.list(nextPage, PAGE_SIZE);
      setNotifications((prev) => {
        const merged = replace ? res.data : [...prev, ...res.data];
        return Array.from(new Map(merged.map((item) => [item._id, item])).values());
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
        prev.map((item) => (item._id === notification._id ? { ...item, isRead: true } : item))
      );
      notificationService.markRead(notification._id).catch((error) => {
        console.error('Failed to mark notification as read:', error);
        setNotifications((prev) =>
          prev.map((item) => (item._id === notification._id ? { ...item, isRead: false } : item))
        );
      });
    }

    navigate(getNotificationTarget(notification));
  };

  const toggleSelected = (notification: AppNotification) => {
    setSelected((prev) =>
      prev.includes(notification._id)
        ? prev.filter((id) => id !== notification._id)
        : [...prev, notification._id]
    );
  };

  const selectedNotifications = useMemo(
    () => notifications.filter((notification) => selected.includes(notification._id)),
    [notifications, selected]
  );

  const applyOptimisticUpdate = (updater: (items: AppNotification[]) => AppNotification[]) => {
    setNotifications((prev) => updater(prev));
  };

  const markSelectedRead = (asRead: boolean) => {
    if (selected.length === 0) return;

    const previous = notifications;
    applyOptimisticUpdate((items) =>
      items.map((item) =>
        selected.includes(item._id) ? { ...item, isRead: asRead } : item
      )
    );

    Promise.all(
      selected.map((id) =>
        asRead ? notificationService.markRead(id) : notificationService.markUnread(id)
      )
    ).catch((error) => {
      console.error('Failed to update read state:', error);
      setNotifications(previous);
    });
  };

  const deleteSelected = () => {
    if (selected.length === 0) return;

    const previous = notifications;
    setNotifications((prev) => prev.filter((item) => !selected.includes(item._id)));

    Promise.all(selected.map((id) => notificationService.delete(id))).catch((error) => {
      console.error('Failed to delete notifications:', error);
      setNotifications(previous);
    });

    setSelected([]);
    setIsSelectMode(false);
  };

  const markAllAsRead = async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((notification) => ({ ...notification, isRead: true })));

    try {
      await notificationService.markAllRead();
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
      setNotifications(previous);
    }
  };

  const EmptyIcon = EmptyNotificationIcon;
  const hasSelection = selectedNotifications.length > 0;

  return (
    <div className="min-h-screen bg-gray-50 pb-24 dark:bg-background">
      <div className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-gray-800 dark:bg-card/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-800">
              <ArrowLeft className="h-6 w-6 text-gray-600 dark:text-gray-300" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900 dark:text-gray-50">Notifications</h1>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {isSelectMode
                  ? `${selected.length} selected`
                  : unreadCount > 0
                    ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`
                    : 'All caught up'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => fetchNotifications(1, true)}>
              <RefreshCw className="mr-1 h-4 w-4" />
              Refresh
            </Button>
            <Button size="sm" onClick={markAllAsRead} disabled={unreadCount === 0 || isSelectMode}>
              <CheckCheck className="mr-1 h-4 w-4" />
              Mark all read
            </Button>
            {isSelectMode ? (
              <Button variant="outline" size="sm" onClick={() => { setIsSelectMode(false); setSelected([]); }}>
                Cancel
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setIsSelectMode(true)} disabled={notifications.length === 0}>
                <SquareCheckBig className="mr-1 h-4 w-4" />
                Select
              </Button>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <NotificationSkeleton key={index} />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center shadow-sm dark:border-gray-800 dark:bg-card">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/30">
              <EmptyIcon className="h-7 w-7 text-blue-600 dark:text-blue-300" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">No notifications</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500 dark:text-gray-400">
              Safety alerts, check-in reminders, and system updates will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start">
            <aside className="hidden xl:block xl:sticky xl:top-24">
              <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-card">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Overview
                </h2>
                <div className="mt-4 space-y-3">
                  <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Total
                    </p>
                    <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {notifications.length}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Unread
                    </p>
                    <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {unreadCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Mode
                    </p>
                    <p className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-50">
                      {isSelectMode ? 'Select mode active' : 'Browse mode'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid gap-2">
                  <Button variant="outline" size="sm" onClick={() => fetchNotifications(1, true)}>
                    <RefreshCw className="mr-1 h-4 w-4" />
                    Refresh list
                  </Button>
                  <Button size="sm" onClick={markAllAsRead} disabled={unreadCount === 0 || isSelectMode}>
                    <CheckCheck className="mr-1 h-4 w-4" />
                    Mark all read
                  </Button>
                  {isSelectMode ? (
                    <Button variant="outline" size="sm" onClick={() => { setIsSelectMode(false); setSelected([]); }}>
                      Cancel selection
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setIsSelectMode(true)} disabled={notifications.length === 0}>
                      <SquareCheckBig className="mr-1 h-4 w-4" />
                      Select items
                    </Button>
                  )}
                </div>
              </div>
            </aside>

            <div className="space-y-6">
              {Object.entries(groupedNotifications).map(([group, items]) => (
                <section key={group} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {group}
                    </h2>
                    <div className="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
                  </div>
                  <div className="grid gap-2 sm:gap-3 xl:grid-cols-2">
                    {items.map((notification) => (
                      <NotificationCard
                        key={notification._id}
                        notification={notification}
                        compact
                        selectable={isSelectMode}
                        selected={selected.includes(notification._id)}
                        onOpen={openNotification}
                        onSelect={toggleSelected}
                      />
                    ))}
                  </div>
                </section>
              ))}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button variant="outline" onClick={() => fetchNotifications(page + 1)} disabled={loadingMore}>
                    {loadingMore ? 'Loading...' : 'Load more'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {hasSelection && isSelectMode && (
        <div className="fixed inset-x-0 bottom-20 z-30 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur dark:border-gray-800 dark:bg-card/95">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-gray-600 dark:text-gray-300">
              {selected.length} selected
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => markSelectedRead(true)}>
                Mark read
              </Button>
              <Button variant="outline" size="sm" onClick={() => markSelectedRead(false)}>
                Mark unread
              </Button>
              <Button variant="destructive" size="sm" onClick={deleteSelected}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation />
    </div>
  );
};

export default Notifications;
