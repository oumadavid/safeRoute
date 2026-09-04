import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatNotificationTime, getNotificationMeta } from '@/lib/notificationPresentation';
import type { AppNotification } from '@/types/notifications';

type NotificationCardProps = {
  notification: AppNotification;
  grouped?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onOpen: (notification: AppNotification) => void;
  onSelect?: (notification: AppNotification) => void;
};

const NotificationCard = ({
  notification,
  grouped = false,
  selectable = false,
  selected = false,
  onOpen,
  onSelect,
}: NotificationCardProps) => {
  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;
  const unread = !notification.isRead;

  return (
    <article
      className={cn(
        'relative bg-white',
        grouped
          ? cn(selected && 'bg-cyan-50', unread && !selected && 'bg-cyan-50/50')
          : cn(
              'rounded-2xl shadow-sm',
              selected && 'ring-2 ring-cyan-200',
              unread ? 'ring-1 ring-cyan-100' : ''
            )
      )}
    >
      {unread && grouped && (
        <span className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-cyan-500" aria-hidden />
      )}
      <button
        type="button"
        onClick={() => {
          if (selectable && onSelect) {
            onSelect(notification);
            return;
          }
          onOpen(notification);
        }}
        className="flex w-full items-start gap-3 px-4 py-3.5 text-left active:bg-gray-50"
      >
        {selectable && (
          <div
            className={cn(
              'mt-2 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border',
              selected ? 'border-cyan-500 bg-cyan-500 text-white' : 'border-gray-300 bg-white'
            )}
          >
            {selected && <Check className="h-3 w-3" />}
          </div>
        )}

        <div className={cn('mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border', meta.accent)}>
          <Icon className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className={cn('truncate text-[14px] leading-tight text-gray-900', unread ? 'font-bold' : 'font-semibold')}>
              {notification.title}
            </h3>
            <span className="flex-shrink-0 text-[11px] font-medium text-gray-400">
              {formatNotificationTime(notification.createdAt)}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-gray-400">
            {notification.message}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-gray-400">{meta.label}</p>
        </div>
      </button>
    </article>
  );
};

export default NotificationCard;
