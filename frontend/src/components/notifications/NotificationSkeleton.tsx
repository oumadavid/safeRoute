const NotificationSkeleton = () => (
  <div className="flex items-start gap-3 bg-white px-4 py-3.5">
    <div className="mt-0.5 h-9 w-9 flex-shrink-0 animate-pulse rounded-xl bg-gray-200" />
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex justify-between gap-3">
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-gray-200" />
        <div className="h-3 w-10 animate-pulse rounded bg-gray-100" />
      </div>
      <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
      <div className="h-3 w-16 animate-pulse rounded bg-gray-100" />
    </div>
  </div>
);

export default NotificationSkeleton;
