import userEvent from '@testing-library/user-event'
import axios from 'axios'
/// <reference types="jest" />
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import {MemoryRouter, Route, Routes} from 'react-router-dom'
import ArchivoCentralPage from '../ArchivoCentralPage'
import {MenuComponent} from '../../../../../_metronic/assets/ts/components/MenuComponent'
import {GroupRoute} from '../components/GroupRoute'
import {Administrativo, Catalogos, Documento, ModoArchivo} from '../core/types'
import {ArchivoApiError} from '../core/requests'

let mockUser = {id: 900001, groups: ['auditoria']}
const persona: Administrativo = {
  persona_id: 900002,
  ci: 'FICTICIO-01',
  expedido: 'LP',
  nombre: 'Persona',
  paterno: 'Ficticia',
  materno: null,
  apellido_de_casado: null,
  nombre_completo: 'Persona Ficticia',
  tiene_expediente: true,
  codigo_archivo: 42,
  cantidad_documentos: 1,
}
const documento: Documento = {
  id: 900003,
  persona_id: 900002,
  documento_id: 900004,
  categoria_id: 99,
  nombre: 'Documento ficticio',
  categoria: 'Categoría histórica',
  tipo: null,
  fecha_inicio: '2000-01-02',
  fecha_fin: null,
  descripcion: null,
  fecha_registro: null,
  archivo: {estado: 'historico_pendiente'},
}
const catalogos: Catalogos = {
  categorias: [
    {id: 99, nombre: 'Categoría histórica', descripcion: null, orden: null, habilitado: false},
  ],
  documentos: [],
  acceso: {puede_consultar: true, puede_gestionar: false, escrituras_habilitadas: false},
}
let mockCatalogos = catalogos
let mockPersona = persona
let mockDocumento = documento
let mockError: unknown = null
let mockEmpty = false
let mockLoading = false
let mockDocumentosVacios = false
const mockRefetch = jest.fn()
const mockDocumentos = jest.fn()
const mockAdministrativos = jest.fn()

jest.mock('sweetalert2', () => ({__esModule: true, default: {fire: jest.fn()}}))

jest.mock('../../../../../_metronic/layout/core/PageData', () => ({
  PageTitle: ({children}: {children: string}) => <h1>{children}</h1>,
}))
jest.mock('../../../auth', () => ({useAuth: () => ({currentUser: mockUser})}))
jest.mock('../../../components/loading/ListLoading', () => ({
  ListLoading: () => <div role='status'>Cargando consulta</div>,
}))
jest.mock('../core/useArchivoCentral', () => ({
  useCatalogos: () => ({data: mockCatalogos, isLoading: false, isError: false}),
  useAdministrativos: (filtros: object) => {
    mockAdministrativos(filtros)
    return {
      data: {data: mockEmpty ? [] : [persona], pagination: {total: 121}},
      isLoading: mockLoading,
      isFetching: false,
      isError: !!mockError,
      error: mockError,
      refetch: mockRefetch,
    }
  },
  useAdministrativo: () => ({data: mockPersona, isLoading: false, isError: false}),
  useExpediente: () => ({
    data: {
      cantidad_documentos: 1,
    },
    isLoading: false,
    isError: false,
  }),
  useDocumentos: (_id: number, filtros: object) => {
    mockDocumentos(filtros)
    return {
      data: {
        data: mockDocumentosVacios ? [] : [mockDocumento],
        pagination: {total: mockDocumentosVacios ? 0 : 121},
      },
      isLoading: false,
      isError: false,
    }
  },
}))
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create() {
      return this
    },
    interceptors: {response: {use: jest.fn()}},
    get: jest.fn(),
    request: jest.fn(),
    isAxiosError: () => false,
    isCancel: () => false,
  },
}))

const estiloMenu = document.createElement('style')
beforeAll(() => {
  // Jest no carga el CSS de Metronic. El z-index permite a KTMenu distinguir un dropdown.
  estiloMenu.textContent = '.menu-sub-dropdown { z-index: 105; }'
  document.head.appendChild(estiloMenu)
  MenuComponent.initGlobalHandlers()
})
afterAll(() => estiloMenu.remove())

async function abrirAcciones() {
  const disparador = screen.getByRole('button', {name: 'Acciones de Documento ficticio'})
  fireEvent.click(disparador)
  await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'true'))
  return disparador
}

