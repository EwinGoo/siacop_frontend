import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  getConfig as getReactConfig,
} from '@testing-library/react'
// eslint-disable-next-line testing-library/no-dom-import -- user-event usa otra instancia DOM; se sincronizan sus wrappers de React.
import {configure as configureDom} from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import {QueryClient, QueryClientProvider} from 'react-query'
import {MemoryRouter, Route, Routes} from 'react-router-dom'
import Swal from 'sweetalert2'
import {toast} from 'react-toastify'
import {DocumentoRegistro, esquemaDocumento} from '../components/DocumentoRegistro'
import {ExpedienteRegistro} from '../components/ExpedienteRegistro'
import {MenuComponent} from '../../../../../_metronic/assets/ts/components/MenuComponent'
import {DocumentoLista} from '../components/DocumentoLista'
import {DocumentoVisor} from '../components/DocumentoVisor'
import {ExpedienteDetalle} from '../components/ExpedienteDetalle'
import {
  buscarPersonasPorCi,
  eliminarDocumento,
  getPdfDocumento,
  getAdministrativo,
  getExpediente,
  getDocumentos,
  registrarDocumento,
  registrarExpediente,
  reemplazarDocumento,
} from '../core/requests'
import {Administrativo, BusquedaDocumentos, Catalogos, Documento} from '../core/types'

jest.mock('../../../components/loading/ListLoading', () => ({ListLoading: () => <p>Cargando</p>}))
jest.mock('../../../../../_metronic/layout/core/PageData', () => ({
  PageTitle: () => null,
}))
jest.mock('react-toastify', () => ({toast: {success: jest.fn()}}))
jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: {fire: jest.fn(), isLoading: () => false, showValidationMessage: jest.fn()},
}))
jest.mock('../core/requests', () => ({
  registrarExpediente: jest.fn(),
  buscarPersonasPorCi: jest.fn(),
  reemplazarDocumento: jest.fn(),
  registrarDocumento: jest.fn(),
  eliminarDocumento: jest.fn(),
  getPdfDocumento: jest.fn(),
  getAdministrativo: jest.fn(),
  getExpediente: jest.fn(),
  getDocumentos: jest.fn(),
  ArchivoApiError: class extends Error {},
}))
const persona: Administrativo = {
  persona_id: 123,
  ci: 'FICTICIO',
  expedido: 'LP',
  nombre: 'Persona',
  paterno: 'Prueba',
  materno: null,
  apellido_de_casado: null,
  nombre_completo: 'Persona Prueba',
  tiene_expediente: false,
  codigo_archivo: null,
  cantidad_documentos: 0,
}
const categoria = {id: 1, nombre: 'Académica', descripcion: null, orden: 1, habilitado: true}
const catalogos: Catalogos = {
  categorias: [categoria, {...categoria, id: 9, nombre: 'Histórica', habilitado: false}],
  documentos: [{...categoria, id: 2, categoria_id: 1, nombre: 'Título'}],
  acceso: {puede_consultar: true, puede_gestionar: true, escrituras_habilitadas: true},
}
const documento: Documento = {
  id: 100,
  persona_id: 123,
  documento_id: 2,
  categoria_id: 1,
  nombre: 'Título',
  categoria: 'Académica',
  tipo: 'ORIGINAL',
  fecha_inicio: null,
  fecha_fin: null,
  descripcion: null,
  fecha_registro: null,
  archivo: {estado: 'disponible'},
}
const archivo = () => new File(['%PDF-1.4\n%%EOF'], 'titulo.pdf', {type: 'application/pdf'})
const validos = () => ({
  categoria_id: 1,
  documento_id: 2,
  tipo: 'ORIGINAL',
  fecha_inicio: '',
  fecha_fin: '',
  descripcion: '',
  archivo: archivo(),
})
function montar(ui: React.ReactElement) {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
  const invalidate = jest.spyOn(client, 'invalidateQueries')
  return {...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>), invalidate}
}
// user-event y React Testing Library resuelven versiones distintas de DOM Testing Library.
// Reutilizar sus wrappers de React evita actualizaciones fuera de act sin ocultar avisos.
async function abrirAcciones() {
  const disparador = await screen.findByRole('button', {name: 'Acciones de Título'})
  fireEvent.click(disparador)
  await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'true'))
  return disparador
}

beforeAll(() => {
  MenuComponent.initGlobalHandlers()
  const {asyncWrapper, eventWrapper} = getReactConfig()
  configureDom({asyncWrapper, eventWrapper})
})
beforeEach(() => jest.clearAllMocks())

