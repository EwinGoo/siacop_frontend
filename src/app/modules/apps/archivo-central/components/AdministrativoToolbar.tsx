import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'
import {ModoArchivo} from '../core/types'

export const AdministrativoToolbar = ({
  search,
  codigo,
  setSearch,
  setCodigo,
  refrescar,
  actualizando,
  limpiar,
  modo,
  nuevo,
}: {
  search: string
  codigo: string
  setSearch: (value: string) => void
  setCodigo: (value: string) => void
  refrescar: () => void
  actualizando: boolean
  limpiar: () => void
  modo: ModoArchivo
  nuevo?: () => void
}) => (
  <div className='card-header border-0 pt-6 pb-3 flex-column align-items-stretch gap-4'>
    <h2 className='card-title fw-bold mb-0'>Expedientes</h2>
    <div className='d-flex flex-column flex-xl-row align-items-stretch gap-3'>
      <div
        className='d-flex flex-column flex-sm-row align-items-stretch gap-3 flex-grow-1'
        role='search'
        aria-label='Buscar expedientes'
      >
        <div className='position-relative flex-grow-1 min-w-0'>
          <span className='position-absolute top-50 translate-middle-y ms-6' aria-hidden='true'>
            <KTIcon iconName='magnifier' className='fs-1 text-gray-500' />
          </span>
          <label htmlFor='archivo-buscar' className='visually-hidden'>
            CI, nombres o apellidos
          </label>
          <input
            id='archivo-buscar'
            type='search'
            className='form-control form-control-solid h-45px ps-14 pe-12'
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
            placeholder='CI, nombres o apellidos'
          />
        </div>
        <div className='d-flex gap-3'>
          <label htmlFor='archivo-codigo' className='visually-hidden'>
            Código de expediente
          </label>
          <input
            id='archivo-codigo'
            className='form-control form-control-solid h-45px w-100 w-sm-150px'
            inputMode='numeric'
            pattern='[0-9]*'
            maxLength={10}
            value={codigo}
            onChange={(event) => setCodigo(event.target.value)}
            placeholder='Cód. expediente'
          />
          <button
            type='button'
            className='btn btn-icon btn-light w-45px h-45px flex-shrink-0'
            onClick={refrescar}
            disabled={actualizando}
            title='Actualizar tabla'
            aria-label='Actualizar tabla'
          >
            <KTIcon iconName='arrows-circle' className='fs-2' />
          </button>
        </div>
      </div>
      <div className='card-toolbar m-0 flex-wrap gap-2 justify-content-end'>
        <button className='btn btn-sm btn-light' type='button' onClick={limpiar}>
          Limpiar
        </button>
        {modo === 'gestion' && (
          <button className='btn btn-primary' type='button' disabled={!nuevo} onClick={nuevo}>
            <KTIcon iconName='plus' className='fs-2' />
            Nuevo expediente
          </button>
        )}
      </div>
    </div>
  </div>
)
