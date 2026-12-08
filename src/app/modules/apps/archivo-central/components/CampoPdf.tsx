import * as Yup from 'yup'

const MAX_PDF = 20 * 1024 * 1024
export const esquemaPdf = Yup.mixed<File>()
  .required('Selecciona un PDF.')
  .test(
    'pdf',
    'Selecciona un PDF válido de hasta 20 MiB.',
    (file) =>
      !file ||
      (file.size > 0 &&
        file.size <= MAX_PDF &&
        /\.pdf$/i.test(file.name) &&
        (!file.type || file.type === 'application/pdf'))
  )

export const CampoPdf = ({
  id,
  archivo,
  error,
  cambiar,
}: {
  id: string
  archivo: File | null
  error?: string
  cambiar: (archivo: File | null) => void
}) => (
  <div>
    <label htmlFor={id} className='form-label required'>
      Archivo PDF
    </label>
    <input
      id={id}
      name='archivo'
      type='file'
      accept='.pdf,application/pdf'
      className={`form-control form-control-solid${error ? ' is-invalid' : ''}`}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-ayuda ${id}-error` : `${id}-ayuda`}
      onChange={(event) => cambiar(event.currentTarget.files?.[0] ?? null)}
    />
    <div id={`${id}-ayuda`} className='form-text'>
      PDF de hasta 20 MiB.
    </div>
    {archivo && (
      <p className='text-gray-700 mt-2 text-break'>
        {archivo.name} — {(archivo.size / (1024 * 1024)).toFixed(2)} MiB
      </p>
    )}
    {error && (
      <div id={`${id}-error`} className='invalid-feedback d-block' role='alert'>
        {error}
      </div>
    )}
  </div>
)
