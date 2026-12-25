import { Marca } from '../componentes/Marca'

export function PantallaCarga() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-3" aria-busy="true">
      <Marca />
      <p className="text-sm text-tinta-suave">Verificando su sesión…</p>
    </main>
  )
}
