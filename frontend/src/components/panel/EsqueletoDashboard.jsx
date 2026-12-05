/** Bloques grises mientras llega la primera respuesta de un dashboard. */
export default function EsqueletoDashboard() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse bg-negro-850" />)}</div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="h-80 animate-pulse bg-negro-850 xl:col-span-2" />
        <div className="h-80 animate-pulse bg-negro-850" />
      </div>
    </div>
  )
}
