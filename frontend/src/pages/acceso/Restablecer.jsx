import { motion, useAnimate } from 'motion/react'
import { Check, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'

import AvisoError from './AvisoError'
import EncabezadoAcceso from './EncabezadoAcceso'

const REQUISITOS = [
  { texto: 'Al menos 8 caracteres', cumple: (c) => c.length >= 8 },
  { texto: 'No solo números', cumple: (c) => c.length > 0 && !/^\d+$/.test(c) },
  { texto: 'Las dos coinciden', cumple: (c, r) => c.length > 0 && c === r },
]

/** Contraseña nueva desde el enlace del correo (/restablecer/:uid/:token). Al terminar queda con la sesión iniciada. */
export default function Restablecer() {
  const { uid, token } = useParams()
  const { restablecerPassword } = useAuth()
  const [formulario, animar] = useAnimate()
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const vencido = /no es válido|venció/.test(error)

  async function enviar(e) {
    e.preventDefault()
    if (!REQUISITOS.every((r) => r.cumple(clave, repetir))) {
      animar(formulario.current, { x: [0, -12, 10, -6, 0] }, { duration: 0.4 })
      return
    }
    setEnviando(true)
    setError('')
    try {
      const usuario = await restablecerPassword(uid, token, clave)
      toast.success('Contraseña actualizada', { description: `¡Hola de nuevo, ${usuario.nombreCompleto.split(' ')[0]}!` })
      // <SoloInvitados> lleva a la tienda o al panel al detectar la sesión
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <EncabezadoAcceso etiqueta="Recuperar acceso" titulo="Contraseña nueva" texto="Elige una contraseña que no uses en otros sitios." />
      <AvisoError mensaje={error} />
      {vencido ? (
        <Boton to="/recuperar" className="w-full">Pedir otro enlace</Boton>
      ) : (
        <form ref={formulario} onSubmit={enviar} noValidate className="space-y-4">
          <Campo etiqueta="Contraseña nueva" icono={KeyRound} tipo="password" autoComplete="new-password" autoFocus value={clave} onChange={(e) => setClave(e.target.value)} />
          <Campo etiqueta="Repite la contraseña" icono={KeyRound} tipo="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          <ul className="space-y-1.5">
            {REQUISITOS.map((r) => {
              const cumple = r.cumple(clave, repetir)
              return (
                <li key={r.texto} className={`flex items-center gap-2 text-xs transition-colors ${cumple ? 'text-emerald-300' : 'text-texto-tenue'}`}>
                  <motion.span animate={{ scale: cumple ? [1, 1.4, 1] : 1 }} className={`grid size-4 place-items-center rounded-full border ${cumple ? 'border-emerald-400 bg-emerald-400/20' : 'border-white/20'}`}>
                    {cumple && <Check className="size-3" />}
                  </motion.span>
                  {r.texto}
                </li>
              )
            })}
          </ul>
          <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">Guardar y entrar</Boton>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-texto-suave">¿La recordaste? <Link to="/ingresar" className="text-rojo-300 hover:underline">Ingresar</Link></p>
    </>
  )
}
