export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl animate-pulse space-y-4 p-8" role="status" aria-label="Loading">
      <div className="h-8 w-56 rounded-lg bg-line" />
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-12 rounded-lg bg-line/60" />)}
    </div>
  );
}
