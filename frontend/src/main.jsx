import './index.css'

import { ApolloProvider } from '@apollo/client/react'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { Toaster } from 'sonner'

import { clienteApollo } from '@/apollo/cliente'
import { AuthProvider } from '@/auth/AuthProvider'
import { router } from '@/router'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ApolloProvider client={clienteApollo}>
      <AuthProvider>
        {/* reducedMotion="user": quien activó "reducir movimiento" en su sistema ve animaciones mínimas */}
        <MotionConfig reducedMotion="user">
          <RouterProvider router={router} />
          <Toaster theme="dark" position="bottom-right" richColors closeButton toastOptions={{ className: 'font-sans' }} />
        </MotionConfig>
      </AuthProvider>
    </ApolloProvider>
  </StrictMode>,
)
