const NotificationSkeleton = () => (
  <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-card">
    <div className="flex gap-3">
      <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
      <div className="flex-1 space-y-3">
        <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        <div className="h-3 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
      </div>
    </div>
  </div>
);

export default NotificationSkeleton;
