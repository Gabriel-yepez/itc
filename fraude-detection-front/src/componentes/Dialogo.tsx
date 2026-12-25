import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  titulo: string
  explicacion?: ReactNode
  /** Sin él no se puede cerrar: hay algo que el usuario perdería (p. ej. códigos que no se repiten). */
  onCerrar?: () => void
  children: ReactNode
}

/** Ventana modal nativa: el navegador atrapa el foco, lo devuelve al cerrar y bloquea el fondo. */
export function Dialogo({ titulo, explicacion, onCerrar, children }: Props) {
  const id = useId()
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const elemento = dialogo.current
    elemento?.showModal()
    return () => elemento?.close()
  }, [])

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={id}
      onCancel={(e) => {
        // Lo cierra quien lo muestra, al dejar de montarlo.
        e.preventDefault()
        onCerrar?.()
      }}
      // El navegador puede ignorar lo anterior si se insiste con Escape: se vuelve a abrir.
      onClose={(e) => {
        if (onCerrar) onCerrar()
        else if (e.currentTarget.isConnected) e.currentTarget.showModal()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto rounded-xl border border-linea bg-hoja p-5 text-tinta backdrop:bg-tinta/45 sm:p-8"
    >
      <h2 id={id} className="titulo pr-16 text-2xl leading-tight">
        {titulo}
      </h2>
      {explicacion && <div className="mt-2.5 text-tinta-media">{explicacion}</div>}
      {children}
      {/* Al final para que el foco inicial vaya al primer campo. */}
      {onCerrar && (
        <button type="button" onClick={onCerrar} className="enlace absolute top-3 right-3 min-h-11 px-2 text-sm sm:top-6 sm:right-6">
          Cancelar
        </button>
      )}
    </dialog>
  )
}
