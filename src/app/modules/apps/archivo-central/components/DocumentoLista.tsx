import {SelectorBuscable} from '../../../components/SelectorBuscable'
import {toast} from 'react-toastify'
import Swal from 'sweetalert2'
import {KTCard, KTCardBody} from '../../../../../_metronic/helpers'
import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'
import {useEffect, useMemo, useRef, useState} from 'react'
import {BusquedaDocumentos, Catalogos, Documento, ModoArchivo, Pagina} from '../core/types'
import {fechaDocumento} from '../core/presentation'
import {API_ROUTES} from '../../../../config/apiRoutes'
import {useDocumentos} from '../core/useArchivoCentral'
import {eliminarDocumento} from '../core/requests'
import {Cargando, ErrorConsulta, SinResultados} from './EstadoConsulta'
import {Paginacion} from './Paginacion'
import {DocumentoVisor} from './DocumentoVisor'
import {DocumentoReemplazo} from './DocumentoReemplazo'
import {DocumentoAcciones} from './DocumentoAcciones'
import {DocumentoRegistro} from './DocumentoRegistro'
import {useQueryClient} from 'react-query'
import styles from './DocumentoLista.module.scss'

const alineacion = (id: string) => {
  switch (id) {
    case 'acciones':
      return 'w-md-150px text-start text-nowrap'
    case 'tipo':
    case 'fecha_registro':
      return 'd-none d-md-table-cell text-nowrap'
    case 'fecha_inicio':
    case 'fecha_fin':
      return 'd-none d-xl-table-cell text-nowrap'
    default:
      return ''
  }
}

