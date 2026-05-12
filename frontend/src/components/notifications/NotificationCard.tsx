import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatNotificationTime, getNotificationMeta } from '@/lib/notificationPresentation';
import type { AppNotification } from '@/types/notifications';

type NotificationCardProps = {
  notification: AppNotification;
  compact?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onOpen: (notification: AppNotification) => void;
  onSelect?: (notification: AppNotification) => void;
  onToggleRead?: (notification: AppNotification) => void;
  onDelete?: (notification: AppNotification) => void;
};

const NotificationCard = ({
  notification,
  compact = false,
  selectable = false,
  selected = false,
  onOpen,
  onSelect,
  onToggleRead,
  onDelete,
}: NotificationCardProps) => {
  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;

  return (
    <article
      className={cn(
        'group relative overflow-hidden rounded-lg border bg-white transition-all duration-200 dark:bg-card',
        selectable && selected && 'border-blue-500 ring-2 ring-blue-200 dark:border-blue-400 dark:ring-blue-950',
        'hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md dark:hover:border-blue-900',
        notification.isRead
          ? 'border-gray-200 shadow-sm dark:border-gray-800'
          : 'border-blue-200 shadow-sm ring-1 ring-blue-100 dark:border-blue-900 dark:ring-blue-950'
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (selectable && onSelect) {
            onSelect(notification);
            return;
          }
          onOpen(notification);
        }}
      className={cn(
          'block w-full text-left',
          compact ? 'p-2.5 sm:p-3' : 'p-4',
          selectable ? 'pr-3' : ''
        )}
      >
        <div className="flex gap-2.5 sm:gap-3">
          {selectable && (
            <div className="pt-0.5">
              <div
                className={cn(
                  'flex h-4.5 w-4.5 items-center justify-center rounded-full border',
                  selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white dark:border-gray-700 dark:bg-card'
                )}
              >
                {selected && <Check className="h-3 w-3" />}
              </div>
            </div>
          )}

          <div className={cn('flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border sm:h-9 sm:w-9', meta.accent)}>
            <Icon className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  {!notification.isRead && (
                    <span className={cn('h-2 w-2 rounded-full', meta.dot)} aria-label="Unread" />
                  )}
                  <h3 className={cn('truncate font-semibold text-gray-900 dark:text-gray-50', compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base')}>
                    {notification.title}
                  </h3>
                </div>
                <p className={cn('text-gray-600 dark:text-gray-300', compact ? 'line-clamp-2 text-[11px] leading-4 sm:text-xs' : 'line-clamp-2 text-xs sm:text-sm')}>
                  {notification.message}
                </p>
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] sm:text-xs">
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
    </article>
  );
};

export default NotificationCard;
