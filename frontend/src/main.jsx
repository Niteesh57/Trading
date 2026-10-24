import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/glass-system.css'
import './styles/minimal-glass.css'
import { AuthProvider } from './context/AuthContext'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <AuthProvider>
    <App />
  </AuthProvider>
)

