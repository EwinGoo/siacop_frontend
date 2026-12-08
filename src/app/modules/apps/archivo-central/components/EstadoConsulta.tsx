import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'
import {ARCHIVO_LOGIN_URL} from '../../../../config/apiRoutes'
import {ArchivoApiError} from '../core/requests'
import {ListLoading} from '../../../components/loading/ListLoading'

export const Cargando = () => <ListLoading overlay={false} />
export const ErrorConsulta = ({error, reintentar}: {error: unknown; reintentar?: () => void}) => (
  <div className='alert alert-danger' role='alert'>
    <p className='mb-2'>
      {error instanceof Error ? error.message : 'No se pudo completar la consulta.'}
    </p>
    {error instanceof ArchivoApiError && error.status === 401 ? (
      <a href={ARCHIVO_LOGIN_URL} className='btn btn-sm btn-light-danger'>
        Iniciar sesión
      </a>
    ) : (
      reintentar && (
        <button type='button' className='btn btn-sm btn-light-danger' onClick={reintentar}>
          Reintentar
        </button>
      )
    )}
  </div>
)

export const SinResultados = ({mensaje, children}: {mensaje: string; children?: string}) => (
  <div className='text-center py-10' role='status'>
    <span className='symbol symbol-50px mb-3' aria-hidden='true'>
      <span className='symbol-label bg-light'>
        <KTIcon iconName='folder' className='fs-2x text-gray-500' />
      </span>
    </span>
    <p className='fw-semibold text-gray-800 mb-0'>{mensaje}</p>
    {children && <p className='text-muted fs-7 mt-1 mb-0'>{children}</p>}
  </div>
)
