import { gql } from '@apollo/client'
import { useMutation } from '@apollo/client/react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, AtSign, MailCheck, Send } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'

import AvisoError from './AvisoError'
import EncabezadoAcceso from './EncabezadoAcceso'

const SOLICITAR = gql`mutation SolicitarRecuperacion($correo: String!) { solicitarRecuperacion(correo: $correo) }`

/** "Olvidé mi contraseña": pide el correo y envía el enlace. No revela si el correo está registrado. */
export default function Recuperar() {
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState('')
  const [solicitar, { loading }] = useMutation(SOLICITAR)

  async function enviar(e) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) {
      setError('Escribe el correo con el que te registraste.')
      return
    }
    setError('')
    try {
      await solicitar({ variables: { correo: correo.trim() } })
      setEnviado(correo.trim())
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  return (
    <AnimatePresence mode="wait">
      {enviado ? (
        <motion.div key="enviado" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
          <motion.div
            initial={{ y: -40, rotate: -20, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 12 }}
            className="mx-auto grid size-20 place-items-center rounded-full border border-emerald-400/40 bg-emerald-400/10"
          >
            <MailCheck className="size-9 text-emerald-300" />
          </motion.div>
          <h1 className="mt-6 text-3xl uppercase">Revisa tu correo</h1>
          <p className="mt-3 text-sm text-texto-suave">
            Si <b className="text-white">{enviado}</b> tiene una cuenta en EMSERTEC, te enviamos un enlace para elegir una contraseña nueva. Vale 1 hora.
          </p>
          <p className="mt-2 text-xs text-texto-tenue">¿No llega? Revisa la carpeta de spam o promociones.</p>
          <div className="mt-8 flex flex-col gap-3">
            <Boton to="/ingresar" className="w-full">Volver a ingresar</Boton>
            <Boton variante="fantasma" onClick={() => setEnviado('')} className="w-full">Usar otro correo</Boton>
          </div>
        </motion.div>
      ) : (
        <motion.div key="formulario" exit={{ opacity: 0, x: -30 }}>
          <EncabezadoAcceso etiqueta="Recuperar acceso" titulo="Olvidé mi contraseña" texto="Escribe tu correo y te enviaremos un enlace para elegir una nueva." />
          <AvisoError mensaje={error} />
          <form onSubmit={enviar} noValidate className="space-y-4">
            <Campo etiqueta="Correo" icono={AtSign} tipo="email" autoComplete="email" autoFocus value={correo} onChange={(e) => { setCorreo(e.target.value); setError('') }} />
            <Boton type="submit" tamano="lg" cargando={loading} className="w-full"><Send className="size-5" /> Enviar enlace</Boton>
          </form>
          <Link to="/ingresar" className="mt-6 inline-flex items-center gap-2 text-sm text-texto-suave hover:text-white"><ArrowLeft className="size-4" /> Volver a ingresar</Link>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