beforeEach(() => {
  mockUser = {id: 900001, groups: ['auditoria']}
  mockCatalogos = catalogos
  mockPersona = persona
  mockDocumento = documento
  mockError = null
  mockEmpty = false
  mockLoading = false
  mockDocumentosVacios = false
  jest.clearAllMocks()
})

function abrir(modo: ModoArchivo = 'auditoria', path = '/apps/auditoria') {
  const raiz = modo === 'auditoria' ? '/apps/auditoria' : '/apps/archivo-central'
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path={`${raiz}/*`}
          element={
            <GroupRoute
              groups={
                modo === 'auditoria'
                  ? ['auditoria', 'operador_archivo', 'administrador']
                  : ['operador_archivo', 'administrador']
              }
            >
              <ArchivoCentralPage modo={modo} />
            </GroupRoute>
          }
        />
        <Route path='/acceso-denegado' element={<p>Acceso denegado</p>} />
      </Routes>
    </MemoryRouter>
  )
}

function seleccionarCategoria(nombre = 'Categoría histórica (histórica)') {
  fireEvent.keyDown(screen.getByLabelText('Categoría'), {key: 'ArrowDown', code: 'ArrowDown'})
  fireEvent.click(screen.getByRole('option', {name: nombre}))
}

test('Auditoría lista administrativos sin acciones de gestión', () => {
  abrir()
  expect(screen.getByRole('heading', {name: 'Auditoría Interna'})).toBeInTheDocument()
  expect(screen.getByText('Persona Ficticia')).toBeInTheDocument()
  expect(screen.getByText('000042')).toBeInTheDocument()
  expect(screen.queryByRole('button', {name: 'Nuevo expediente'})).not.toBeInTheDocument()
})
test.each(['operador_archivo', 'administrador'])('Gestión bloqueada para %s', (grupo) => {
  mockUser.groups = [grupo]
  mockCatalogos = {...catalogos, acceso: {...catalogos.acceso, puede_gestionar: true}}
  abrir('gestion', '/apps/archivo-central')
  expect(screen.getByRole('heading', {name: 'Archivo Central'})).toBeInTheDocument()
  expect(screen.getByRole('button', {name: 'Nuevo expediente'})).toBeDisabled()
})
test.each(['operador_archivo', 'administrador'])(
  'Nuevo expediente busca el CI y navega al expediente encontrado (%s)',
  async (grupo) => {
    mockUser.groups = [grupo]
    mockCatalogos = {
      ...catalogos,
      acceso: {...catalogos.acceso, puede_gestionar: true, escrituras_habilitadas: true},
    }
    ;(axios.get as jest.Mock).mockResolvedValueOnce({data: {status: 'success', data: [persona]}})
    abrir('gestion', '/apps/archivo-central')
    const nuevo = screen.getByRole('button', {name: 'Nuevo expediente'})
    expect(nuevo).toBeEnabled()
    fireEvent.click(nuevo)
    fireEvent.change(screen.getByLabelText('Número de CI'), {target: {value: persona.ci}})
    fireEvent.click(screen.getByRole('button', {name: 'Buscar'}))
    fireEvent.click(await screen.findByRole('button', {name: 'Abrir expediente'}))
    expect(await screen.findByRole('heading', {name: 'Persona Ficticia'})).toBeInTheDocument()
  }
)

test('Nuevo expediente crea desde la búsqueda y abre el detalle con gestión documental', async () => {
  mockUser.groups = ['operador_archivo']
  mockCatalogos = {
    ...catalogos,
    acceso: {...catalogos.acceso, puede_gestionar: true, escrituras_habilitadas: true},
  }
  mockPersona = {...persona, tiene_expediente: false, codigo_archivo: null}
  ;(axios.get as jest.Mock)
    .mockResolvedValueOnce({data: {status: 'success', data: [mockPersona]}})
    .mockResolvedValueOnce({
      data: {status: 'success', data: {name: 'csrf', hash: 'token-de-prueba'}},
    })
  ;(axios.request as jest.Mock).mockImplementationOnce(async () => {
    mockPersona = persona
    return {data: {status: 'success', data: {persona_id: persona.persona_id}}}
  })
  abrir('gestion', '/apps/archivo-central')
  fireEvent.click(screen.getByRole('button', {name: 'Nuevo expediente'}))
  fireEvent.change(screen.getByLabelText('Número de CI'), {target: {value: persona.ci}})
  fireEvent.click(screen.getByRole('button', {name: 'Buscar'}))
  fireEvent.click(await screen.findByRole('button', {name: 'Confirmar registro'}))
  expect(await screen.findByRole('heading', {name: 'Persona Ficticia'})).toBeInTheDocument()
  expect(axios.request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringMatching(/\/expedientes$/),
      method: 'POST',
      data: {persona_id: persona.persona_id, csrf: 'token-de-prueba'},
    })
  )
  expect(screen.getByRole('button', {name: 'Registrar documento'})).toBeEnabled()
})

