// Shimmering placeholder blocks shown while data loads.

export function Skel({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={`shp-skel ${/\brounded-/.test(className) ? '' : 'rounded-lg '}${className}`} style={style} />
}

// Staff dashboard: hero, three stat cards, the "On a pass" board.
export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-4xl" aria-busy="true" aria-label="Loading dashboard">
      <div className="shp-card mb-5 flex items-center gap-6 p-6">
        <div className="flex-1 space-y-3">
          <Skel className="h-6 w-28 rounded-full" />
          <Skel className="h-8 w-3/4" />
          <Skel className="h-4 w-1/2" />
          <div className="flex gap-2.5 pt-2"><Skel className="h-10 w-32 rounded-xl" /><Skel className="h-10 w-28 rounded-xl" /></div>
        </div>
        <Skel className="h-[120px] w-[120px] shrink-0 rounded-full" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`shp-card flex items-center gap-3 p-4 ${i === 2 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <Skel className="h-10 w-10 rounded-xl" />
            <div className="flex-1 space-y-2"><Skel className="h-3 w-16" /><Skel className="h-6 w-10" /></div>
          </div>
        ))}
      </div>
      <div className="shp-card space-y-3 p-5">
        <Skel className="h-5 w-32" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 px-2.5 py-1.5">
            <Skel className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2"><Skel className="h-4 w-40" /><Skel className="h-3 w-24" /></div>
            <Skel className="h-7 w-12 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

// Reports: chart cards + the teacher table.
export function ReportsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading reports">
      <div className="shp-card mb-4 p-5">
        <Skel className="h-4 w-48" />
        <div className="mt-5 flex h-40 items-end gap-2">
          {[40, 65, 90, 55, 70, 100, 60, 45, 30, 20].map((h, i) => <Skel key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />)}
        </div>
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="shp-card space-y-3 p-5">
            <Skel className="h-4 w-40" />
            {[90, 70, 55, 35].map((w, j) => <Skel key={j} className="h-3 rounded-full" style={{ width: `${w}%` }} />)}
          </div>
        ))}
      </div>
      <div className="shp-card space-y-3 p-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4"><Skel className="h-4 flex-[2]" /><Skel className="h-4 flex-1" /><Skel className="h-4 flex-1" /><Skel className="h-4 flex-1" /><Skel className="h-4 flex-1" /></div>
        ))}
      </div>
    </div>
  )
}