test('valida PDF, tamaño, fechas y longitud sin rechazar campos opcionales vacíos', async () => {
  await expect(esquemaDocumento.isValid(validos())).resolves.toBe(true)
  await expect(
    esquemaDocumento.isValid({...validos(), archivo: new File(['x'], 'otro.txt')})
  ).resolves.toBe(false)
  const grande = new File(['x'], 'grande.pdf', {type: 'application/pdf'})
  Object.defineProperty(grande, 'size', {value: 20 * 1024 * 1024 + 1})
  await expect(esquemaDocumento.isValid({...validos(), archivo: grande})).resolves.toBe(false)
  await expect(
    esquemaDocumento.isValid({...validos(), fecha_inicio: '2026-02-01', fecha_fin: '2026-01-01'})
  ).resolves.toBe(false)
  await expect(
    esquemaDocumento.isValid({...validos(), descripcion: 'x'.repeat(256)})
  ).resolves.toBe(false)
})

test('crea expediente usando solo la persona existente, bloquea doble envío y actualiza consultas', async () => {
  let resolver: (valor: {persona_id: number}) => void = () => undefined
  ;(registrarExpediente as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      resolver = resolve
    })
  )
  const registrado = jest.fn()
  const {invalidate} = montar(
    <ExpedienteRegistro persona={persona} cerrar={jest.fn()} registrado={registrado} />
  )
  expect(screen.getByText('Persona Prueba')).toBeInTheDocument()
  const boton = screen.getByRole('button', {name: 'Confirmar registro'})
  await userEvent.click(boton)
  await userEvent.click(boton)
  expect(registrarExpediente).toHaveBeenCalledTimes(1)
  expect(registrarExpediente).toHaveBeenCalledWith(123)
  expect(screen.getByRole('button', {name: 'Cancelar'})).toBeDisabled()
  await act(async () => {
    resolver({persona_id: 123})
  })
  await waitFor(() => expect(registrado).toHaveBeenCalledTimes(1))
  expect(invalidate).toHaveBeenCalledWith(['archivo-central'])
})

test('registro muestra errores por campo y no envía un formulario incompleto', async () => {
  montar(
    <DocumentoRegistro
      personaId={123}
      catalogos={catalogos}
      cerrar={jest.fn()}
      registrado={jest.fn()}
    />
  )
  await userEvent.click(screen.getByRole('button', {name: 'Registrar documento'}))
  await screen.findByText('Selecciona una categoría.')
  expect(screen.getByText('Selecciona un PDF.')).toBeInTheDocument()
  expect(registrarDocumento).not.toHaveBeenCalled()
})

test('registra por ID, excluye históricos, permite reemplazar PDF y actualiza datos', async () => {
  let resolver: (valor: {id: number}) => void = () => undefined
  ;(registrarDocumento as jest.Mock).mockImplementation((_id, _datos, progreso) => {
    progreso(50)
    return new Promise((resolve) => {
      resolver = resolve
    })
  })
  const registrado = jest.fn()
  const {invalidate} = montar(
    <DocumentoRegistro
      personaId={123}
      catalogos={catalogos}
      cerrar={jest.fn()}
      registrado={registrado}
    />
  )
  const categoriaInput = screen.getByLabelText('Categoría documental')
  await userEvent.click(categoriaInput)
  expect(screen.queryByText('Histórica')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('option', {name: 'Académica'}))
  await userEvent.click(screen.getByLabelText('Documento o subtipo'))
  await userEvent.click(screen.getByRole('option', {name: 'Título'}))
  await userEvent.selectOptions(screen.getByLabelText('Tipo de documento'), 'ORIGINAL')
  await userEvent.upload(screen.getByLabelText('Archivo PDF'), archivo())
  const nuevo = new File(['%PDF-1.4\n%%EOF'], 'reemplazo.pdf', {type: 'application/pdf'})
  await userEvent.upload(screen.getByLabelText('Archivo PDF'), nuevo)
  await userEvent.click(screen.getByRole('button', {name: 'Registrar documento'}))
  await screen.findByText('Subiendo PDF: 50%')
  expect(screen.getByRole('button', {name: 'Guardando…'})).toBeDisabled()
  expect(registrarDocumento).toHaveBeenCalledTimes(1)
  await act(async () => {
    resolver({id: 100})
  })
  await waitFor(() => expect(registrado).toHaveBeenCalledTimes(1))
  const [id, datos] = (registrarDocumento as jest.Mock).mock.calls[0]
  expect(id).toBe(123)
  expect(datos.get('categoria_id')).toBe('1')
  expect(datos.get('documento_id')).toBe('2')
  expect(datos.get('archivo').name).toBe('reemplazo.pdf')
  expect(invalidate).toHaveBeenCalledWith(['archivo-central'])
})

