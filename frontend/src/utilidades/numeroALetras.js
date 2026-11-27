// Monto en letras para la nota de compra: 1530.5 -> "Mil quinientos treinta 50/100 Bolivianos"

const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
  'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte',
  'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve']
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos']

function menosDeMil(n) {
  if (n === 0) return ''
  if (n === 100) return 'cien'
  const c = Math.floor(n / 100)
  const resto = n % 100
  let texto = CENTENAS[c]
  if (resto) {
    const parte = resto < 30 ? UNIDADES[resto] : `${DECENAS[Math.floor(resto / 10)]}${resto % 10 ? ` y ${UNIDADES[resto % 10]}` : ''}`
    texto = texto ? `${texto} ${parte}` : parte
  }
  return texto
}

function entero(n) {
  if (n === 0) return 'cero'
  const millones = Math.floor(n / 1_000_000)
  const miles = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes = []
  if (millones) partes.push(millones === 1 ? 'un millón' : `${menosDeMil(millones).replace(/uno$/, 'un')} millones`)
  if (miles) partes.push(miles === 1 ? 'mil' : `${menosDeMil(miles).replace(/uno$/, 'un').replace(/veintiuno$/, 'veintiún')} mil`)
  if (resto) partes.push(menosDeMil(resto))
  return partes.join(' ')
}

export function montoEnLetras(monto) {
  const valor = Math.round(Number(monto) * 100)
  const texto = entero(Math.floor(valor / 100))
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} ${String(valor % 100).padStart(2, '0')}/100 Bolivianos`
}
