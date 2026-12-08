import {useRef, useState} from 'react'
import {Modal} from 'react-bootstrap'
import {toast} from 'react-toastify'
import {KTIcon} from '../../../../../_metronic/helpers/components/KTIcon'
import {useQueryClient} from 'react-query'
import {PersonaPorCi} from '../core/types'
import {ArchivoApiError, buscarPersonasPorCi, registrarExpediente} from '../core/requests'

export const ExpedienteRegistro = ({
  persona: personaInicial,
  cerrar,
  registrado,
  abrirExpediente,
}: {
  persona?: PersonaPorCi
  cerrar: () => void
  registrado: (personaId: number) => void
  abrirExpediente?: (personaId: number) => void
}) => {
  const client = useQueryClient()
  const bloqueo = useRef(false)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')
  const [ci, setCi] = useState('')
  const [resultados, setResultados] = useState<PersonaPorCi[] | null>(null)
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const [buscando, setBuscando] = useState(false)
  const persona = personaInicial ?? resultados?.find((item) => item.persona_id === seleccion)
  const ocupado = procesando || buscando
  const buscar = async () => {
    if (bloqueo.current || !ci.trim()) return
    bloqueo.current = true
    setBuscando(true)
    setResultados(null)
    setSeleccion(null)
    setError('')
    try {
      const personas = await buscarPersonasPorCi(ci.trim())
      setResultados(personas)
      if (personas.length === 1) setSeleccion(personas[0].persona_id)
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo buscar a la persona.')
    } finally {
      bloqueo.current = false
      setBuscando(false)
    }
  }
  const guardar = async () => {
    if (bloqueo.current || !persona || persona.tiene_expediente) return
    bloqueo.current = true
    setProcesando(true)
    setError('')
    try {
      await registrarExpediente(persona.persona_id)
      void client.invalidateQueries(['archivo-central'])
      toast.success('Expediente registrado correctamente.')
      registrado(persona.persona_id)
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo registrar el expediente.')
      if (fallo instanceof ArchivoApiError && fallo.status === 409) {
        setResultados(
          (actual) =>
            actual?.map((item) =>
              item.persona_id === persona.persona_id ? {...item, tiene_expediente: true} : item
            ) ?? null
        )
      }
      // Un conflicto puede significar que otra persona ya creó el expediente.
      void client.invalidateQueries(['archivo-central', 'persona', persona.persona_id])
    } finally {
      bloqueo.current = false
      setProcesando(false)
    }
  }
  return (
    <Modal
      show
      onHide={() => {
        if (!ocupado) cerrar()
      }}
      centered
      aria-labelledby='registrar-expediente-titulo'
      backdrop={ocupado ? 'static' : true}
      keyboard={!ocupado}
    >
      <Modal.Header closeButton={!ocupado} closeLabel='Cerrar registro'>
        <Modal.Title id='registrar-expediente-titulo'>Registrar expediente</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {!personaInicial && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void buscar()
            }}
          >
            <label htmlFor='expediente-ci' className='form-label required'>
              Número de CI
            </label>
            <div className='d-flex gap-2 mb-4'>
              <input
                id='expediente-ci'
                type='search'
                className='form-control form-control-solid'
                value={ci}
                maxLength={100}
                disabled={ocupado}
                onChange={(event) => {
                  setCi(event.target.value)
                  setResultados(null)
                  setSeleccion(null)
                  setError('')
                }}
              />
              <button
                className='btn btn-light-primary d-inline-flex align-items-center flex-shrink-0'
                type='submit'
                disabled={ocupado || !ci.trim()}
              >
                <KTIcon iconName='magnifier' className='fs-2' />
                Buscar
              </button>
            </div>
          </form>
        )}
        {buscando && (
          <p className='d-flex align-items-center gap-2 text-muted' role='status'>
            <span className='spinner-border spinner-border-sm text-primary' aria-hidden='true' />
            Buscando persona…
          </p>
        )}
        {resultados?.length === 0 && (
          <div className='alert alert-info mb-0' role='status'>
            No se encontró una persona con ese CI.
          </div>
        )}
        {resultados && resultados.length > 1 && (
          <div className='mb-4'>
            <label htmlFor='expediente-persona' className='form-label'>
              Selecciona una persona
            </label>
            <select
              id='expediente-persona'
              className='form-select form-select-solid'
              value={seleccion ?? ''}
              disabled={ocupado}
              onChange={(event) => setSeleccion(Number(event.target.value) || null)}
            >
              <option value=''>Selecciona una coincidencia</option>
              {resultados.map((item) => (
                <option key={item.persona_id} value={item.persona_id}>
                  {item.nombre_completo} ({item.ci} {item.expedido})
                </option>
              ))}
            </select>
          </div>
        )}
        {persona && (
          <div className='rounded bg-light p-4 mb-3'>
            <p className='fw-semibold text-gray-900 mb-1'>{persona.nombre_completo}</p>
            <p className='text-gray-700 mb-2'>
              CI: {persona.ci} {persona.expedido}
            </p>
            {persona.tiene_expediente ? (
              <span className='badge badge-light-success'>
                Expediente registrado
                {persona.codigo_archivo !== null ? ` · ${persona.codigo_archivo}` : ''}
              </span>
            ) : (
              <p className='mb-0'>
                Se creará su expediente digital. El código se asignará automáticamente.
              </p>
            )}
          </div>
        )}
        {error && (
          <div className='alert alert-danger' role='alert'>
            {error}
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <button className='btn btn-light' disabled={ocupado} onClick={cerrar}>
          Cancelar
        </button>
        {persona?.tiene_expediente && abrirExpediente && (
          <button className='btn btn-primary' onClick={() => abrirExpediente(persona.persona_id)}>
            Abrir expediente
          </button>
        )}
        {persona && !persona.tiene_expediente && (
          <button className='btn btn-primary' disabled={ocupado} onClick={() => void guardar()}>
            {procesando && (
              <span className='spinner-border spinner-border-sm me-2' aria-hidden='true' />
            )}
            {procesando ? 'Registrando…' : 'Confirmar registro'}
          </button>
        )}
      </Modal.Footer>
    </Modal>
  )
}
