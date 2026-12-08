import {useEffect, useRef, useState} from 'react'
import {toast} from 'react-toastify'
import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'
import {getPdfDocumento, reemplazarDocumento} from '../core/requests'
import {ErrorConsulta} from './EstadoConsulta'
import {Modal} from 'react-bootstrap'
import {Documento, ModoArchivo} from '../core/types'
import {fechaDocumento} from '../core/presentation'
import {CampoPdf, esquemaPdf} from './CampoPdf'

export const DocumentoVisor = ({
  documento,
  cerrar,
  modo,
  escriturasHabilitadas = false,
  reemplazado,
}: {
  documento: Documento | null
  cerrar: () => void
  modo: ModoArchivo
  escriturasHabilitadas?: boolean
  reemplazado?: () => void
}) => {
  const [reemplazo, setReemplazo] = useState(false)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [errorArchivo, setErrorArchivo] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [pdfVerificado, setPdfVerificado] = useState(false)
  const gestionHabilitada = modo === 'gestion' && escriturasHabilitadas
  const bloqueo = useRef(false)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [cargando, setCargando] = useState(false)
  const recurso = useRef<string | null>(null)
  const solicitud = useRef<AbortController | null>(null)
  useEffect(() => {
    setUrl(null)
    setError(null)
    setCargando(false)
    setReemplazo(false)
    setArchivo(null)
    setErrorArchivo('')
    setPdfVerificado(false)
    return () => {
      solicitud.current?.abort()
      if (recurso.current) URL.revokeObjectURL(recurso.current)
      recurso.current = null
    }
  }, [documento?.id])
  const disponible = pdfVerificado || documento?.archivo.estado === 'disponible'
  const puedeSolicitarPdf = disponible || documento?.archivo.estado === 'no_verificado'
  const obtener = async (accion: 'preview' | 'download') => {
    if (!documento || !puedeSolicitarPdf || bloqueo.current) return
    solicitud.current?.abort()
    const controller = new AbortController()
    solicitud.current = controller
    setCargando(true)
    setError(null)
    try {
      const blob = await getPdfDocumento(documento.id, accion, controller.signal)
      if (controller.signal.aborted) return
      setPdfVerificado(true)
      const nueva = URL.createObjectURL(blob)
      if (accion === 'preview') {
        if (recurso.current) URL.revokeObjectURL(recurso.current)
        recurso.current = nueva
        setUrl(nueva)
      } else {
        const enlace = document.createElement('a')
        enlace.href = nueva
        enlace.download = `documento-${documento.id}.pdf`
        document.body.appendChild(enlace)
        enlace.click()
        enlace.remove()
        setTimeout(() => URL.revokeObjectURL(nueva), 0)
      }
    } catch (fallo: unknown) {
      if (!controller.signal.aborted) setError(fallo)
    } finally {
      if (!controller.signal.aborted) setCargando(false)
    }
  }
  const reemplazar = async () => {
    if (!documento || bloqueo.current || !gestionHabilitada) return
    if (!archivo || !esquemaPdf.isValidSync(archivo)) {
      setErrorArchivo('Selecciona un PDF válido de hasta 20 MiB.')
      return
    }
    bloqueo.current = true
    setErrorArchivo('')
    setProgreso(null)
    setSubiendo(true)
    try {
      await reemplazarDocumento(documento.id, archivo, setProgreso)
      solicitud.current?.abort()
      if (recurso.current) URL.revokeObjectURL(recurso.current)
      recurso.current = null
      setUrl(null)
      setError(null)
      setPdfVerificado(true)
      setReemplazo(false)
      setArchivo(null)
      toast.success('PDF reemplazado correctamente.')
      reemplazado?.()
    } catch (fallo) {
      setErrorArchivo(fallo instanceof Error ? fallo.message : 'No se pudo reemplazar el PDF.')
    } finally {
      bloqueo.current = false
      setSubiendo(false)
    }
  }
  return (
    <Modal
      show={documento !== null}
      onHide={() => {
        if (!subiendo) cerrar()
      }}
      keyboard={!subiendo}
      backdrop={subiendo ? 'static' : true}
      size='lg'
      centered
      aria-labelledby='archivo-documento-titulo'
    >
      <Modal.Header closeButton={!subiendo} closeLabel='Cerrar detalle'>
        <Modal.Title id='archivo-documento-titulo'>
          {documento?.nombre ?? 'Detalle del documento'}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {documento && (
          <>
            <dl className='row mb-5'>
              <dt className='col-sm-4'>Categoría</dt>
              <dd className='col-sm-8'>{documento.categoria ?? 'Sin categoría'}</dd>
              <dt className='col-sm-4'>Descripción</dt>
              <dd className='col-sm-8 text-break'>{documento.descripcion ?? 'Sin descripción'}</dd>
              <dt className='col-sm-4'>Tipo de documento</dt>
              <dd className='col-sm-8'>{documento.tipo ?? 'Sin dato'}</dd>
              <dt className='col-sm-4'>Fecha de inicio</dt>
              <dd className='col-sm-8'>{fechaDocumento(documento.fecha_inicio)}</dd>
              <dt className='col-sm-4'>Fecha de fin</dt>
              <dd className='col-sm-8'>{fechaDocumento(documento.fecha_fin)}</dd>
              <dt className='col-sm-4'>Fecha de registro</dt>
              <dd className='col-sm-8'>{fechaDocumento(documento.fecha_registro)}</dd>
            </dl>
            {!disponible && (
              <div className='alert alert-info' role='status'>
                {documento.archivo.estado === 'historico_pendiente'
                  ? 'Este PDF histórico permanece en SIACOP2. Su visualización y descarga desde SIACOP V3 todavía no están disponibles.'
                  : documento.archivo.estado === 'sin_archivo'
                  ? 'Este documento no tiene un archivo digital registrado.'
                  : documento.archivo.estado === 'no_verificado'
                  ? 'Disponibilidad del PDF no verificada. Puedes intentar visualizarlo o descargarlo.'
                  : 'La visualización y descarga del PDF no están disponibles en este momento.'}
              </div>
            )}
            {error !== null && <ErrorConsulta error={error} />}
            {cargando && (
              <p className='d-flex align-items-center gap-2 text-muted' role='status'>
                <span
                  className='spinner-border spinner-border-sm text-primary'
                  aria-hidden='true'
                />
                Cargando PDF…
              </p>
            )}
            {url && (
              <iframe
                title='Vista previa del documento PDF'
                src={url}
                className='w-100 border rounded mb-5'
                style={{height: '60vh'}}
              />
            )}
            {gestionHabilitada && reemplazo && (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  void reemplazar()
                }}
              >
                <h3 className='fs-5 fw-semibold'>Reemplazar PDF</h3>
                <p className='text-muted'>
                  Solo se reemplazará el archivo PDF. Los demás datos del documento se conservarán.
                </p>
                <fieldset disabled={subiendo} aria-busy={subiendo}>
                  <CampoPdf
                    id='reemplazo-archivo'
                    archivo={archivo}
                    error={errorArchivo}
                    cambiar={(nuevo) => {
                      setArchivo(nuevo)
                      setErrorArchivo('')
                    }}
                  />
                </fieldset>
                {subiendo && (
                  <p className='d-flex align-items-center gap-2 text-muted mt-3' role='status'>
                    <span
                      className='spinner-border spinner-border-sm text-primary'
                      aria-hidden='true'
                    />
                    {progreso === null
                      ? 'Preparando envío…'
                      : progreso < 100
                      ? `Subiendo PDF: ${progreso}%`
                      : 'Confirmando reemplazo…'}
                  </p>
                )}
                <div className='d-flex gap-3 mt-4'>
                  <button
                    type='button'
                    className='btn btn-light'
                    disabled={subiendo}
                    onClick={() => {
                      setReemplazo(false)
                      setArchivo(null)
                      setErrorArchivo('')
                    }}
                  >
                    Cancelar reemplazo
                  </button>
                  <button type='submit' className='btn btn-primary' disabled={subiendo}>
                    Confirmar reemplazo
                  </button>
                </div>
              </form>
            )}
            {gestionHabilitada && !reemplazo && (
              <div className='d-flex flex-wrap gap-3'>
                <button
                  className='btn btn-light'
                  disabled={subiendo || cargando}
                  onClick={() => setReemplazo(true)}
                >
                  <KTIcon iconName='file-up' className='fs-2' />
                  Reemplazar PDF
                </button>
              </div>
            )}
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <button
          className='btn btn-light'
          disabled={!puedeSolicitarPdf || cargando || subiendo || reemplazo}
          onClick={() => {
            void obtener('preview')
          }}
        >
          <KTIcon iconName='eye' className='fs-2' />
          Visualizar PDF
        </button>
        <button
          className='btn btn-light-primary'
          disabled={!puedeSolicitarPdf || cargando || subiendo || reemplazo}
          onClick={() => {
            void obtener('download')
          }}
        >
          <KTIcon iconName='file-down' className='fs-2' />
          Descargar PDF
        </button>
        <button className='btn btn-light' disabled={subiendo} onClick={cerrar}>
          Cerrar
        </button>
      </Modal.Footer>
    </Modal>
  )
}
