import {useRef, useState} from 'react'
import {Modal} from 'react-bootstrap'
import {toast} from 'react-toastify'
import {reemplazarDocumento} from '../core/requests'
import {Documento} from '../core/types'
import {CampoPdf, esquemaPdf} from './CampoPdf'

export const DocumentoReemplazo = ({
  documento,
  cerrar,
  reemplazado,
}: {
  documento: Documento
  cerrar: () => void
  reemplazado: () => Promise<void>
}) => {
  const adjuntar = documento.archivo.estado === 'sin_archivo'
  const [archivo, setArchivo] = useState<File | null>(null)
  const [errorArchivo, setErrorArchivo] = useState('')
  const [subiendo, setSubiendo] = useState(false)
  const [progreso, setProgreso] = useState<number | null>(null)
  const bloqueo = useRef(false)

  const reemplazar = async () => {
    if (bloqueo.current) return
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
      await reemplazado()
      toast.success(adjuntar ? 'PDF adjuntado correctamente.' : 'PDF reemplazado correctamente.')
      cerrar()
    } catch (fallo) {
      setErrorArchivo(
        fallo instanceof Error
          ? fallo.message
          : adjuntar
          ? 'No se pudo adjuntar el PDF.'
          : 'No se pudo reemplazar el PDF.'
      )
    } finally {
      bloqueo.current = false
      setSubiendo(false)
    }
  }

  return (
    <Modal
      show
      onHide={() => {
        if (!bloqueo.current) cerrar()
      }}
      keyboard={!subiendo}
      backdrop={subiendo ? 'static' : true}
      centered
      aria-labelledby='reemplazo-documento-titulo'
    >
      <Modal.Header closeButton={!subiendo} closeLabel='Cerrar'>
        <Modal.Title id='reemplazo-documento-titulo'>
          {adjuntar ? 'Adjuntar PDF' : 'Reemplazar PDF'}
        </Modal.Title>
      </Modal.Header>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void reemplazar()
        }}
      >
        <Modal.Body>
          <p className='fw-semibold text-break'>
            {documento.nombre ?? `Documento ${documento.id}`}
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
            <p className='d-flex align-items-center gap-2 text-muted mt-3 mb-0' role='status'>
              <span className='spinner-border spinner-border-sm text-primary' aria-hidden='true' />
              {progreso === null
                ? 'Preparando envío…'
                : progreso < 100
                ? `Subiendo PDF: ${progreso}%`
                : adjuntar
                ? 'Confirmando archivo…'
                : 'Confirmando reemplazo…'}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <button type='button' className='btn btn-light' disabled={subiendo} onClick={cerrar}>
            Cancelar
          </button>
          <button type='submit' className='btn btn-primary' disabled={subiendo}>
            {adjuntar ? 'Adjuntar PDF' : 'Confirmar reemplazo'}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  )
}
