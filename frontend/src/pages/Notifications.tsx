import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCheck,
  RefreshCw,
  SquareCheckBig,
  Bell,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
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
  const [notifications,  setNotifications]  = useState<AppNotification[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [loadingMore,    setLoadingMore]    = useState(false);
  const [refreshing,     setRefreshing]     = useState(false);
  const [page,           setPage]           = useState(1);
  const [hasMore,        setHasMore]        = useState(false);
  const [isSelectMode,   setIsSelectMode]   = useState(false);
  const [selected,       setSelected]       = useState<string[]>([]);

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.isRead).length,
    [notifications]
  );

  const groupedNotifications = useMemo(
    () => groupNotifications(notifications),
    [notifications]
  );

  // ── Socket + initial fetch ────────────────────────────────────────────────
  useEffect(() => {
    const token  = localStorage.getItem('token');
    const userId = getCurrentUserId();

    fetchNotifications(1, true);

    if (!token || !userId) return;

    const socket = socketService.connect(token, userId);

    socket.on('new-notification', (data: Partial<AppNotification>) => {
      const notification = notificationService.normalize(data);
      setNotifications(prev => {
        if (prev.some(n => n._id === notification._id)) return prev;
        return [notification, ...prev];
      });
    });

    socket.on('notification-deleted', (data: { notificationId: string }) => {
      setNotifications(prev => prev.filter(n => n._id !== data.notificationId));
    });

    return () => {
      socket.off('new-notification');
      socket.off('notification-deleted');
    };
  }, []);

  // ── Data fetching ─────────────────────────────────────────────────────────
  const fetchNotifications = async (nextPage = 1, replace = false) => {
    try {
      if (replace) setLoading(true); else setLoadingMore(true);
      const res = await notificationService.list(nextPage, PAGE_SIZE);
      setNotifications(prev => {
        const merged = replace ? res.data : [...prev, ...res.data];
        return Array.from(new Map(merged.map(n => [n._id, n])).values());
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

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications(1, true);
    setRefreshing(false);
  };

  // ── Open ──────────────────────────────────────────────────────────────────
  const openNotification = async (notification: AppNotification) => {
    if (!notification.isRead) {
      setNotifications(prev => prev.map(n => n._id === notification._id ? { ...n, isRead: true } : n));
      notificationService.markRead(notification._id).catch(() => {
        setNotifications(prev => prev.map(n => n._id === notification._id ? { ...n, isRead: false } : n));
      });
    }
    navigate(getNotificationTarget(notification));
  };

  // ── Select mode ───────────────────────────────────────────────────────────
  const toggleSelected = (notification: AppNotification) =>
    setSelected(prev =>
      prev.includes(notification._id)
        ? prev.filter(id => id !== notification._id)
        : [...prev, notification._id]
    );

  const exitSelectMode = () => { setIsSelectMode(false); setSelected([]); };

  const markSelectedRead = (asRead: boolean) => {
    if (selected.length === 0) return;
    const previous = notifications;
    setNotifications(prev => prev.map(n => selected.includes(n._id) ? { ...n, isRead: asRead } : n));
    Promise.all(
      selected.map(id => asRead ? notificationService.markRead(id) : notificationService.markUnread(id))
    ).catch(() => setNotifications(previous));
  };

  const deleteSelected = () => {
    if (selected.length === 0) return;
    const previous = notifications;
    setNotifications(prev => prev.filter(n => !selected.includes(n._id)));
    Promise.all(selected.map(id => notificationService.delete(id))).catch(() => setNotifications(previous));
    exitSelectMode();
  };

  const markAllAsRead = async () => {
    const previous = notifications;
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    try {
      await notificationService.markAllRead();
    } catch {
      setNotifications(previous);
    }
  };

  const hasSelection = selected.length > 0;
  const EmptyIcon = EmptyNotificationIcon;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3 sticky top-0 z-30">
        {isSelectMode ? (
          /* Select mode header */
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={exitSelectMode}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
              <p className="text-[15px] font-bold text-gray-900">
                {selected.length > 0 ? `${selected.length} selected` : 'Select items'}
              </p>
            </div>
            {hasSelection && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => markSelectedRead(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-50 text-cyan-700 text-[12px] font-semibold hover:bg-cyan-100 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Read
                </button>
                <button
                  onClick={deleteSelected}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-[12px] font-semibold hover:bg-red-100 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Normal header */
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link to="/dashboard">
                <button className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors">
                  <ArrowLeft className="w-5 h-5 text-gray-600" />
                </button>
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[15px] font-bold text-gray-900 leading-tight">Notifications</p>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold bg-red-500 text-white px-1.5 py-0.5 rounded-full leading-none">
                      {unreadCount}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 leading-none mt-0.5">
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Refresh */}
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors disabled:opacity-50"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 text-gray-500 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

              {/* Mark all read */}
              <button
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors disabled:opacity-40"
                title="Mark all read"
              >
                <CheckCheck className="w-4 h-4 text-gray-500" />
              </button>

              {/* Select */}
              <button
                onClick={() => setIsSelectMode(true)}
                disabled={notifications.length === 0}
                className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors disabled:opacity-40"
                title="Select"
              >
                <SquareCheckBig className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto pb-24">

        {loading ? (
          /* Skeleton */
          <div className="px-4 pt-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <NotificationSkeleton key={i} />
            ))}
          </div>

        ) : notifications.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center px-6 pt-20 pb-10">
            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              {EmptyIcon
                ? <EmptyIcon className="w-8 h-8 text-gray-300" />
                : <Bell className="w-8 h-8 text-gray-300" />}
            </div>
            <p className="text-[16px] font-bold text-gray-700">No notifications</p>
            <p className="text-[13px] text-gray-400 text-center mt-1.5 max-w-xs leading-snug">
              Safety alerts, check-in reminders, and updates will appear here.
            </p>
            <button
              onClick={handleRefresh}
              className="mt-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-[13px] font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>

        ) : (
          /* Grouped list */
          <div className="px-4 pt-4 space-y-5">
            {Object.entries(groupedNotifications).map(([group, items]) => (
              <section key={group}>
                {/* Group label */}
                <div className="flex items-center gap-3 mb-2.5">
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest flex-shrink-0">
                    {group}
                  </p>
                  <div className="h-px flex-1 bg-gray-100" />
                  <span className="text-[10px] font-semibold text-gray-300 flex-shrink-0">
                    {items.length}
                  </span>
                </div>

                {/* Cards */}
                <div className="space-y-2">
                  {items.map(notification => (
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

            {/* Load more */}
            {hasMore && (
              <div className="flex justify-center pt-1 pb-2">
                <button
                  onClick={() => fetchNotifications(page + 1)}
                  disabled={loadingMore}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-gray-200 text-[13px] font-semibold text-gray-600 hover:bg-gray-50 active:scale-[0.97] transition-all disabled:opacity-50"
                >
                  {loadingMore
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Loading…</>
                    : 'Load more'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Select-mode action bar ── */}
      {hasSelection && isSelectMode && (
        <div className="fixed inset-x-0 bottom-[60px] z-40 bg-white/95 backdrop-blur-sm border-t border-gray-100 px-4 py-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold text-gray-600">
              {selected.length} selected
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => markSelectedRead(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-50 text-cyan-700 text-[12px] font-bold hover:bg-cyan-100 active:scale-[0.97] transition-all"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark read
              </button>
              <button
                onClick={() => markSelectedRead(false)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 text-gray-600 text-[12px] font-bold hover:bg-gray-200 active:scale-[0.97] transition-all"
              >
                Mark unread
              </button>
              <button
                onClick={deleteSelected}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 text-red-600 text-[12px] font-bold hover:bg-red-100 active:scale-[0.97] transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation />
    </div>
  );
};

export default Notifications;
