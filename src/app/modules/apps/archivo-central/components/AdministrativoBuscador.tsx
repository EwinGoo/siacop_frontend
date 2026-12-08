import {useEffect, useRef, useState} from 'react'
import {useLocation, useNavigate, useSearchParams} from 'react-router-dom'
import {BusquedaAdministrativos, ModoArchivo} from '../core/types'
import {useAdministrativos} from '../core/useArchivoCentral'
import {KTCard} from '../../../../../_metronic/helpers/components/KTCard'
import {KTCardBody} from '../../../../../_metronic/helpers/components/KTCardBody'
import {PageTitle} from '../../../../../_metronic/layout/core/PageData'
import {AdministrativoTabla} from './AdministrativoTabla'
import {AdministrativoToolbar} from './AdministrativoToolbar'
import {Cargando, ErrorConsulta, SinResultados} from './EstadoConsulta'
import {Paginacion} from './Paginacion'
import {ExpedienteRegistro} from './ExpedienteRegistro'

const breadcrumbs = [{title: 'Expedientes', path: '', isActive: true}]

export const AdministrativoBuscador = ({
  modo,
  escriturasHabilitadas = false,
}: {
  modo: ModoArchivo
  escriturasHabilitadas?: boolean
}) => {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [nuevo, setNuevo] = useState(false)
  const gestionar = modo === 'gestion' && escriturasHabilitadas
  const abrirExpediente = (id: number) => {
    setNuevo(false)
    navigate(String(id), {state: {volver: location.pathname + location.search}})
  }
  const pagina = Number(params.get('page'))
  const sort = params.get('sort')
  const filtros: BusquedaAdministrativos = {
    search: params.get('search') ?? '',
    codigo_archivo: params.get('codigo_archivo') || undefined,
    page: Number.isSafeInteger(pagina) && pagina > 0 && pagina <= 1000000 ? pagina : 1,
    limit: 50,
    sort: sort === 'ci' || sort === 'codigo_archivo' ? sort : 'nombre',
    order: params.get('order') === 'desc' ? 'desc' : 'asc',
  }
  const [search, setSearch] = useState(filtros.search)
  const [codigo, setCodigo] = useState(filtros.codigo_archivo ?? '')
  const [esperandoBusqueda, setEsperandoBusqueda] = useState(false)
  const busquedaPendiente = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
    setEsperandoBusqueda(false)
    setSearch(filtros.search)
    setCodigo(filtros.codigo_archivo ?? '')
  }, [location.search, filtros.search, filtros.codigo_archivo])
  useEffect(
    () => () => {
      if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
    },
    []
  )
  // Mismo intervalo de Comisiones: consultar después de 500 ms sin nuevas pulsaciones.
  const programarBusqueda = (texto: string, numero: string) => {
    if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
    setSearch(texto)
    setCodigo(numero)
    setEsperandoBusqueda(true)
    busquedaPendiente.current = setTimeout(() => {
      const next = new URLSearchParams(params)
      if (texto.trim()) next.set('search', texto.trim())
      else next.delete('search')
      if (numero.trim()) next.set('codigo_archivo', numero.trim())
      else next.delete('codigo_archivo')
      next.set('page', '1')
      next.delete('limit')
      setParams(next, {replace: true})
      setEsperandoBusqueda(false)
    }, 500)
  }
  const consulta = useAdministrativos(filtros)
  const cambiar = (cambios: Partial<BusquedaAdministrativos>) => {
    const next = {...filtros, ...cambios}
    const value = new URLSearchParams()
    Object.entries(next).forEach(([key, item]) => {
      if (item !== undefined && item !== '') value.set(key, String(item))
    })
    // limit es fijo y no forma parte de la navegación.
    value.delete('limit')
    setParams(value)
  }
  return (
    <>
      <PageTitle
        description={modo === 'auditoria' ? 'Consulta de expedientes' : 'Archivo documental'}
        breadcrumbs={breadcrumbs}
      >
        {modo === 'auditoria' ? 'Auditoría Interna' : 'Archivo Central'}
      </PageTitle>
      <KTCard>
        <AdministrativoToolbar
          search={search}
          codigo={codigo}
          setSearch={(texto) => programarBusqueda(texto, codigo)}
          setCodigo={(numero) => programarBusqueda(search, numero)}
          refrescar={() => {
            void consulta.refetch()
          }}
          actualizando={consulta.isFetching || esperandoBusqueda}
          limpiar={() => {
            if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
            setEsperandoBusqueda(false)
            setSearch('')
            setCodigo('')
            setParams({})
          }}
          modo={modo}
          nuevo={gestionar ? () => setNuevo(true) : undefined}
        />
        {gestionar && nuevo && (
          <ExpedienteRegistro
            cerrar={() => setNuevo(false)}
            registrado={abrirExpediente}
            abrirExpediente={abrirExpediente}
          />
        )}
        <KTCardBody className='py-4'>
          {consulta.isFetching && !consulta.isLoading && (
            <p className='text-muted fs-7 mb-3' role='status'>
              Actualizando resultados…
            </p>
          )}
          {consulta.isLoading ? (
            <Cargando />
          ) : consulta.isError ? (
            <ErrorConsulta
              error={consulta.error}
              reintentar={() => {
                void consulta.refetch()
              }}
            />
          ) : (
            consulta.data && (
              <>
                {consulta.data.data.length === 0 ? (
                  <SinResultados mensaje='No se encontraron personas con estos filtros.'>
                    Prueba con otro CI, nombre o código de expediente.
                  </SinResultados>
                ) : (
                  <AdministrativoTabla
                    personas={consulta.data.data}
                    modo={modo}
                    volver={`${location.pathname}${location.search}`}
                    actualizando={consulta.isFetching}
                  />
                )}
                <Paginacion
                  page={filtros.page}
                  limit={filtros.limit}
                  total={consulta.data.pagination.total}
                  bloqueada={consulta.isFetching || esperandoBusqueda}
                  cambiar={(page) => cambiar({page})}
                />
              </>
            )
          )}
        </KTCardBody>
      </KTCard>
    </>
  )
}