test('Auditoría no entra por URL directa a gestión', () => {
  abrir('gestion', '/apps/archivo-central/900002')
  expect(screen.getByText('Acceso denegado')).toBeInTheDocument()
})
test('Grupo ajeno no entra al módulo', () => {
  mockUser.groups = ['administrativo']
  abrir()
  expect(screen.getByText('Acceso denegado')).toBeInTheDocument()
})
test('Capacidad backend también deniega gestión', () => {
  mockUser.groups = ['operador_archivo']
  abrir('gestion', '/apps/archivo-central')
  expect(screen.getByText('Acceso denegado')).toBeInTheDocument()
})
test('Búsqueda automática por código y paginación son de servidor y reinician página', async () => {
  abrir()
  fireEvent.click(screen.getByRole('button', {name: 'Siguiente'}))
  expect(mockAdministrativos).toHaveBeenLastCalledWith(expect.objectContaining({page: 2}))
  fireEvent.change(screen.getByLabelText('Código de expediente'), {target: {value: '000042'}})
  fireEvent.change(screen.getByLabelText('CI, nombres o apellidos'), {target: {value: 'Ficticia'}})
  await waitFor(() =>
    expect(mockAdministrativos).toHaveBeenLastCalledWith(
      expect.objectContaining({page: 1, codigo_archivo: '000042', search: 'Ficticia'})
    )
  )
})
test('Expediente unificado sin pestañas ni selector de orden, con categorías históricas', () => {
  mockCatalogos = {
    ...catalogos,
    categorias: [
      ...catalogos.categorias,
      {id: 100, nombre: 'Otra categoría', descripcion: null, orden: null, habilitado: true},
    ],
  }
  abrir('auditoria', '/apps/auditoria/900002')
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Ordenar por')).not.toBeInTheDocument()
  expect(mockDocumentos.mock.calls.slice(-1)[0][0]).not.toHaveProperty('seccion')
  expect(screen.getByLabelText('Categoría')).toHaveValue('')
  fireEvent.keyDown(screen.getByLabelText('Categoría'), {key: 'ArrowDown'})
  expect(screen.getByRole('option', {name: 'Categoría histórica (histórica)'})).toBeInTheDocument()
  expect(screen.getByRole('option', {name: 'Otra categoría'})).toBeInTheDocument()
})

