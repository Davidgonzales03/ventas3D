// Campos de ingresos y egresos (mismo tipo Movimiento en el backend).
export const CAMPOS_MOVIMIENTO = `
  id fecha motivo observacion estado totalUnidades fechaAnulacion motivoAnulacion
  usuario { id nombreCompleto } anuladoPor { id nombreCompleto }
  detalles { id cantidad control { id producto { id codigo nombre } almacen { id nombre } } }
`
