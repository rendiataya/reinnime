/** Player-shaped skeleton shown instantly when navigating to an episode. */
export default function WatchLoading() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-5">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
        <div className="absolute inset-0 grid place-items-center">
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-brand-500" />
        </div>
      </div>
      <div className="flex gap-2">
        <div className="surface-2 h-9 w-36 rounded-full" />
        <div className="surface-2 h-9 w-40 rounded-full" />
      </div>
      <div className="surface-2 h-7 w-2/3 rounded-lg" />
      <div className="flex gap-2">
        <div className="surface-2 h-9 w-32 rounded-full" />
        <div className="surface-2 h-9 w-24 rounded-full" />
        <div className="surface-2 h-9 w-28 rounded-full" />
      </div>
      <div className="surface-2 h-40 rounded-2xl" />
    </div>
  );
}
