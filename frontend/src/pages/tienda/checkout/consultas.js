import { gql } from '@apollo/client'

/** Departamentos con tarifa y terminales de buses (con las flotas que llegan) para el envío a otra ciudad. */
export const DESTINOS = gql`
  query DestinosEnvio {
    tarifasDepartamento { id departamento costo diasEstimados }
    terminales { id nombre departamento ciudad direccion flotas { id nombre telefono } }
  }
`
