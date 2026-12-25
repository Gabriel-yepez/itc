import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'

import type { Analisis, PerfilDeteccion, PruebaBenford, ResultadoAnalisis } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { Opciones } from '../../componentes/Campos'
import { Desplegable } from '../../componentes/Desplegable'
import { GraficoDigitos } from '../../componentes/GraficoDigitos'
import { EscalaRiesgo, EtiquetaNivel } from '../../componentes/Nivel'
import { Roseta } from '../../componentes/Roseta'
import { RUTAS } from '../../rutas'
import { FONDO_NIVEL } from '../../utilidades/clasesNivel'
import { AGRUPACION, CANAL, CONFORMIDAD, PRUEBA, motivoExclusion } from '../../utilidades/etiquetas'
import { dictamen, resumenSenaladas, revisiones, type Guia, type Revision } from '../../utilidades/explicacion'
import { decimal, entero, fechaHora, monto, numeroExpediente, porcentaje, valorP } from '../../utilidades/formato'
import { OperacionesSenaladas } from './OperacionesSenaladas'

interface Props {
  analisis: Analisis
  perfiles: PerfilDeteccion[]
}

/** Resultado de un análisis: primero la respuesta, después los motivos y al final la estadística. */
export function Expediente({ analisis, perfiles }: Props) {
  const { resultado: r, parametros } = analisis
  const { titulo, detalle, concluyente } = dictamen(r, parametros.tamano_muestra_minimo)
  const senaladas = resumenSenaladas(r)
  const primerDigito = r.pruebas.find((p) => p.prueba === 'primer_digito' && p.muestra_suficiente)
  const perfil = perfiles.find((p) => p.id === analisis.perfil_id)
  const nombre = analisis.id !== null ? `Análisis ${numeroExpediente(analisis.id)}` : 'Análisis sin guardar'

  return (
    <article className="grid grid-cols-1 gap-8 sm:gap-10">
      <header>
        <Link to={RUTAS.analisis} className="enlace inline-flex min-h-11 items-center text-[0.95rem]">
          Volver al historial
        </Link>
        <h1 className="titulo mt-1 text-2xl leading-tight break-words sm:text-3xl">{analisis.descripcion || nombre}</h1>
        <p className="mt-1.5 text-tinta-suave">
          {analisis.descripcion && `${nombre}, `}
          {fechaHora(analisis.creado_en)}
          {perfil && `, perfil ${perfil.nombre}`}
        </p>
        {analisis.id === null && (
          <div className="mt-4">
            <Aviso tipo="info" titulo="Este resultado no está guardado">
              Se perderá al recargar o cerrar la página.
            </Aviso>
          </div>
        )}
      </header>

      <section
        className={`hoja grid items-center gap-x-10 gap-y-6 overflow-hidden p-5 sm:p-9 ${
          primerDigito ? 'md:grid-cols-[minmax(0,1fr)_17rem]' : ''
        }`}
        aria-label="Resultado"
      >
        <div className="min-w-0">
          <h2 className="titulo text-[1.75rem] leading-[1.12] sm:text-4xl">{titulo}</h2>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-tinta-media">{detalle}</p>
          {concluyente && (
            <div className="mt-7 max-w-xl">
              <EscalaRiesgo puntaje={r.puntaje} nivel={r.nivel_riesgo} cortes={parametros.cortes_nivel_riesgo} />
            </div>
          )}
          <Cobertura resultado={r} />
        </div>
        {primerDigito && (
          <figure className="mx-auto w-full max-w-[17rem]">
            <Roseta
              razones={primerDigito.frecuencias.map((f) => (f.esperada ? f.proporcion / f.esperada : 1))}
              descripcion="Figura de nueve pétalos, uno por cada primer dígito. Cuanto más irregular, menos naturales son los montos."
              className="w-full"
            />
            <figcaption className="text-center text-sm text-tinta-suave">
              Un pétalo por cada primer dígito. Si los montos son naturales, la figura es regular.
            </figcaption>
          </figure>
        )}
      </section>

      {r.advertencias.length > 0 && (
        <Aviso tipo="advertencia" titulo="Tenga en cuenta">
          <ul className="grid gap-1">
            {r.advertencias.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Aviso>
      )}

      <Bloque titulo="Qué revisamos">
        <ul className="hoja divide-y divide-linea">
          {revisiones(r).map((revision) => (
            <FilaRevision key={revision.clave} revision={revision} />
          ))}
        </ul>
      </Bloque>

      {senaladas && (
        <Bloque
          titulo="Operaciones para revisar"
          explicacion={
            r.operaciones_senaladas?.length
              ? `${senaladas} Estar en la lista no significa que una operación sea fraudulenta: es por dónde empezar.`
              : senaladas
          }
        >
          {r.operaciones_senaladas && r.operaciones_senaladas.length > 0 && (
            <OperacionesSenaladas operaciones={r.operaciones_senaladas} monedaBase={r.moneda_base} />
          )}
        </Bloque>
      )}

      {r.pruebas.length > 0 && <Digitos resultado={r} />}
      {/* Con un solo segmento sería repetir el resultado general. */}
      {r.grupos.length + r.grupos_omitidos_por_tamano > 1 && r.grupos.length > 0 && <Segmentos analisis={analisis} />}

      <section className="hoja px-5 py-2 sm:px-7">
        <Desplegable titulo="Detalle técnico" resumen="Estadísticos de cada prueba y parámetros usados">
          <DetalleTecnico analisis={analisis} />
        </Desplegable>
      </section>
    </article>
  )
}

function Bloque({ titulo, explicacion, children }: { titulo: string; explicacion?: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="titulo text-2xl">{titulo}</h2>
      {explicacion && <p className="mt-1.5 max-w-2xl text-tinta-media">{explicacion}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Sobre cuántas operaciones se calculó y por qué se dejaron otras fuera. */
function Cobertura({ resultado: r }: { resultado: ResultadoAnalisis }) {
  const excluidas = Object.entries(r.excluidas).filter(([, cantidad]) => cantidad > 0)
  return (
    <p className="cifra mt-6 text-[0.95rem] text-tinta-suave">
      {entero(r.total_analizadas)} operaciones analizadas
      {r.monto_minimo_observado !== null &&
        `, de ${monto(r.monto_minimo_observado, r.moneda_base)} a ${monto(r.monto_maximo_observado, r.moneda_base)}`}
      .
      {excluidas.length > 0 &&
        ` Fuera del análisis: ${excluidas.map(([motivo, n]) => `${entero(n)} ${motivoExclusion(motivo).toLowerCase()}`).join(', ')}.`}
    </p>
  )
}

const ESTADO: Record<Revision['estado'], { texto: string; circulo: string; trazo: string }> = {
  alerta: { texto: 'Revisar', circulo: 'bg-riesgo-critico', trazo: 'M8 4v5M8 11.8v.2' },
  normal: { texto: 'Normal', circulo: 'bg-riesgo-bajo', trazo: 'm4.5 8.3 2.4 2.4 4.6-5' },
  sin_datos: { texto: 'Sin datos suficientes', circulo: 'bg-linea-fuerte', trazo: 'M4.5 8h7' },
}

function FilaRevision({ revision }: { revision: Revision }) {
  const { texto, circulo, trazo } = ESTADO[revision.estado]
  return (
    <li className="flex gap-3.5 px-4 py-4 sm:px-6">
      <span className={`mt-px grid size-6 shrink-0 place-content-center rounded-full ${circulo}`}>
        <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-hoja" aria-hidden="true">
          <path d={trazo} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="sr-only">{texto}:</span>
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold">{revision.titulo}</h3>
        <p className="cifra mt-0.5 text-tinta-media">{revision.detalle}</p>
        {revision.guia && <GuiaRevision guia={revision.guia} />}
      </div>
    </li>
  )
}

function GuiaRevision({ guia }: { guia: Guia }) {
  const partes = [
    ['Qué puede significar', guia.significado],
    ['Causas normales', guia.causasNormales],
    ['Qué hacer ahora', guia.accion],
  ]
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-3 rounded-lg bg-papel px-4 py-3.5 text-[0.95rem] md:grid-cols-3">
      {partes.map(([nombre, texto]) => (
        <div key={nombre} className="min-w-0">
          <dt className="font-medium">{nombre}</dt>
          <dd className="mt-0.5 text-tinta-media">{texto}</dd>
        </div>
      ))}
    </dl>
  )
}

function Digitos({ resultado: r }: { resultado: ResultadoAnalisis }) {
  const [activa, setActiva] = useState<PruebaBenford>(
    // Se abre en la que más pesó en el puntaje: es la que se querrá ver.
    () => r.pruebas.reduce((peor, p) => (p.puntos > peor.puntos ? p : peor)).prueba,
  )
  const prueba = r.pruebas.find((p) => p.prueba === activa) ?? r.pruebas[0]
  return (
    <Bloque
      titulo="Los dígitos, uno por uno"
      explicacion="Cada barra es la parte de sus montos que tiene ese dígito. La raya oscura marca la que tendría en montos naturales, según la Ley de Benford: cuanto más cerca queden, mejor."
    >
      <div className="hoja p-4 sm:p-7">
        {r.pruebas.length > 1 && (
          <div className="mb-6">
            <Opciones
              leyenda="Dígitos que se comparan"
              valor={activa}
              onCambio={setActiva}
              opciones={r.pruebas.map((p) => ({
                valor: p.prueba,
                texto: (
                  <>
                    {PRUEBA[p.prueba]}
                    {p.puntos > 0 && (
                      <span className="size-2 rounded-full bg-riesgo-critico">
                        <span className="sr-only">(revisar)</span>
                      </span>
                    )}
                  </>
                ),
              }))}
            />
          </div>
        )}
        <GraficoDigitos key={prueba.prueba} prueba={prueba} />
      </div>
    </Bloque>
  )
}

function Segmentos({ analisis }: { analisis: Analisis }) {
  const { resultado: r, parametros } = analisis
  const porCanal = parametros.agrupar_por === 'canal'
  // Al segmentar por canal la clave es el código ("pago_movil"): se muestra su nombre.
  const nombre = (clave: string) => (porCanal && clave in CANAL ? CANAL[clave as keyof typeof CANAL] : clave)
  return (
    <Bloque titulo={porCanal ? 'Riesgo por canal' : 'Riesgo por cuenta'}>
      <ul className="hoja divide-y divide-linea">
        {r.grupos.map((g) => (
          <li
            key={g.clave}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-3.5 sm:px-6 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8.5rem]"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium" title={nombre(g.clave)}>
                {nombre(g.clave)}
              </span>
              <span className="cifra block text-sm text-tinta-suave">{entero(g.total_analizadas)} operaciones</span>
            </span>
            <span className="col-span-2 row-start-2 flex items-center gap-3 md:col-span-1 md:row-start-auto">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-papel-hondo">
                <span
                  className={`block h-full w-(--ancho) ${FONDO_NIVEL[g.nivel_riesgo]}`}
                  style={{ '--ancho': `${g.puntaje}%` } as CSSProperties}
                />
              </span>
              <span className="cifra w-8 text-right font-semibold">{decimal(g.puntaje, 0)}</span>
            </span>
            <span className="justify-self-end">
              <EtiquetaNivel nivel={g.nivel_riesgo} />
            </span>
          </li>
        ))}
      </ul>
      {r.grupos_omitidos_por_tamano > 0 && (
        <p className="mt-3 text-sm text-tinta-suave">
          {entero(r.grupos_omitidos_por_tamano)} {porCanal ? 'canales' : 'cuentas'} sin evaluar por tener muy pocas operaciones.
        </p>
      )}
    </Bloque>
  )
}

function DetalleTecnico({ analisis }: { analisis: Analisis }) {
  const { resultado: r, parametros } = analisis
  const moneda = r.moneda_base
  return (
    <div className="grid grid-cols-1 gap-8 border-t border-linea pt-5">
      <section>
        <h3 className="font-semibold">Hallazgos</h3>
        <ul className="mt-2 grid max-w-3xl list-disc gap-1.5 pl-5 text-[0.95rem] text-tinta-media">
          {r.hallazgos.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      </section>

      {/* En móvil una tabla de ocho columnas no cabe: cada prueba es una ficha. */}
      <section className="grid gap-5">
        <h3 className="-mb-2 font-semibold">Pruebas</h3>
        {r.pruebas.map((p) => (
          <div key={p.prueba} className="border-l-2 border-linea pl-4">
            <h4 className="font-medium">
              {PRUEBA[p.prueba]}: <span className="font-normal text-tinta-media">{CONFORMIDAD[p.conformidad].replace(/^./, (c) => c.toLowerCase())}</span>
            </h4>
            <Datos>
              <Dato nombre="Montos" valor={entero(p.n)} />
              <Dato nombre="MAD" valor={decimal(p.mad, 4)} />
              <Dato nombre="MAD por azar" valor={decimal(p.mad_esperada_por_azar, 4)} />
              <Dato nombre={`χ², ${p.grados_libertad} g. l.`} valor={`p ${p.valor_p < 0.0001 ? '' : '= '}${valorP(p.valor_p)}`} />
              <Dato
                nombre="KS y su valor crítico"
                valor={`${decimal(p.kolmogorov_smirnov, 4)} / ${decimal(p.ks_valor_critico, 4)}`}
              />
              <Dato nombre="z crítico aplicado" valor={decimal(p.z_critico_aplicado, 2)} />
              <Dato nombre="Dígitos atípicos" valor={entero(p.digitos_atipicos.length)} />
              <Dato nombre="Puntos" valor={decimal(p.puntos, 0)} />
            </Datos>
          </div>
        ))}
      </section>

      {(r.umbrales.length > 0 || r.redondeo) && (
        <section>
          <h3 className="font-semibold">Umbrales y redondeo</h3>
          <Datos>
            {r.umbrales.map((u) => (
              <Dato
                key={u.nombre}
                nombre={`${u.nombre}: razón y esperada`}
                valor={`${razonUmbral(u.razon_observada, u.en_banda_inferior)} / ${decimal(u.razon_esperada, 2)}`}
              />
            ))}
            {r.redondeo && (
              <Dato
                nombre="Montos redondos"
                valor={`${entero(r.redondeo.redondos)} de ${entero(r.redondeo.evaluados)} (${porcentaje(r.redondeo.proporcion)})`}
              />
            )}
          </Datos>
        </section>
      )}

      <section>
        <h3 className="font-semibold">Parámetros</h3>
        <Datos>
          <Dato nombre="Operaciones recibidas" valor={entero(r.total_recibidas)} />
          <Dato
            nombre="Órdenes de magnitud"
            valor={r.ordenes_de_magnitud === null ? 'Sin datos' : decimal(r.ordenes_de_magnitud, 1)}
          />
          <Dato nombre="Moneda base" valor={moneda} />
          <Dato nombre="Monto mínimo" valor={monto(parametros.monto_minimo, moneda)} />
          <Dato
            nombre="Tasa BCV"
            valor={
              parametros.tasa_bcv_predeterminada
                ? `${decimal(Number(parametros.tasa_bcv_predeterminada), 2)} Bs/US$`
                : 'No definida'
            }
          />
          <Dato nombre="Muestra mínima" valor={entero(parametros.tamano_muestra_minimo)} />
          <Dato nombre="Segmentación" valor={parametros.agrupar_por ? AGRUPACION[parametros.agrupar_por] : 'Ninguna'} />
          <Dato nombre="Reconversión" valor={parametros.aplicar_reconversion ? 'Aplicada' : 'No'} />
          <Dato nombre="z crítico" valor={decimal(parametros.z_critico, 2)} />
          <Dato nombre="α" valor={decimal(parametros.alfa, 2)} />
          <Dato nombre="MAD ajustada" valor={parametros.ajustar_mad_por_tamano ? 'Sí' : 'No'} />
          <Dato nombre="Bonferroni" valor={parametros.corregir_comparaciones_multiples ? 'Sí' : 'No'} />
        </Datos>
      </section>
    </div>
  )
}

/** Sin operaciones encima del umbral la razón no existe: ∞ si hay debajo. */
function razonUmbral(razon: number | null, debajo: number): string {
  if (razon !== null) return decimal(razon, 2)
  return debajo > 0 ? '∞' : 'sin datos'
}

function Datos({ children }: { children: ReactNode }) {
  return <dl className="mt-2.5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">{children}</dl>
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-tinta-suave">{nombre}</dt>
      <dd className="cifra">{valor}</dd>
    </div>
  )
}
