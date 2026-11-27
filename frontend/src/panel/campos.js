// Campos GraphQL reutilizados por varias páginas del panel (el validador expande las constantes CAMPOS_*).

export const CAMPOS_ENTREGA = `
  id ventaId codigoVenta tipoEntrega estado metodoPago montoACobrar
  nombreReceptor telefonoReceptor departamentoEnvio ciudadEnvio direccionEnvio latitud longitud distanciaKm
  empresaTransportadora numeroGuia fechaEstimada fechaAsignacion fechaDespacho fechaEntrega observacion
  repartidor { id nombreCompleto } fotoPaqueteUrl evidenciaUrl comprobanteEnvioUrl
  seguimiento { clave titulo completado fecha }
  referencia horarioPreferido ciReceptor terminal { id nombre ciudad direccion } flota { id nombre telefono }
`

export const CAMPOS_PAGO = `id estado metodo monto fechaPago observacion comprobanteUrl referenciaBancaria gestionadoPor { id nombreCompleto }`
