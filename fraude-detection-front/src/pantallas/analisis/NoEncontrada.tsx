import { Link } from 'react-router'

import { RUTAS } from '../../rutas'

export function NoEncontrada() {
  return (
    <section>
      <h1 className="titulo text-3xl">Esta página no existe</h1>
      <p className="mt-3 max-w-xl text-tinta-media">Revise que el enlace esté completo o busque el análisis en el historial.</p>
      <Link to={RUTAS.analisis} className="boton-secundario mt-6">
        Ir al historial
      </Link>
    </section>
  )
}