test.each([
  ['Documento', 'nombre', 'asc', 'desc'],
  ['Fecha de registro', 'fecha_registro', 'desc', 'asc'],
  ['Fecha de inicio', 'fecha_inicio', 'desc', 'asc'],
  ['Fecha de fin', 'fecha_fin', 'desc', 'asc'],
])(
  'Orden por %s reinicia página, alterna y conserva filtros',
  async (titulo, sort, primero, segundo) => {
    abrir('auditoria', '/apps/auditoria/900002')
    fireEvent.change(screen.getByLabelText('Nombre o descripción'), {target: {value: 'ficticio'}})
    await waitFor(() =>
      expect(mockDocumentos).toHaveBeenLastCalledWith(expect.objectContaining({search: 'ficticio'}))
    )
    seleccionarCategoria()
    fireEvent.click(screen.getByRole('button', {name: /Ordenar por fecha de fin/}))
    if (sort === 'fecha_fin')
      fireEvent.click(screen.getByRole('button', {name: /Ordenar por documento/}))
    fireEvent.click(screen.getByRole('button', {name: 'Siguiente'}))
    fireEvent.click(
      screen.getByRole('button', {name: new RegExp(`Ordenar por ${titulo.toLowerCase()},`)})
    )
    expect(mockDocumentos).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sort,
        order: primero,
        page: 1,
        categoria_id: 99,
        search: 'ficticio',
      })
    )
    const encabezado = screen.getByRole('columnheader', {name: new RegExp(`^${titulo}`)})
    expect(encabezado).toHaveAttribute('aria-sort', primero === 'asc' ? 'ascending' : 'descending')
    expect(
      screen.getAllByRole('columnheader').filter((item) => item.hasAttribute('aria-sort'))
    ).toHaveLength(1)
    fireEvent.click(within(encabezado).getByRole('button'))
    expect(mockDocumentos).toHaveBeenLastCalledWith(
      expect.objectContaining({sort, order: segundo, page: 1})
    )
    fireEvent.click(screen.getByRole('button', {name: 'Siguiente'}))
    expect(mockDocumentos).toHaveBeenLastCalledWith(
      expect.objectContaining({sort, order: segundo, page: 2, categoria_id: 99, search: 'ficticio'})
    )
    seleccionarCategoria('Todas las categorías')
    expect(mockDocumentos).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sort,
        order: segundo,
        page: 1,
        categoria_id: undefined,
        search: 'ficticio',
      })
    )
  }
)

test('Encabezados permiten Tab, Enter y Espacio conservando foco', async () => {
  const user = userEvent.setup()
  abrir('auditoria', '/apps/auditoria/900002')
  const nombre = screen.getByRole('button', {name: /Ordenar por documento/})
  nombre.focus()
  await act(async () => {
    await user.keyboard('{Enter}')
  })
  expect(nombre).toHaveFocus()
  expect(mockDocumentos).toHaveBeenLastCalledWith(
    expect.objectContaining({sort: 'nombre', order: 'asc'})
  )
  await act(async () => {
    await user.keyboard(' ')
  })
  expect(mockDocumentos).toHaveBeenLastCalledWith(
    expect.objectContaining({sort: 'nombre', order: 'desc'})
  )
  await user.tab()
  expect(screen.getByRole('button', {name: /Ordenar por fecha de registro/})).toHaveFocus()
})

test('Expediente sin resultados informa vacío y permite cambiar categoría', () => {
  mockDocumentosVacios = true
  abrir('auditoria', '/apps/auditoria/900002')
  expect(screen.getByRole('status')).toHaveTextContent('No hay documentos en el expediente')
  seleccionarCategoria()
  expect(mockDocumentos).toHaveBeenLastCalledWith(
    expect.objectContaining({categoria_id: 99, page: 1})
  )
})

test('Visor conserva nulos, informa histórico pendiente y restaura foco', async () => {
  abrir('auditoria', '/apps/auditoria/900002')
  const disparador = await abrirAcciones()
  expect(screen.queryByRole('button', {name: 'Eliminar documento'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: 'Ver detalle'}))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText(/permanece en SIACOP2/)).toBeInTheDocument()
  expect(within(dialog).getByText('02/01/2000')).toBeInTheDocument()
  expect(within(dialog).getAllByText('Sin dato').length).toBeGreaterThan(0)
  expect(within(dialog).getByRole('button', {name: 'Descargar PDF'})).toBeDisabled()
  expect(within(dialog).queryByRole('button', {name: 'Eliminar documento'})).not.toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', {name: /^Cerrar$/}))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(disparador).toHaveFocus()
})
test('conserva la fila del PDF sin verificar y permite reintentar desde el visor', async () => {
  mockDocumento = {...documento, archivo: {estado: 'no_verificado'}}
  ;(axios.get as jest.Mock).mockRejectedValueOnce(
    new Error('Almacenamiento temporalmente inaccesible')
  )
  abrir('auditoria', '/apps/auditoria/900002')
  expect(screen.getByText('Disponibilidad del PDF no verificada')).toBeInTheDocument()
  await abrirAcciones()
  fireEvent.click(screen.getByRole('button', {name: 'Ver detalle'}))
  const dialogo = await screen.findByRole('dialog')
  expect(within(dialogo).getByRole('button', {name: 'Descargar PDF'})).toBeEnabled()
  fireEvent.click(within(dialogo).getByRole('button', {name: 'Visualizar PDF'}))
  expect(await within(dialogo).findByText(/No se pudo obtener el PDF/)).toBeInTheDocument()
  expect(axios.get).toHaveBeenCalledWith(
    expect.stringContaining('/documentos/900003/preview'),
    expect.objectContaining({responseType: 'blob'})
  )
})

