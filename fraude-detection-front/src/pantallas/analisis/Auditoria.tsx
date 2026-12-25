import { useCallback, useEffect, useState } from 'react'

import { api, ErrorApi, normalizarError, type EventoAuditoria, type Severidad } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { Opciones } from '../../componentes/Campos'
import { SEVERIDAD, tipoEvento } from '../../utilidades/etiquetas'
import { fechaHora } from '../../utilidades/formato'

const POR_PAGINA = 50

const ESTILO_SEVERIDAD: Record<Exclude<Severidad, 'info'>, string> = {
  advertencia: 'bg-riesgo-medio/12 text-riesgo-medio',
  critica: 'bg-riesgo-critico text-hoja',
}

/** Registro de seguridad para administradores: quién hizo qué, desde dónde y qué generó alertas. */
export function Auditoria() {
  const [filtro, setFiltro] = useState<'todo' | 'alertas'>('todo')

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="titulo text-3xl sm:text-4xl">Seguridad</h1>
        <Opciones
          leyenda="Eventos que se muestran"
          valor={filtro}
          onCambio={setFiltro}
          opciones={[
            { valor: 'todo', texto: 'Todo' },
            { valor: 'alertas', texto: 'Solo alertas' },
          ]}
        />
      </div>
      <p className="mt-2 max-w-2xl text-tinta-media">
        Quién entró, qué hizo y desde dónde. Este registro es permanente: nadie puede modificarlo ni borrarlo.
      </p>
      {/* La clave reinicia la lista (y su paginación) al cambiar el filtro. */}
      <ListaEventos key={filtro} soloAlertas={filtro === 'alertas'} />
    </section>
  )
}

function ListaEventos({ soloAlertas }: { soloAlertas: boolean }) {
  const [eventos, setEventos] = useState<EventoAuditoria[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<ErrorApi | null>(null)

  // La primera página reemplaza (si el efecto se repite, no duplica); las siguientes se agregan.
  const recibir = useCallback((pagina: EventoAuditoria[], agregar: boolean) => {
    setEventos((previos) => (agregar ? [...(previos ?? []), ...pagina] : pagina))
    setHayMas(pagina.length === POR_PAGINA)
  }, [])

  useEffect(() => {
    const control = new AbortController()
    api.auditoria
      .listar({ soloAlertas, limite: POR_PAGINA }, control.signal)
      .then((pagina) => recibir(pagina, false))
      .catch((e: unknown) => {
        const causa = normalizarError(e)
        if (causa.tipo !== 'cancelada') setError(causa)
      })
    return () => control.abort()
  }, [soloAlertas, recibir])

  async function cargarMas() {
    setCargando(true)
    setError(null)
    try {
      const desplazamiento = eventos?.length ?? 0
      recibir(await api.auditoria.listar({ soloAlertas, limite: POR_PAGINA, desplazamiento }), true)
    } catch (e) {
      setError(normalizarError(e))
    } finally {
      setCargando(false)
    }
  }

  return (
    <>
      {error && (
        <div className="mt-6">
          <Aviso titulo="No se pudo cargar el registro">{error.message}</Aviso>
        </div>
      )}

      {eventos === null ? (
        !error && (
          <ul className="hoja mt-6 grid gap-px overflow-hidden" aria-busy="true" aria-label="Cargando eventos">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="h-19 animate-pulse bg-papel-hondo/60" />
            ))}
          </ul>
        )
      ) : eventos.length === 0 ? (
        <div className="hoja mt-6 px-6 py-12 text-center">
          <h2 className="titulo text-xl">{soloAlertas ? 'No hay alertas' : 'Todavía no hay eventos'}</h2>
          {soloAlertas && (
            <p className="mt-2 text-tinta-media">Aquí aparecerán los accesos bloqueados y otros intentos sospechosos.</p>
          )}
        </div>
      ) : (
        <ul className="hoja mt-6 divide-y divide-linea">
          {eventos.map((evento) => (
            <FilaEvento key={evento.id} evento={evento} />
          ))}
        </ul>
      )}

      {hayMas && (
        <button type="button" onClick={() => void cargarMas()} disabled={cargando} className="boton-secundario mt-5">
          {cargando ? 'Cargando…' : 'Cargar más'}
        </button>
      )}
    </>
  )
}

const nombreDetalle = (clave: string) =>
  clave.replace('analisis', 'análisis').replace(/_id$/, ' n.º').replaceAll('_', ' ')

function valorDetalle(valor: unknown): string {
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no'
  return typeof valor === 'object' ? JSON.stringify(valor) : String(valor)
}

function FilaEvento({ evento }: { evento: EventoAuditoria }) {
  const detalle = Object.entries(evento.detalle)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-1 px-4 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto_11.5rem]">
      <div className="min-w-0">
        <p className="font-medium">{tipoEvento(evento.tipo)}</p>
        <p className="text-sm text-tinta-suave">
          {evento.nombre_usuario ?? 'Sin identificar'}
          {evento.ip && <span className="cifra"> desde {evento.ip}</span>}
        </p>
      </div>
      {/* Lo rutinario no se etiqueta: así las alertas saltan a la vista. */}
      <span className="justify-self-end">
        {evento.severidad !== 'info' && (
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${ESTILO_SEVERIDAD[evento.severidad]}`}>
            {SEVERIDAD[evento.severidad]}
          </span>
        )}
      </span>
      <span className="cifra col-span-2 text-sm text-tinta-suave md:col-span-1 md:pt-0.5 md:text-right">
        {fechaHora(evento.momento)}
      </span>
      {detalle.length > 0 && (
        <dl className="col-span-full flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {detalle.map(([clave, valor]) => (
            <div key={clave} className="flex gap-1">
              <dt className="text-tinta-suave">{nombreDetalle(clave)}:</dt>
              <dd className="cifra break-all">{valorDetalle(valor)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}
