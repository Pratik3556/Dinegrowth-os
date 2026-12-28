export default function AgencyLoading() {
  return (
    <div className="grid w-full min-w-0 animate-pulse gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="grid gap-1.5">
          <div className="h-5 w-36 rounded-md bg-line/70" />
          <div className="h-3.5 w-64 max-w-full rounded bg-line/50" />
        </div>
        <div className="h-8 w-28 rounded-lg bg-line/60" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-line bg-white p-4">
            <div className="h-2.5 w-16 rounded bg-line/60" />
            <div className="mt-3 h-5 w-20 rounded bg-line/70" />
          </div>
        ))}
      </div>
      <div className="h-72 rounded-xl border border-line bg-white p-4">
        <div className="grid gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-8 w-full rounded bg-paper" />
          ))}
        </div>
      </div>
    </div>
  )
}