test('Administrativo sin expediente permanece consultable', () => {
  mockPersona = {...persona, tiene_expediente: false, codigo_archivo: null}
  abrir('auditoria', '/apps/auditoria/900002')
  expect(screen.getByText('Sin expediente registrado')).toBeInTheDocument()
  expect(screen.queryByRole('button', {name: 'Crear expediente'})).not.toBeInTheDocument()
})
test('Error no se confunde con resultado vacío y permite reintentar', () => {
  mockError = new Error('No se pudo consultar')
  abrir()
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo consultar')
  expect(screen.queryByText(/No se encontraron personas/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: 'Reintentar'}))
  expect(mockRefetch).toHaveBeenCalledTimes(1)
})
test('Sesión expirada ofrece iniciar sesión', () => {
  mockError = new ArchivoApiError(401, 'Tu sesión ha finalizado.')
  abrir()
  expect(screen.getByRole('link', {name: 'Iniciar sesión'})).toHaveAttribute(
    'href',
    expect.stringMatching(/\/login$/)
  )
})
test('Estado vacío comprensible', () => {
  mockEmpty = true
  abrir()
  expect(screen.getByText(/No se encontraron personas/)).toBeInTheDocument()
})
test('Estado de carga accesible', () => {
  mockLoading = true
  abrir()
  expect(screen.getByRole('status')).toHaveTextContent('Cargando consulta')
})
test('ID inválido no solicita detalles', () => {
  abrir('auditoria', '/apps/auditoria/no-valido')
  expect(screen.getByRole('alert')).toHaveTextContent('Identificador de persona inválido')
  expect(mockDocumentos).not.toHaveBeenCalled()
})

test('Entrar al expediente conserva identidad y no restaura botones retirados', () => {
  abrir('auditoria', '/apps/auditoria?search=Ficticia&page=2')
  fireEvent.click(screen.getByRole('link', {name: 'Revisar expediente de Persona Ficticia'}))
  expect(screen.getByRole('heading', {name: 'Persona Ficticia'})).toBeInTheDocument()
  expect(screen.getByText(/CI: FICTICIO-01/)).toBeInTheDocument()
  expect(screen.getByText('000042')).toBeInTheDocument()
  expect(screen.queryByRole('link', {name: /Volver al buscador/})).not.toBeInTheDocument()
})

test.each(['administrador', 'operador_archivo'])(
  'el menú permite mutaciones para %s y el visor es de consulta',
  async (grupo) => {
    mockUser.groups = [grupo]
    mockCatalogos = {
      ...catalogos,
      acceso: {...catalogos.acceso, puede_gestionar: true, escrituras_habilitadas: true},
    }
    abrir('gestion', '/apps/archivo-central/900002')
    const disparador = await abrirAcciones()
    expect(screen.getByRole('button', {name: 'Eliminar documento'})).toBeEnabled()
    expect(screen.getByRole('button', {name: 'Reemplazar PDF'})).toBeEnabled()
    expect(screen.getByRole('separator')).toBeVisible()
    fireEvent.click(screen.getByRole('button', {name: 'Ver detalle'}))
    await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'false'))
    const dialogo = await screen.findByRole('dialog')
    expect(
      within(dialogo).queryByRole('button', {name: 'Eliminar documento'})
    ).not.toBeInTheDocument()
    expect(within(dialogo).queryByRole('button', {name: 'Reemplazar PDF'})).not.toBeInTheDocument()
    expect(within(dialogo).getByRole('button', {name: 'Visualizar PDF'})).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', {name: 'Descargar PDF'})).toBeInTheDocument()
  }
)

