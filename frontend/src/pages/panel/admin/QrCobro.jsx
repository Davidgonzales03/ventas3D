import { gql } from '@apollo/client'
import { useMutation, useQuery } from '@apollo/client/react'
import { motion } from 'motion/react'
import { AlertTriangle, CheckCircle2, Save } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { useAuth } from '@/auth/contexto'
import EncabezadoPanel from '@/components/panel/EncabezadoPanel'
import Seccion from '@/components/panel/Seccion'
import Boton from '@/components/ui/Boton'
import Campo from '@/components/ui/Campo'
import CampoArchivo from '@/components/ui/CampoArchivo'
import { mensajeError } from '@/utilidades/errores'
import { fechaHora } from '@/utilidades/estados'

const CAMPOS_QR = `titular entidad validoHasta imagenUrl vigente diasParaVencer actualizadoEn gestionadoPor { id nombreCompleto }`
const QR_PANEL = gql`query QrCobroPanel { qrCobro { ${CAMPOS_QR} } libelulaDisponible }`
const GUARDAR = gql`
  mutation GuardarQrCobro($titular: String!, $entidad: String!, $validoHasta: Date, $imagen: Upload) {
    guardarQrCobro(titular: $titular, entidad: $entidad, validoHasta: $validoHasta, imagen: $imagen) { ${CAMPOS_QR} }
  }
`

const fechaCorta = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' })

/** Cómo está el QR: vigente, por vencer o vencido. */
function EstadoQr({ qr }) {
  if (!qr.vigente) {
    return <Aviso tono="rojo" icono={AlertTriangle}>Venció el {fechaCorta(qr.validoHasta)}. Los clientes ya no lo ven: genera uno nuevo en tu app y súbelo.</Aviso>
  }
  if (qr.diasParaVencer !== null && qr.diasParaVencer <= 7) {
    const cuando = qr.diasParaVencer === 0 ? 'hoy' : `en ${qr.diasParaVencer} ${qr.diasParaVencer === 1 ? 'día' : 'días'}`
    return <Aviso tono="ambar" icono={AlertTriangle}>Vence {cuando} ({fechaCorta(qr.validoHasta)}). Reemplázalo antes para no cortar los cobros.</Aviso>
  }
  return (
    <Aviso tono="verde" icono={CheckCircle2}>
      Vigente{qr.validoHasta ? ` hasta el ${fechaCorta(qr.validoHasta)}` : ' (no vence)'}: los clientes lo ven al pagar.
    </Aviso>
  )
}

const TONOS = {
  rojo: 'border-rojo-500/40 bg-rojo-500/10 text-rojo-200',
  ambar: 'border-amber-400/40 bg-amber-400/10 text-amber-100',
  verde: 'border-emerald-400/30 bg-emerald-400/5 text-emerald-200',
}

function Aviso({ tono, icono: Icono, children }) {
  return <p className={`flex items-start gap-2 border p-3 text-sm ${TONOS[tono]}`}><Icono className="mt-0.5 size-4 shrink-0" />{children}</p>
}

/** Cargar o reemplazar el QR. Arranca con los datos guardados (se vuelve a montar cuando cambian). */
function FormularioQr({ qr }) {
  const [guardar, { loading: guardando }] = useMutation(GUARDAR, { refetchQueries: ['AlertaQrCobro', 'QrCobroPanel'] })
  const [titular, setTitular] = useState(qr?.titular ?? '')
  const [entidad, setEntidad] = useState(qr?.entidad ?? '')
  const [validoHasta, setValidoHasta] = useState(qr?.validoHasta ?? '')
  const [imagen, setImagen] = useState(null)

  async function enviar(e) {
    e.preventDefault()
    try {
      await guardar({ variables: { titular: titular.trim(), entidad: entidad.trim(), validoHasta: validoHasta || null, imagen } })
      toast.success('QR de cobro guardado')
    } catch (error) {
      toast.error(mensajeError(error))
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <CampoArchivo
        etiqueta={qr ? 'Imagen nueva del QR (opcional)' : 'Imagen del QR'}
        archivo={imagen}
        alElegir={setImagen}
        ayuda="Captura del QR de cobro de tu banco o billetera. JPG, PNG o WEBP, hasta 5 MB."
        alto="h-44"
      />
      <Campo etiqueta="A nombre de" value={titular} onChange={(e) => setTitular(e.target.value)} maxLength={120} ayuda="Tal como aparece en el QR: el cliente lo ve al pagar." />
      <Campo etiqueta="Banco o billetera (opcional)" value={entidad} onChange={(e) => setEntidad(e.target.value)} maxLength={60} ayuda="Por ejemplo: Yape, BNB, BCP." />
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-texto-tenue">Válido hasta (vacío si no vence)</span>
        <input type="date" value={validoHasta} onChange={(e) => setValidoHasta(e.target.value)} className="mt-1 w-full border border-white/10 bg-negro-950 p-3 text-sm text-white outline-none [color-scheme:dark] focus:border-rojo-500" />
      </label>
      <Boton type="submit" cargando={guardando} disabled={titular.trim().length < 3 || (!qr && !imagen)} className="w-full">
        <Save className="size-4" /> Guardar QR
      </Boton>
    </form>
  )
}

export default function QrCobro() {
  const { tienePermiso } = useAuth()
  const puedeEditar = tienePermiso('pagos.change_qrcobro')
  const { data, loading } = useQuery(QR_PANEL, { fetchPolicy: 'cache-and-network' })
  const qr = data?.qrCobro

  return (
    <>
      <EncabezadoPanel
        titulo="QR de cobro"
        texto="El QR que ven los clientes para pagar mientras Libélula no está configurada: pagan con la app de su banco y suben el comprobante, que se revisa en Pagos."
      />
      {data?.libelulaDisponible && (
        <div className="mb-6"><Aviso tono="verde" icono={CheckCircle2}>Libélula está activa: los clientes pagan con el QR del banco que ella genera. Este QR queda de respaldo y no se muestra.</Aviso></div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Seccion titulo="Lo que ve el cliente">
          {loading && !data ? (
            <div className="aspect-square animate-pulse bg-white/5" />
          ) : qr ? (
            <div className="space-y-4">
              <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className={`bg-white p-3 ${qr.vigente ? '' : 'opacity-40 grayscale'}`}>
                <img src={qr.imagenUrl} alt="QR de cobro de la tienda" className="mx-auto max-h-96 object-contain" />
              </motion.div>
              <EstadoQr qr={qr} />
              <p className="text-xs text-texto-tenue">
                A nombre de {qr.titular}{qr.entidad && ` · ${qr.entidad}`}. Actualizado el {fechaHora(qr.actualizadoEn)}
                {qr.gestionadoPor && ` por ${qr.gestionadoPor.nombreCompleto}`}.
              </p>
            </div>
          ) : (
            <Aviso tono="ambar" icono={AlertTriangle}>Todavía no hay QR: los clientes que eligen pagar con QR no saben a dónde transferir.</Aviso>
          )}
        </Seccion>

        {puedeEditar && (loading && !data ? null : (
          <Seccion titulo={qr ? 'Reemplazar o corregir' : 'Cargar QR'} retraso={0.05}>
            <FormularioQr key={qr?.actualizadoEn ?? 'nuevo'} qr={qr} />
          </Seccion>
        ))}
      </div>
    </>
  )
}
