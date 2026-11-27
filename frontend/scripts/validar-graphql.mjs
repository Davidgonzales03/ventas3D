// Valida cada documento gql`...` del frontend contra el schema real del backend (sin ejecutarlos).
// Uso: npm run validar:gql  (con el backend y "npm run dev" encendidos)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const frontend = process.argv[2] ?? process.cwd()
const require = createRequire(join(frontend, 'package.json'))
const { buildClientSchema, getIntrospectionQuery, parse, validate } = require('graphql')

const respuesta = await fetch('http://localhost:5173/graphql/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: getIntrospectionQuery() }),
})
const schema = buildClientSchema((await respuesta.json()).data)

function archivos(dir) {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    return statSync(ruta).isDirectory() ? archivos(ruta) : /\.(jsx?|mjs)$/.test(nombre) ? [ruta] : []
  })
}

const fuentes = archivos(join(frontend, 'src')).map((ruta) => ({ ruta, texto: readFileSync(ruta, 'utf8') }))

// Fragmentos de texto interpolados: export const CAMPOS_X = `...`
const constantes = {}
for (const { texto } of fuentes) {
  for (const [, nombre, valor] of texto.matchAll(/const (CAMPOS_[A-Z_]+) = `([^`]*)`/g)) constantes[nombre] = valor
}

let total = 0
let fallos = 0
for (const { ruta, texto } of fuentes) {
  for (const [, cuerpo] of texto.matchAll(/gql`([^`]*)`/g)) {
    total++
    const documento = cuerpo.replace(/\$\{(CAMPOS_[A-Z_]+)\}/g, (_, n) => constantes[n] ?? '')
    const nombre = documento.match(/(query|mutation)\s+(\w+)/)?.[2] ?? '(anónima)'
    const errores = validate(schema, parse(documento))
    if (errores.length) {
      fallos++
      console.log(`  FALLA ${nombre} (${ruta.replace(frontend, '')}):`)
      errores.forEach((e) => console.log('       ', e.message))
    } else {
      console.log(`  OK    ${nombre}`)
    }
  }
}
console.log(`\n${total} documentos, ${fallos} con errores`)
process.exit(fallos ? 1 : 0)
