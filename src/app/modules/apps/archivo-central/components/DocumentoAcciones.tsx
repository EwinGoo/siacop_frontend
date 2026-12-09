import {useId, useLayoutEffect, useRef} from 'react'
import {DataUtil} from '../../../../../_metronic/assets/ts/_utils'
import {
  MenuComponent,
  defaultMenuOptions,
} from '../../../../../_metronic/assets/ts/components/MenuComponent'
import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'

export const DocumentoAcciones = ({
  nombre,
  verDetalle,
  editar,
  reemplazar,
  eliminar,
  eliminando,
}: {
  nombre: string
  verDetalle: () => void
  editar?: () => void
  reemplazar?: {abrir: () => void; adjuntar: boolean}
  eliminar?: () => void
  eliminando: boolean
}) => {
  const id = `documento-acciones-${useId()}`
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const disparador = boton.current
    const contenido = panel.current
    if (!disparador || !contenido) return

    // MasterInit ya instala los eventos delegados. Solo se inicializa esta fila.
    const menu =
      MenuComponent.getInstance(contenido) ?? new MenuComponent(contenido, defaultMenuOptions)
    const sincronizar = () => {
      const abierto = menu.isItemSubShown(disparador)
      disparador.setAttribute('aria-expanded', String(abierto))
      contenido.setAttribute('aria-hidden', String(!abierto))
    }
    const observador = new MutationObserver(sincronizar)
    observador.observe(disparador, {attributes: true, attributeFilter: ['class']})
    // Popper puede asignar la posición después de que KTMenu abra el panel.
    observador.observe(contenido, {
      attributes: true,
      attributeFilter: ['class', 'data-popper-placement'],
    })
    sincronizar()

    return () => {
      observador.disconnect()
      menu.hide(disparador)
      // Esta versión conserva las referencias en un Map y carece de destroy público.
      DataUtil.store.delete(disparador)
      DataUtil.store.delete(contenido)
    }
  }, [])

  const cerrar = (devolverFoco: boolean) => {
    const disparador = boton.current
    if (!disparador) return
    MenuComponent.getInstance(disparador)?.hide(disparador)
    if (devolverFoco) disparador.focus()
  }

  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) cerrar(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && boton.current?.classList.contains('show')) {
          event.stopPropagation()
          event.preventDefault()
          cerrar(true)
        }
      }}
    >
      <button
        ref={boton}
        type='button'
        className='btn btn-light btn-active-light-primary btn-sm px-2 px-md-3 text-nowrap'
        data-kt-menu-trigger='click'
        data-kt-menu-placement='bottom-end'
        aria-label={`Acciones de ${nombre}`}
        aria-expanded={false}
        aria-controls={id}
      >
        <span className='d-md-none' aria-hidden='true'>
          <KTIcon iconName='dots-horizontal' className='fs-3 m-0' />
        </span>
        <span className='d-none d-md-inline'>
          Acciones <KTIcon iconName='down' className='fs-5 m-0' />
        </span>
      </button>
      <div
        ref={panel}
        id={id}
        className='menu menu-sub menu-sub-dropdown menu-column menu-rounded menu-gray-600 menu-state-bg-light-primary fw-bold fs-7 w-175px py-4'
        data-kt-menu='true'
        aria-hidden={true}
      >
        <div className='menu-item px-3'>
          <button
            type='button'
            className='menu-link btn btn-sm w-100 px-3 text-start'
            onClick={() => {
              cerrar(true)
              verDetalle()
            }}
          >
            <KTIcon iconName='eye' className='fs-5 me-2' />
            Ver detalle
          </button>
        </div>
        {editar && (
          <div className='menu-item px-3'>
            <button
              type='button'
              className='menu-link btn btn-sm w-100 px-3 text-start'
              onClick={() => {
                cerrar(true)
                editar()
              }}
            >
              <KTIcon iconName='pencil' className='fs-5 me-2' />
              Editar documento
            </button>
          </div>
        )}
        {reemplazar && (
          <div className='menu-item px-3'>
            <button
              type='button'
              className='menu-link btn btn-sm w-100 px-3 text-start'
              onClick={() => {
                cerrar(true)
                reemplazar.abrir()
              }}
            >
              <KTIcon iconName='file-up' className='fs-5 me-2' />
              {reemplazar.adjuntar ? 'Adjuntar PDF' : 'Reemplazar PDF'}
            </button>
          </div>
        )}
        {eliminar && (
          <>
            <div className='separator my-2' role='separator' />
            <div className='menu-item px-3'>
              <button
                type='button'
                className='menu-link btn btn-sm w-100 px-3 text-start text-danger'
                disabled={eliminando}
                onClick={() => {
                  cerrar(true)
                  eliminar()
                }}
              >
                <KTIcon iconName='trash' className='fs-5 me-2 text-danger' />
                Eliminar documento
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
