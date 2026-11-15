export default function Loading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="surface-2 h-48 rounded-3xl md:h-72" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="surface-2 aspect-video rounded-xl" />
        ))}
      </div>
    </div>
  );
}
