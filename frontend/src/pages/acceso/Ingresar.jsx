import { motion, useAnimate } from 'motion/react'
import { ArrowRight, AtSign, Lock } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import { Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'

import AvisoError from './AvisoError'
import EncabezadoAcceso from './EncabezadoAcceso'

export default function Ingresar() {
  const { iniciarSesion } = useAuth()
  const [parametros] = useSearchParams()
  const [formulario, animar] = useAnimate()
  const [datos, setDatos] = useState({ identificador: '', password: '' })
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)

  const cambiar = (campo) => (evento) => {
    setDatos((actual) => ({ ...actual, [campo]: evento.target.value }))
    setErrores((actual) => ({ ...actual, [campo]: undefined }))
  }

  async function enviar(evento) {
    evento.preventDefault()
    const nuevos = {
      identificador: datos.identificador.trim() ? undefined : 'Escribe tu usuario o correo.',
      password: datos.password ? undefined : 'Escribe tu contraseña.',
    }
    setErrores(nuevos)
    if (nuevos.identificador || nuevos.password) return

    setEnviando(true)
    setErrorGeneral('')
    try {
      const usuario = await iniciarSesion(datos.identificador.trim(), datos.password)
      toast.success(`¡Hola, ${usuario.nombreCompleto.split(' ')[0]}!`, { description: 'Iniciaste sesión correctamente.' })
      // La redirección la hace <SoloInvitados> al detectar la sesión
    } catch (error) {
      setErrorGeneral(mensajeError(error))
      setDatos((actual) => ({ ...actual, password: '' }))
      animar(formulario.current, { x: [0, -16, 14, -10, 8, -4, 0] }, { duration: 0.5 })
    } finally {
      setEnviando(false)
    }
  }

  const siguiente = parametros.get('siguiente')
  const enlaceRegistro = siguiente ? `/registro?siguiente=${encodeURIComponent(siguiente)}` : '/registro'

  return (
    <>
      <EncabezadoAcceso
        etiqueta={siguiente ? 'Un paso más' : 'Bienvenido de vuelta'}
        titulo="Ingresar"
        texto={siguiente ? 'Inicia sesión para continuar donde te quedaste.' : 'Accede a tus pedidos, preventas y al panel de la tienda.'}
      />
      <AvisoError mensaje={errorGeneral} />
      <form ref={formulario} onSubmit={enviar} noValidate>
        <Escalonado className="space-y-4" intervalo={0.07}>
          <ItemEscalonado>
            <Campo etiqueta="Usuario o correo" icono={AtSign} autoComplete="username" autoFocus value={datos.identificador} onChange={cambiar('identificador')} error={errores.identificador} />
          </ItemEscalonado>
          <ItemEscalonado>
            <Campo etiqueta="Contraseña" icono={Lock} tipo="password" autoComplete="current-password" value={datos.password} onChange={cambiar('password')} error={errores.password} />
            <Link to="/recuperar" className="mt-2 inline-block text-xs text-texto-suave transition-colors hover:text-rojo-300">¿Olvidaste tu contraseña?</Link>
          </ItemEscalonado>
          <ItemEscalonado>
            <Boton type="submit" tamano="lg" cargando={enviando} className="mt-2 w-full">
              Ingresar <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
            </Boton>
          </ItemEscalonado>
        </Escalonado>
      </form>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-8">
        <div className="flex items-center gap-4 text-xs uppercase tracking-widest text-texto-tenue">
          <span className="h-px flex-1 bg-white/10" /> ¿Eres nuevo? <span className="h-px flex-1 bg-white/10" />
        </div>
        <Boton to={enlaceRegistro} variante="contorno" className="mt-4 w-full">Crear una cuenta</Boton>
        <p className="mt-6 text-center text-xs text-texto-tenue">¿Trabajas en EMSERTEC? Ingresa con tu usuario del personal.</p>
      </motion.div>
    </>
  )
}
