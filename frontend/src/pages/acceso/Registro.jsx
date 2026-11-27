import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { ArrowRight, AtSign, Lock, Phone, ShieldCheck, User } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import { Escalonado, ItemEscalonado } from '@/components/animacion/Aparecer'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import { mensajeError } from '@/utilidades/errores'
import { esCelular, esCorreo, fuerzaPassword } from '@/utilidades/validacion'

import AvisoError from './AvisoError'
import EncabezadoAcceso from './EncabezadoAcceso'

const COLORES_FUERZA = ['bg-negro-600', 'bg-rojo-600', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500']

function MedidorFuerza({ password }) {
  const { puntaje, etiqueta } = fuerzaPassword(password)
  return (
    <AnimatePresence>
      {password && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden pt-2">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((nivel) => (
              <div key={nivel} className="h-1 flex-1 overflow-hidden bg-negro-700">
                <motion.div
                  className={`h-full ${COLORES_FUERZA[puntaje]}`}
                  initial={false}
                  animate={{ width: puntaje >= nivel ? '100%' : '0%' }}
                  transition={{ duration: 0.4, delay: nivel * 0.05 }}
                />
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-texto-tenue">Seguridad: <span className="font-bold text-texto-suave">{etiqueta}</span></p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function validar(datos) {
  return {
    nombre: datos.nombre.trim() ? undefined : 'Escribe tu nombre.',
    apellido: datos.apellido.trim() ? undefined : 'Escribe tu apellido.',
    correo: esCorreo(datos.correo) ? undefined : 'Escribe un correo válido.',
    celular: esCelular(datos.celular) ? undefined : 'Debe tener 8 dígitos y empezar con 6 o 7.',
    password: datos.password.length >= 8 ? undefined : 'Usa al menos 8 caracteres.',
    confirmar: datos.confirmar && datos.confirmar === datos.password ? undefined : 'Las contraseñas no coinciden.',
  }
}

export default function Registro() {
  const { registrarse } = useAuth()
  const [parametros] = useSearchParams()
  const [formulario, animar] = useAnimate()
  const [datos, setDatos] = useState({ nombre: '', apellido: '', correo: '', celular: '', password: '', confirmar: '' })
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)

  const cambiar = (campo) => (evento) => {
    setDatos((actual) => ({ ...actual, [campo]: evento.target.value }))
    setErrores((actual) => ({ ...actual, [campo]: undefined }))
  }

  async function enviar(evento) {
    evento.preventDefault()
    const nuevos = validar(datos)
    setErrores(nuevos)
    if (Object.values(nuevos).some(Boolean)) {
      animar(formulario.current, { x: [0, -10, 10, -6, 6, 0] }, { duration: 0.4 })
      return
    }

    setEnviando(true)
    setErrorGeneral('')
    try {
      const usuario = await registrarse({
        nombre: datos.nombre.trim(),
        apellido: datos.apellido.trim(),
        correo: datos.correo.trim(),
        celular: datos.celular.replace(/\s/g, ''),
        password: datos.password,
      })
      toast.success(`¡Bienvenido a EMSERTEC, ${usuario.cliente.nombre}!`, { description: 'Tu cuenta está lista.' })
    } catch (error) {
      setErrorGeneral(mensajeError(error))
      animar(formulario.current, { x: [0, -16, 14, -10, 8, -4, 0] }, { duration: 0.5 })
    } finally {
      setEnviando(false)
    }
  }

  const siguiente = parametros.get('siguiente')

  return (
    <>
      <EncabezadoAcceso etiqueta="Únete" titulo="Crear cuenta" texto="Compra, reserva preventas y sigue tus pedidos en tiempo real." />
      <AvisoError mensaje={errorGeneral} />
      <form ref={formulario} onSubmit={enviar} noValidate>
        <Escalonado className="space-y-4" intervalo={0.06}>
          <ItemEscalonado className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre" icono={User} autoComplete="given-name" autoFocus value={datos.nombre} onChange={cambiar('nombre')} error={errores.nombre} />
            <Campo etiqueta="Apellido" autoComplete="family-name" value={datos.apellido} onChange={cambiar('apellido')} error={errores.apellido} />
          </ItemEscalonado>
          <ItemEscalonado>
            <Campo etiqueta="Correo electrónico" icono={AtSign} tipo="email" autoComplete="email" value={datos.correo} onChange={cambiar('correo')} error={errores.correo} />
          </ItemEscalonado>
          <ItemEscalonado>
            <Campo etiqueta="Celular" icono={Phone} tipo="tel" inputMode="numeric" autoComplete="tel-national" maxLength={8} value={datos.celular} onChange={cambiar('celular')} error={errores.celular} ayuda="Lo usamos para coordinar tus entregas." />
          </ItemEscalonado>
          <ItemEscalonado>
            <Campo etiqueta="Contraseña" icono={Lock} tipo="password" autoComplete="new-password" value={datos.password} onChange={cambiar('password')} error={errores.password} />
            <MedidorFuerza password={datos.password} />
          </ItemEscalonado>
          <ItemEscalonado>
            <Campo etiqueta="Repite la contraseña" icono={ShieldCheck} tipo="password" autoComplete="new-password" value={datos.confirmar} onChange={cambiar('confirmar')} error={errores.confirmar} />
          </ItemEscalonado>
          <ItemEscalonado>
            <Boton type="submit" tamano="lg" cargando={enviando} className="mt-2 w-full">
              Crear mi cuenta <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
            </Boton>
          </ItemEscalonado>
        </Escalonado>
      </form>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-6 text-center text-sm text-texto-suave">
        ¿Ya tienes cuenta?{' '}
        <Link
          to={siguiente ? `/ingresar?siguiente=${encodeURIComponent(siguiente)}` : '/ingresar'}
          className="font-bold text-rojo-400 underline-offset-4 transition-colors hover:text-rojo-300 hover:underline"
        >
          Ingresar
        </Link>
      </motion.p>
    </>
  )
}