test.each(['auditoria', 'gestion'] as const)(
  'oculta mutaciones documentales si no están habilitadas (%s)',
  (modo) => {
    render(
      <DocumentoVisor
        documento={documento}
        modo={modo}
        cerrar={jest.fn()}
        escriturasHabilitadas={modo === 'auditoria'}
      />
    )
    expect(screen.queryByRole('button', {name: 'Eliminar documento'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Reemplazar PDF'})).not.toBeInTheDocument()
  }
)

test.each(['disponible', 'sin_archivo', 'no_verificado'] as const)(
  'elimina desde la fila con motivo válido sin depender del PDF (%s)',
  async (estado) => {
    ;(getDocumentos as jest.Mock).mockResolvedValue({
      data: [{...documento, archivo: {estado}}],
      pagination: {total: 1},
    })
    ;(eliminarDocumento as jest.Mock).mockResolvedValue({id: 100})
    ;(Swal.fire as jest.Mock).mockImplementation(async (opciones) => {
      for (const motivo of ['  ', 'abcd', 'á'.repeat(256)]) {
        expect(await opciones.preConfirm(motivo)).toBe(false)
      }
      expect(eliminarDocumento).not.toHaveBeenCalled()
      const envio = opciones.preConfirm('  Motivo válido  ')
      expect(await opciones.preConfirm('Motivo repetido')).toBe(false)
      return {isConfirmed: await envio}
    })
    montar(<DocumentoLista personaId={123} modo='gestion' catalogos={catalogos} />)
    const disparador = await abrirAcciones()
    const eliminar = screen.getByRole('button', {name: 'Eliminar documento'})
    expect(eliminar).toHaveClass('text-danger')
    fireEvent.click(eliminar)
    fireEvent.click(eliminar)
    await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'false'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    expect(Swal.fire).toHaveBeenCalledTimes(1)
    expect(Swal.fire).toHaveBeenCalledWith(
      expect.objectContaining({
        titleText: 'Eliminar documento: Título',
        input: 'textarea',
        showLoaderOnConfirm: true,
        text: 'El documento dejará de estar disponible en el expediente. La baja es definitiva en el sistema.',
      })
    )
    expect(Swal.showValidationMessage).toHaveBeenCalledTimes(3)
    expect(eliminarDocumento).toHaveBeenCalledTimes(1)
    expect(eliminarDocumento).toHaveBeenCalledWith(100, 'Motivo válido')
    expect(getPdfDocumento).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  }
)

test('cancelar la confirmación de la fila no elimina el documento', async () => {
  ;(getDocumentos as jest.Mock).mockResolvedValue({
    data: [{...documento, archivo: {estado: 'historico_pendiente'}}],
    pagination: {total: 1},
  })
  ;(Swal.fire as jest.Mock).mockResolvedValue({isConfirmed: false})
  montar(<DocumentoLista personaId={123} modo='gestion' catalogos={catalogos} />)
  const disparador = await abrirAcciones()
  fireEvent.click(screen.getByRole('button', {name: 'Eliminar documento'}))
  await waitFor(() => expect(disparador).toHaveAttribute('aria-expanded', 'false'))
  expect(Swal.fire).toHaveBeenCalledTimes(1)
  expect(eliminarDocumento).not.toHaveBeenCalled()
})

test('reemplazo valida PDF, bloquea envíos pendientes y descarta la vista previa anterior', async () => {
  const crearUrl = jest.fn().mockReturnValueOnce('blob:anterior').mockReturnValueOnce('blob:nuevo')
  const revocarUrl = jest.fn()
  Object.assign(URL, {createObjectURL: crearUrl, revokeObjectURL: revocarUrl})
  ;(getPdfDocumento as jest.Mock).mockResolvedValue(new Blob(['PDF'], {type: 'application/pdf'}))
  let resolver: () => void = () => undefined
  ;(reemplazarDocumento as jest.Mock).mockImplementation((_id, _archivo, progreso) => {
    progreso(50)
    return new Promise<void>((resolve) => {
      resolver = resolve
    })
  })
  const reemplazado = jest.fn()
  render(
    <DocumentoVisor
      documento={documento}
      modo='gestion'
      cerrar={jest.fn()}
      escriturasHabilitadas
      reemplazado={reemplazado}
    />
  )
  fireEvent.click(screen.getByRole('button', {name: 'Visualizar PDF'}))
  expect(await screen.findByTitle('Vista previa del documento PDF')).toHaveAttribute(
    'src',
    'blob:anterior'
  )
  fireEvent.click(screen.getByRole('button', {name: 'Reemplazar PDF'}))
  const confirmar = screen.getByRole('button', {name: 'Confirmar reemplazo'})
  const input = screen.getByLabelText('Archivo PDF')
  const grande = archivo()
  Object.defineProperty(grande, 'size', {value: 20 * 1024 * 1024 + 1})
  for (const invalido of [new File(['texto'], 'falso.pdf', {type: 'text/plain'}), grande]) {
    fireEvent.change(input, {target: {files: [invalido]}})
    fireEvent.click(confirmar)
    expect(screen.getByRole('alert')).toHaveTextContent('20 MiB')
  }
  expect(reemplazarDocumento).not.toHaveBeenCalled()
  const pdf = archivo()
  fireEvent.change(input, {target: {files: [pdf]}})
  fireEvent.click(confirmar)
  fireEvent.click(confirmar)
  expect(confirmar).toBeDisabled()
  expect(screen.getByText('Subiendo PDF: 50%')).toBeInTheDocument()
  expect(reemplazarDocumento).toHaveBeenCalledTimes(1)
  await act(async () => resolver())
  expect(reemplazado).toHaveBeenCalledTimes(1)
  expect(revocarUrl).toHaveBeenCalledWith('blob:anterior')
  expect(screen.queryByTitle('Vista previa del documento PDF')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', {name: 'Visualizar PDF'}))
  expect(await screen.findByTitle('Vista previa del documento PDF')).toHaveAttribute(
    'src',
    'blob:nuevo'
  )
})

test('reemplazo informa el error del servidor y permite corregir o cancelar', async () => {
  ;(reemplazarDocumento as jest.Mock).mockRejectedValue(
    new Error('El PDF cambió durante la operación.')
  )
  render(
    <DocumentoVisor documento={documento} modo='gestion' cerrar={jest.fn()} escriturasHabilitadas />
  )
  fireEvent.click(screen.getByRole('button', {name: 'Reemplazar PDF'}))
  fireEvent.change(screen.getByLabelText('Archivo PDF'), {target: {files: [archivo()]}})
  fireEvent.click(screen.getByRole('button', {name: 'Confirmar reemplazo'}))
  expect(await screen.findByRole('alert')).toHaveTextContent('El PDF cambió')
  expect(screen.getByRole('button', {name: 'Cancelar reemplazo'})).toBeEnabled()
})

test.each([true, false])(
  'búsqueda por CI permite abrir o crear expediente (existente %s)',
  async (existente) => {
    ;(buscarPersonasPorCi as jest.Mock).mockResolvedValue([
      {
        persona_id: 123,
        nombre_completo: 'Persona Prueba',
        ci: '00123',
        expedido: 'LP',
        tiene_expediente: existente,
        codigo_archivo: existente ? 98 : null,
      },
    ])
    ;(registrarExpediente as jest.Mock).mockResolvedValue({persona_id: 123})
    const abrir = jest.fn()
    const registrado = jest.fn()
    montar(
      <ExpedienteRegistro cerrar={jest.fn()} registrado={registrado} abrirExpediente={abrir} />
    )
    fireEvent.change(screen.getByLabelText('Número de CI'), {target: {value: '00123'}})
    fireEvent.click(screen.getByRole('button', {name: 'Buscar'}))
    expect(await screen.findByText('Persona Prueba')).toBeInTheDocument()
    expect(buscarPersonasPorCi).toHaveBeenCalledWith('00123')
    fireEvent.click(
      screen.getByRole('button', {name: existente ? 'Abrir expediente' : 'Confirmar registro'})
    )
    const idsEsperados = [[123]]
    expect(abrir.mock.calls).toEqual(existente ? idsEsperados : [])
    expect((registrarExpediente as jest.Mock).mock.calls).toEqual(existente ? [] : idsEsperados)
    await waitFor(() => expect(registrado.mock.calls).toEqual(existente ? [] : idsEsperados))
  }
)

test('búsqueda sin coincidencias muestra un mensaje informativo', async () => {
  ;(buscarPersonasPorCi as jest.Mock).mockResolvedValue([])
  montar(<ExpedienteRegistro cerrar={jest.fn()} registrado={jest.fn()} />)
  fireEvent.change(screen.getByLabelText('Número de CI'), {target: {value: '123'}})
  fireEvent.click(screen.getByRole('button', {name: 'Buscar'}))
  expect(await screen.findByText('No se encontró una persona con ese CI.')).toBeInTheDocument()
  expect(screen.queryByRole('button', {name: 'Confirmar registro'})).not.toBeInTheDocument()
})

test('después de eliminar se actualizan el listado y el conteo del expediente', async () => {
  let cantidad = 1
  const conExpediente = {...persona, tiene_expediente: true, codigo_archivo: 98}
  ;(getAdministrativo as jest.Mock).mockImplementation(async () => ({
    ...conExpediente,
    cantidad_documentos: cantidad,
  }))
  ;(getExpediente as jest.Mock).mockImplementation(async () => ({
    persona: conExpediente,
    codigo_archivo: 98,
    cantidad_documentos: cantidad,
  }))
  ;(getDocumentos as jest.Mock).mockImplementation(async () => ({
    data: cantidad ? [documento] : [],
    pagination: {total: cantidad},
  }))
  ;(eliminarDocumento as jest.Mock).mockImplementation(async () => {
    cantidad = 0
    return {id: 100, persona_id: 123}
  })
  ;(Swal.fire as jest.Mock).mockImplementation(async (opciones) => ({
    isConfirmed: await opciones.preConfirm('Motivo de prueba'),
  }))
  const {invalidate} = montar(
    <MemoryRouter initialEntries={['/apps/archivo-central/123']}>
      <Routes>
        <Route
          path='/apps/archivo-central/:personaId'
          element={<ExpedienteDetalle modo='gestion' catalogos={catalogos} />}
        />
      </Routes>
    </MemoryRouter>
  )
  await abrirAcciones()
  fireEvent.click(screen.getByRole('button', {name: 'Eliminar documento'}))
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith('Documento eliminado correctamente.')
  )
  await screen.findByText(/No hay documentos en el expediente/)
  expect(screen.getByText('0', {selector: 'dd'})).toBeInTheDocument()
  expect(invalidate).toHaveBeenCalledWith(['archivo-central'], {}, {cancelRefetch: true})
  expect(getDocumentos).toHaveBeenCalledTimes(2)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test.each([
  {sobranDocumentos: false, paginaEsperada: 1},
  {sobranDocumentos: true, paginaEsperada: 2},
])(
  'tras la baja conserva filtros y usa la página $paginaEsperada',
  async ({sobranDocumentos, paginaEsperada}) => {
    let eliminado = false
    const primera = {...documento, id: 99, nombre: 'Resultado anterior'}
    const restante = {...documento, id: 101, nombre: 'Resultado restante'}
    ;(getDocumentos as jest.Mock).mockImplementation(
      async (_id: number, {page}: BusquedaDocumentos) => ({
        data:
          page === 1 ? [primera] : eliminado ? (sobranDocumentos ? [restante] : []) : [documento],
        pagination: {total: 50 + Number(!eliminado) + Number(sobranDocumentos)},
      })
    )
    ;(eliminarDocumento as jest.Mock).mockImplementation(async () => {
      eliminado = true
      return {id: 100}
    })
    ;(Swal.fire as jest.Mock).mockImplementation(async (opciones) => ({
      isConfirmed: await opciones.preConfirm('Motivo de prueba'),
    }))
    montar(<DocumentoLista personaId={123} modo='gestion' catalogos={catalogos} />)
    fireEvent.change(await screen.findByLabelText('Nombre o descripción'), {
      target: {value: 'filtro'},
    })
    await waitFor(() =>
      expect(getDocumentos).toHaveBeenLastCalledWith(
        123,
        expect.objectContaining({search: 'filtro'}),
        expect.any(AbortSignal)
      )
    )
    const siguiente = screen.getByRole('button', {name: 'Siguiente'})
    await waitFor(() => expect(siguiente).toBeEnabled())
    fireEvent.click(siguiente)
    await abrirAcciones()
    fireEvent.click(screen.getByRole('button', {name: 'Eliminar documento'}))
    expect(
      await screen.findByRole('button', {
        name: sobranDocumentos
          ? 'Acciones de Resultado restante'
          : 'Acciones de Resultado anterior',
      })
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.getByRole('button', {name: `Ir a la página ${paginaEsperada}`})
      ).toHaveAttribute('aria-current', 'page')
    )
    expect(getDocumentos).toHaveBeenLastCalledWith(
      123,
      expect.objectContaining({page: paginaEsperada, search: 'filtro'}),
      expect.any(AbortSignal)
    )
  }
)
