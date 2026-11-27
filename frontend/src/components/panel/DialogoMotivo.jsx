import { useState } from 'react'

import Boton from '@/components/ui/Boton'
import Dialogo from '@/components/ui/Dialogo'

/**
 * Confirmación que pide un motivo obligatorio (anular, rechazar…). `alConfirmar(motivo)` puede ser async;
 * el diálogo se cierra solo si termina sin error.
 */
export default function DialogoMotivo({ abierto, alCerrar, titulo, texto, etiqueta = 'Motivo', boton = 'Confirmar', alConfirmar, cargando }) {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')

  function cerrar() {
    setMotivo('')
    setError('')
    alCerrar()
  }

  async function confirmar() {
    if (!motivo.trim()) {
      setError('Escribe el motivo.')
      return
    }
    if ((await alConfirmar(motivo.trim())) !== false) cerrar()
  }

  return (
    <Dialogo
      abierto={abierto}
      alCerrar={cerrar}
      titulo={titulo}
      acciones={(
        <>
          <Boton variante="fantasma" onClick={cerrar}>Volver</Boton>
          <Boton cargando={cargando} onClick={confirmar}>{boton}</Boton>
        </>
      )}
    >
      {texto && <p>{texto}</p>}
      <label className="mt-4 block">
        <span className="text-xs uppercase tracking-widest text-texto-tenue">{etiqueta}</span>
        <textarea
          value={motivo}
          onChange={(e) => { setMotivo(e.target.value); setError('') }}
          rows={3}
          autoFocus
          className={`mt-1 w-full border bg-negro-950 p-3 text-sm text-white outline-none focus:border-rojo-500 ${error ? 'border-rojo-500' : 'border-white/10'}`}
        />
      </label>
      {error && <p className="mt-1 text-xs text-rojo-300">{error}</p>}
    </Dialogo>
  )
}
