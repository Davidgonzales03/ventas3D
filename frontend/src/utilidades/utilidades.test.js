import { describe, expect, it } from 'vitest'

import { calcularPeriodo } from '@/panel/periodos'
import { textoCSV } from '@/utilidades/csv'
import * as estados from '@/utilidades/estados'
import { formatoBs, formatoHoras, formatoPorcentaje } from '@/utilidades/formato'

describe('formato', () => {
  it('muestra bolivianos con separador de miles y coma decimal', () => {
    const texto = formatoBs('12500.5')
    expect(texto).toMatch(/Bs/)
    expect(texto).toMatch(/12\.500,50/)
  })

  it('trata vacío como cero', () => {
    expect(formatoBs(null)).toMatch(/0,00/)
    expect(formatoBs(undefined)).toMatch(/0,00/)
  })

  it('horas y porcentajes con un decimal', () => {
    expect(formatoHoras(27.44)).toBe('27,4 h')
    expect(formatoPorcentaje('87.5')).toBe('87,5 %')
  })
})

describe('CSV para Excel en español', () => {
  const columnas = [
    { titulo: 'Producto', csv: (f) => f.nombre },
    { titulo: 'Total (Bs)', csv: (f) => f.total },
    { titulo: 'Nota', csv: (f) => f.nota },
  ]

  it('separa con punto y coma, usa coma decimal y une líneas con CRLF', () => {
    const texto = textoCSV(columnas, [{ nombre: 'Mouse', total: 150.5, nota: null }])
    expect(texto).toBe('Producto;Total (Bs);Nota\r\nMouse;150,5;')
  })

  it('pone entre comillas lo que tiene ; comillas o saltos de línea', () => {
    const texto = textoCSV(columnas, [{ nombre: 'Monitor "Pro"; 27', total: 1, nota: 'línea 1\nlínea 2' }])
    expect(texto.split('\r\n')[1]).toBe('"Monitor ""Pro""; 27";1;"línea 1\nlínea 2"')
  })

  it('solo encabezado cuando no hay filas', () => {
    expect(textoCSV(columnas, [])).toBe('Producto;Total (Bs);Nota')
  })
})

describe('estados', () => {
  const mapas = Object.entries(estados).filter(([nombre, valor]) => nombre.startsWith('ESTADO_') && typeof valor === 'object')

  it.each(mapas)('%s: cada estado tiene texto y color', (_, mapa) => {
    for (const estado of Object.values(mapa)) {
      expect(estado.texto).toBeTruthy()
      expect(estado.color).toBeTruthy()
    }
  })

  it('los métodos de reembolso existen como métodos de pago (la caja los agrupa juntos)', () => {
    for (const metodo of Object.keys(estados.METODO_REEMBOLSO)) expect(estados.METODO_PAGO[metodo]).toBeTruthy()
  })
})

describe('períodos del dashboard', () => {
  const dias = (p) => (new Date(`${p.hasta}T12:00:00`) - new Date(`${p.desde}T12:00:00`)) / 86400000

  it('7 días terminan hoy y agrupan por día', () => {
    const p = calcularPeriodo('7')
    expect(dias(p)).toBe(6)
    expect(p.agrupacion).toBe('DIA')
  })

  it('12 meses agrupan por mes', () => {
    expect(calcularPeriodo('365').agrupacion).toBe('MES')
  })

  it('una clave desconocida usa 30 días', () => {
    const p = calcularPeriodo('no-existe')
    expect(p.clave).toBe('30')
    expect(dias(p)).toBe(29)
  })
})
