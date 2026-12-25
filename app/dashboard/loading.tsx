export default function DashboardLoading() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <div className="dg-skeleton h-4 w-44 rounded-full" />
          <div className="dg-skeleton h-9 w-72 max-w-full" />
          <div className="dg-skeleton h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <div className="dg-skeleton h-9 w-32 rounded-full" />
          <div className="dg-skeleton h-9 w-24 rounded-full" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="dg-skeleton h-56 rounded-[19px] lg:col-span-7" />
        <div className="dg-skeleton h-56 rounded-[19px] lg:col-span-5" />
        <div className="dg-skeleton h-52 rounded-[19px] lg:col-span-5" />
        <div className="dg-skeleton h-52 rounded-[19px] lg:col-span-4" />
        <div className="dg-skeleton h-52 rounded-[19px] lg:col-span-3" />
      </div>
    </div>
  )
}