export const DocumentoLista = ({
  personaId,
  catalogos,
  modo,
}: {
  personaId: number
  catalogos: Catalogos
  modo: ModoArchivo
}) => {
  const client = useQueryClient()
  const [formulario, setFormulario] = useState<'registro' | Documento | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const bloqueoEliminacion = useRef(false)
  const puedeGestionar =
    modo === 'gestion' &&
    catalogos.acceso.puede_gestionar &&
    catalogos.acceso.escrituras_habilitadas
  const [filtros, setFiltros] = useState<BusquedaDocumentos>({
    page: 1,
    limit: 50,
    search: '',
    sort: 'fecha_registro',
    order: 'desc',
  })
  const [search, setSearch] = useState('')
  const [seleccion, setSeleccion] = useState<Documento | null>(null)
  const [documentoReemplazo, setDocumentoReemplazo] = useState<Documento | null>(null)
  const consulta = useDocumentos(personaId, filtros)
  const categorias = useMemo(
    () => [
      {value: undefined, label: 'Todas las categorías'},
      ...catalogos.categorias.map((item) => ({
        value: item.id,
        label: `${item.nombre ?? `Categoría ${item.id}`}${!item.habilitado ? ' (histórica)' : ''}`,
      })),
    ],
    [catalogos.categorias]
  )
  const busquedaPendiente = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
    },
    []
  )
  const buscar = (texto: string) => {
    setSearch(texto)
    if (busquedaPendiente.current) clearTimeout(busquedaPendiente.current)
    busquedaPendiente.current = setTimeout(() => {
      setFiltros((actual) =>
        actual.search === texto.trim() ? actual : {...actual, search: texto.trim(), page: 1}
      )
    }, 500)
  }
  const ordenar = (sort: BusquedaDocumentos['sort']) => {
    setFiltros((actual) => ({
      ...actual,
      sort,
      order:
        actual.sort === sort
          ? actual.order === 'asc'
            ? 'desc'
            : 'asc'
          : sort === 'nombre'
          ? 'asc'
          : 'desc',
      page: 1,
    }))
  }
  const refrescarPagina = async (clave: (string | number)[]) => {
    await client.invalidateQueries(clave, {}, {cancelRefetch: true})
    const pagina = client.getQueryData<Pagina<Documento>>([
      'archivo-central',
      'documentos',
      personaId,
      filtros,
    ])
    if (pagina && pagina.data.length === 0) {
      const ultimaPagina = Math.max(1, Math.ceil(pagina.pagination.total / filtros.limit))
      setFiltros((actual) =>
        actual === filtros && actual.page > ultimaPagina ? {...actual, page: ultimaPagina} : actual
      )
    }
  }

  const eliminar = async (doc: Documento) => {
    if (!puedeGestionar || bloqueoEliminacion.current) return
    bloqueoEliminacion.current = true
    setEliminando(true)
    let enviando = false
    try {
      const resultado = await Swal.fire({
        titleText: `Eliminar documento: ${doc.nombre ?? `Documento ${doc.id}`}`,
        text: 'El documento dejará de estar disponible en el expediente. La baja es definitiva en el sistema.',
        input: 'textarea',
        inputLabel: 'Motivo de eliminación',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar documento',
        cancelButtonText: 'Cancelar',
        buttonsStyling: false,
        reverseButtons: true,
        customClass: {
          confirmButton: 'btn btn-danger',
          cancelButton: 'btn btn-light',
          inputLabel: 'form-label required text-gray-800',
          input: 'form-control form-control-solid w-auto mx-0',
        },
        showLoaderOnConfirm: true,
        allowOutsideClick: () => !Swal.isLoading(),
        allowEscapeKey: () => !Swal.isLoading(),
        preConfirm: async (valor: string) => {
          if (enviando) return false
          const motivo = valor.trim()
          const longitud = Array.from(motivo).length
          if (longitud < 5 || longitud > 255) {
            Swal.showValidationMessage('Ingresa un motivo de 5 a 255 caracteres.')
            return false
          }
          enviando = true
          try {
            await eliminarDocumento(doc.id, motivo)
            return true
          } catch (fallo) {
            enviando = false
            Swal.showValidationMessage(
              fallo instanceof Error ? fallo.message : 'No se pudo eliminar el documento.'
            )
            return false
          }
        },
      })
      if (!resultado.isConfirmed) return

      toast.success('Documento eliminado correctamente.')
      await refrescarPagina(['archivo-central'])
    } finally {
      bloqueoEliminacion.current = false
      setEliminando(false)
    }
  }

  const botonOrdenable = (sort: BusquedaDocumentos['sort'], titulo: string, abreviado?: string) => {
    const activa = filtros.sort === sort
    const siguiente = activa
      ? filtros.order === 'asc'
        ? 'desc'
        : 'asc'
      : sort === 'nombre'
      ? 'asc'
      : 'desc'
    return (
      <button
        type='button'
        className={`${
          styles.encabezadoOrdenable
        } border-0 bg-transparent p-0 text-start text-gray-500 text-hover-gray-800 fw-bold text-nowrap cursor-pointer ${
          abreviado ? 'fs-8' : 'fs-7 w-100'
        } ${activa ? `table-sort-${filtros.order}` : 'table-sort'}`}
        aria-label={`${
          abreviado ? 'Ordenar en vista compacta por' : 'Ordenar por'
        } ${titulo.toLowerCase()}, ${siguiente === 'asc' ? 'ascendente' : 'descendente'}`}
        onClick={() => ordenar(sort)}
      >
        {abreviado ?? titulo}
      </button>
    )
  }
  const columnaOrdenable = (sort: BusquedaDocumentos['sort'], titulo: string) => (
    <th
      scope='col'
      className={alineacion(sort)}
      aria-sort={
        filtros.sort === sort ? (filtros.order === 'asc' ? 'ascending' : 'descending') : undefined
      }
    >
      {botonOrdenable(sort, titulo)}
    </th>
  )
  return (
    <>
      <KTCard>
        <div className='card-header border-0 pt-5 gap-3'>
          <h3 className='card-title fw-bold'>Documentos del expediente</h3>
          <div className='card-toolbar'>
            {modo === 'gestion' && (
              <button
                className='btn btn-primary'
                disabled={!catalogos.acceso.escrituras_habilitadas}
                onClick={() => setFormulario('registro')}
              >
                <KTIcon iconName='plus' className='fs-2' />
                Registrar documento
              </button>
            )}
          </div>
        </div>
        <KTCardBody className='pt-3'>
          {formulario && (
            <DocumentoRegistro
              personaId={personaId}
              documento={formulario === 'registro' ? undefined : formulario}
              catalogos={catalogos}
              cerrar={() => setFormulario(null)}
              registrado={async () => {
                if (formulario === 'registro') {
                  toast.success('Documento registrado correctamente.')
                  setFiltros((actual) => ({...actual, page: 1}))
                } else {
                  await refrescarPagina(['archivo-central', 'documentos', personaId])
                  if (formulario.catalogo_inactivo) {
                    void client.invalidateQueries(['archivo-central', 'expediente', personaId])
                    void client.invalidateQueries(['archivo-central', 'persona', personaId])
                    void client.invalidateQueries(['archivo-central', 'administrativos'])
                  }
                  toast.success('Documento actualizado correctamente.')
                }
                setFormulario(null)
              }}
            />
          )}
          <div
            className='row g-3 mb-5 align-items-end'
            role='search'
            aria-label='Filtrar documentos'
          >
            <div className='col-12 col-md-6'>
              <div className='position-relative flex-grow-1 min-w-0'>
                <span
                  className='position-absolute top-50 translate-middle-y ms-6'
                  aria-hidden='true'
                >
                  <KTIcon iconName='magnifier' className='fs-1 text-gray-500' />
                </span>
                <label htmlFor='documento-buscar' className='visually-hidden'>
                  Nombre o descripción
                </label>
                <input
                  id='documento-buscar'
                  type='search'
                  className='form-control form-control-solid h-45px ps-14 pe-12'
                  value={search}
                  maxLength={100}
                  onChange={(event) => buscar(event.target.value)}
                  placeholder='Nombre o descripción'
                />
              </div>
            </div>
            <div className='col-12 col-md-6'>
              <label htmlFor='documento-categoria' className='form-label'>
                Categoría
              </label>
              <SelectorBuscable
                id='documento-categoria'
                options={categorias}
                value={filtros.categoria_id}
                placeholder='Todas las categorías'
                onChange={(categoria_id) =>
                  setFiltros((actual) => ({...actual, categoria_id, page: 1}))
                }
              />
            </div>
          </div>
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
                {consulta.isFetching && (
                  <p role='status' className='text-muted'>
                    Actualizando documentos…
                  </p>
                )}
                {consulta.data.data.length === 0 ? (
                  <SinResultados mensaje='No hay documentos en el expediente con los filtros seleccionados.' />
                ) : (
                  <div
                    className='table-responsive'
                    role='region'
                    aria-label='Documentos del expediente, tabla desplazable'
                    tabIndex={0}
                    aria-busy={consulta.isFetching}
                  >
                    <table className='table align-middle table-row-dashed fs-6 gy-4 mb-0'>
                      <caption className='caption-top py-0'>
                        <span className='visually-hidden'>Documentos del expediente</span>
                        <div className='d-flex d-xl-none flex-wrap align-items-center gap-2'>
                          <span className='text-muted fs-8'>Ordenar por fecha</span>
                          <span className='d-md-none'>
                            {botonOrdenable('fecha_registro', 'Fecha de registro', 'Registro')}
                          </span>
                          {botonOrdenable('fecha_inicio', 'Fecha de inicio', 'Inicio')}
                          {botonOrdenable('fecha_fin', 'Fecha de fin', 'Fin')}
                        </div>
                      </caption>
                      <thead>
                        <tr className='text-start text-gray-500 fw-bold fs-7 text-uppercase'>
                          <th scope='col' className={alineacion('acciones')}>
                            Acciones
                          </th>
                          {columnaOrdenable('nombre', 'Documento')}
                          <th scope='col' className={alineacion('tipo')}>
                            Tipo
                          </th>
                          {columnaOrdenable('fecha_registro', 'Fecha de registro')}
                          {columnaOrdenable('fecha_inicio', 'Fecha de inicio')}
                          {columnaOrdenable('fecha_fin', 'Fecha de fin')}
                        </tr>
                      </thead>
                      <tbody>
                        {consulta.data.data.map((doc) => (
                          <tr key={doc.id}>
                            <td className={alineacion('acciones')}>
                              <div className='d-flex align-items-center gap-2'>
                                {doc.archivo.estado === 'disponible' ? (
                                  <a
                                    className='btn btn-sm btn-icon btn-light'
                                    href={`${API_ROUTES.ARCHIVO_CENTRAL}/documentos/${doc.id}/preview`}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    title='Visualizar PDF en una nueva pestaña'
                                    aria-label={`Visualizar ${
                                      doc.nombre ?? 'documento'
                                    } en una nueva pestaña`}
                                  >
                                    <i
                                      className='bi bi-file-earmark-pdf fs-2 text-danger'
                                      aria-hidden='true'
                                    />
                                  </a>
                                ) : (
                                  <button
                                    type='button'
                                    className='btn btn-sm btn-icon btn-light'
                                    disabled
                                    title={
                                      doc.archivo.estado === 'no_verificado'
                                        ? 'Abre el detalle para intentar visualizar el PDF'
                                        : 'El PDF no está disponible'
                                    }
                                    aria-label={
                                      doc.archivo.estado === 'no_verificado'
                                        ? 'Visualizar PDF: disponibilidad no verificada'
                                        : 'Visualizar PDF: archivo no disponible'
                                    }
                                  >
                                    <i
                                      className='bi bi-file-earmark-pdf fs-2 text-muted'
                                      aria-hidden='true'
                                    />
                                  </button>
                                )}
                                <DocumentoAcciones
                                  nombre={doc.nombre ?? `Documento ${doc.id}`}
                                  verDetalle={() => setSeleccion(doc)}
                                  editar={puedeGestionar ? () => setFormulario(doc) : undefined}
                                  reemplazar={
                                    puedeGestionar && !doc.catalogo_inactivo
                                      ? {
                                          abrir: () => setDocumentoReemplazo(doc),
                                          adjuntar: doc.archivo.estado === 'sin_archivo',
                                        }
                                      : undefined
                                  }
                                  eliminar={
                                    puedeGestionar && !doc.catalogo_inactivo
                                      ? () => void eliminar(doc)
                                      : undefined
                                  }
                                  eliminando={eliminando}
                                />
                              </div>
                            </td>
                            <td>
                              <div className='d-flex flex-column min-w-0'>
                                <span className='text-break'>
                                  <b>{doc.categoria ?? 'Sin categoría'}</b> {'->'}{' '}
                                  {doc.nombre ?? 'Documento sin nombre'}
                                </span>
                                {doc.catalogo_inactivo && (
                                  <span className='badge badge-light-warning align-self-start mt-1'>
                                    Catálogo inactivo
                                  </span>
                                )}
                                {doc.archivo.estado === 'no_verificado' && (
                                  <span className='badge badge-light-warning align-self-start mt-1 text-wrap'>
                                    Disponibilidad del PDF no verificada
                                  </span>
                                )}
                                {doc.descripcion && (
                                  <span className='text-muted fs-7 text-break'>
                                    {doc.descripcion}
                                  </span>
                                )}
                                <div className='d-md-none text-muted fs-8'>
                                  <div>Tipo: {doc.tipo ?? 'Sin dato'}</div>
                                  <div>Registro: {fechaDocumento(doc.fecha_registro)}</div>
                                </div>
                                <div className='d-xl-none text-muted fs-8'>
                                  <div>Inicio: {fechaDocumento(doc.fecha_inicio)}</div>
                                  <div>Fin: {fechaDocumento(doc.fecha_fin)}</div>
                                </div>
                              </div>
                            </td>
                            <td className={alineacion('tipo')}>{doc.tipo ?? 'Sin dato'}</td>
                            <td className={alineacion('fecha_registro')}>
                              {fechaDocumento(doc.fecha_registro)}
                            </td>
                            <td className={alineacion('fecha_inicio')}>
                              {fechaDocumento(doc.fecha_inicio)}
                            </td>
                            <td className={alineacion('fecha_fin')}>
                              {fechaDocumento(doc.fecha_fin)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <Paginacion
                  page={filtros.page}
                  limit={filtros.limit}
                  total={consulta.data.pagination.total}
                  bloqueada={consulta.isFetching}
                  cambiar={(page) => setFiltros({...filtros, page})}
                />
              </>
            )
          )}
        </KTCardBody>
      </KTCard>
      <DocumentoVisor documento={seleccion} cerrar={() => setSeleccion(null)} />
      {puedeGestionar && documentoReemplazo && (
        <DocumentoReemplazo
          documento={documentoReemplazo}
          cerrar={() => setDocumentoReemplazo(null)}
          reemplazado={() =>
            client.invalidateQueries(
              ['archivo-central', 'documentos', personaId],
              {},
              {
                cancelRefetch: true,
              }
            )
          }
        />
      )}
    </>
  )
}
