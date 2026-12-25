/** Isotipo: barras que decrecen como los primeros dígitos de unos montos naturales. */
export function Marca() {
  return (
    <span className="inline-flex items-center gap-2.5 text-tinta">
      <svg className="h-5 w-6 shrink-0 fill-petroleo" viewBox="0 0 22 18" aria-hidden="true">
        <rect x="0" y="0" width="4" height="18" rx="1" />
        <rect x="6" y="7" width="4" height="11" rx="1" />
        <rect x="12" y="10" width="4" height="8" rx="1" />
        <rect x="18" y="12" width="4" height="6" rx="1" />
      </svg>
      <span className="titulo text-xl leading-none">Auditoría</span>
    </span>
  )
}