test('Operador con escrituras deshabilitadas no ve acciones de mutación', async () => {
  mockUser.groups = ['operador_archivo']
  mockCatalogos = {...catalogos, acceso: {...catalogos.acceso, puede_gestionar: true}}
  abrir('gestion', '/apps/archivo-central/900002')
  expect(screen.getByRole('button', {name: 'Registrar documento'})).toBeDisabled()
  await abrirAcciones()
  expect(screen.queryByRole('button', {name: 'Eliminar documento'})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: 'Ver detalle'}))
  const dialog = await screen.findByRole('dialog')
  for (const name of ['Editar documento', 'Reemplazar PDF', 'Eliminar documento']) {
    expect(within(dialog).queryByRole('button', {name})).not.toBeInTheDocument()
  }
})

test.each(['auditoria', 'gestion'] as const)(
  'Usuario multigrupo consulta expediente en %s',
  (modo) => {
    mockUser.groups = ['auditoria', 'operador_archivo']
    mockCatalogos = {...catalogos, acceso: {...catalogos.acceso, puede_gestionar: true}}
    abrir(modo, `${modo === 'auditoria' ? '/apps/auditoria' : '/apps/archivo-central'}/900002`)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {name: /Ir a Archivo Central|Ir a Auditoría/})
    ).not.toBeInTheDocument()
  }
)

test('Cerrar visor conserva categoría, orden y página documental', async () => {
  abrir('auditoria', '/apps/auditoria/900002')
  seleccionarCategoria()
  fireEvent.click(screen.getByRole('button', {name: /Ordenar por documento/}))
  fireEvent.click(screen.getByRole('button', {name: 'Siguiente'}))
  await abrirAcciones()
  fireEvent.click(screen.getByRole('button', {name: 'Ver detalle'}))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', {name: /^Cerrar$/}))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(mockDocumentos).toHaveBeenLastCalledWith(
    expect.objectContaining({categoria_id: 99, sort: 'nombre', order: 'asc', page: 2})
  )
})

test('Encabezados usan indicadores nativos Metronic sin apariencia de botón', () => {
  abrir('auditoria', '/apps/auditoria/900002')
  const registro = screen.getByRole('button', {name: /Ordenar por fecha de registro/})
  const nombre = screen.getByRole('button', {name: /Ordenar por documento/})
  expect(registro).toHaveClass('table-sort-desc')
  expect(nombre).toHaveClass('table-sort')
  for (const control of [registro, nombre]) {
    expect(control).not.toHaveClass('btn', 'btn-light')
    expect(control).toHaveClass('bg-transparent', 'border-0', 'cursor-pointer')
  }
  fireEvent.click(nombre)
  expect(nombre).toHaveClass('table-sort-asc')
  expect(registro).toHaveClass('table-sort')
  expect(registro).not.toHaveClass('table-sort-desc')
  fireEvent.click(nombre)
  expect(nombre).toHaveClass('table-sort-desc')
  fireEvent.click(nombre)
  expect(nombre).toHaveClass('table-sort-asc')
})

test('la tabla alinea los seis encabezados con las celdas de cada documento', () => {
  abrir('auditoria', '/apps/auditoria/900002')
  const [encabezado, fila] = screen.getAllByRole('row')
  expect(
    within(encabezado)
      .getAllByRole('columnheader')
      .map((celda) => celda.textContent)
  ).toEqual([
    'Acciones',
    'Documento',
    'Tipo',
    'Fecha de registro',
    'Fecha de inicio',
    'Fecha de fin',
  ])
  const celdas = within(fila).getAllByRole('cell')
  expect(celdas).toHaveLength(6)
  expect(
    within(celdas[0]).getByRole('button', {name: 'Acciones de Documento ficticio'})
  ).toBeInTheDocument()
  expect(celdas[1]).toHaveTextContent('Documento ficticio')
  expect(celdas[2]).toHaveTextContent('Sin dato')
})

test('el menú se abre con el teclado y Escape devuelve el foco', async () => {
  abrir('auditoria', '/apps/auditoria/900002')
  const disparador = screen.getByRole('button', {name: 'Acciones de Documento ficticio'})
  const usuario = userEvent.setup()
  disparador.focus()
  await usuario.keyboard('{Enter}')
  const detalle = await screen.findByRole('button', {name: 'Ver detalle'})
  await usuario.tab()
  expect(detalle).toHaveFocus()
  await usuario.keyboard('{Escape}')
  await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'false'))
  expect(disparador).toHaveFocus()
  expect(screen.queryByRole('button', {name: 'Ver detalle'})).not.toBeInTheDocument()
})
