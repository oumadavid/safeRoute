import { Check, Circle, ExternalLink, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatNotificationTime, getNotificationMeta } from '@/lib/notificationPresentation';
import type { AppNotification } from '@/types/notifications';

type NotificationCardProps = {
  notification: AppNotification;
  compact?: boolean;
  onOpen: (notification: AppNotification) => void;
  onToggleRead?: (notification: AppNotification) => void;
  onDelete?: (notification: AppNotification) => void;
};

const NotificationCard = ({
  notification,
  compact = false,
  onOpen,
  onToggleRead,
  onDelete,
}: NotificationCardProps) => {
  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;

  return (
    <article
      className={cn(
        'group relative overflow-hidden rounded-lg border bg-white transition-all duration-200 dark:bg-card',
        'hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md dark:hover:border-blue-900',
        notification.isRead
          ? 'border-gray-200 shadow-sm dark:border-gray-800'
          : 'border-blue-200 shadow-sm ring-1 ring-blue-100 dark:border-blue-900 dark:ring-blue-950'
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(notification)}
        className="block w-full p-4 text-left"
      >
        <div className="flex gap-3">
          <div className={cn('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border', meta.accent)}>
            <Icon className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  {!notification.isRead && (
                    <span className={cn('h-2 w-2 rounded-full', meta.dot)} aria-label="Unread" />
                  )}
                  <h3 className={cn('truncate font-semibold text-gray-900 dark:text-gray-50', compact ? 'text-sm' : 'text-base')}>
                    {notification.title}
                  </h3>
                </div>
                <p className={cn('text-gray-600 dark:text-gray-300', compact ? 'line-clamp-2 text-xs' : 'text-sm')}>
                  {notification.message}
                </p>
              </div>
              <ExternalLink className="mt-1 h-4 w-4 flex-shrink-0 text-gray-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-gray-600" />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className={cn('rounded-full border px-2 py-0.5 font-medium', meta.accent)}>
                {meta.label}
              </span>
              <span className="text-gray-500 dark:text-gray-400">
                {formatNotificationTime(notification.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </button>

      {(onToggleRead || onDelete) && (
        <div className="flex items-center justify-end gap-1 border-t border-gray-100 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-gray-900/40">
          {onToggleRead && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onToggleRead(notification)}
              className="h-8 px-2 text-xs"
            >
              {notification.isRead ? (
                <>
                  <Circle className="mr-1 h-3.5 w-3.5" />
                  Mark unread
                </>
              ) : (
                <>
                  <Check className="mr-1 h-3.5 w-3.5" />
                  Mark read
                </>
              )}
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onDelete(notification)}
              className="h-8 px-2 text-xs text-red-600 hover:text-red-700"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      )}
    </article>
  );
};

export default NotificationCard;
