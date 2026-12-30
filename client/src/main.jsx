import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import { Toaster } from 'react-hot-toast'
import { AppProvider, HAS_CLERK } from './context/Appcontext.jsx'

const tree = (
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <AppProvider>
      <App />
    </AppProvider>
    <Toaster
      toastOptions={{
        duration: 3000,
        style: {
          background: '#160f0b',
          color: '#faf6f0',
          border: '1px solid rgba(255, 244, 232, 0.16)',
          fontSize: '13px',
        },
      }}
    />
  </BrowserRouter>
)

createRoot(document.getElementById('root')).render(
  HAS_CLERK ? <ClerkProvider>{tree}</ClerkProvider> : tree
)
