import Hero from './Hero'
import { Categorias, Destacados, Experiencia3D, FranjaBeneficios } from './Secciones'

export default function Inicio() {
  return (
    <>
      <Hero />
      <FranjaBeneficios />
      <Categorias />
      <Experiencia3D />
      <Destacados />
    </>
  )
}
