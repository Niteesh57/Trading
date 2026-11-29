import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/app.css';
import { ThemeProvider } from './theme/ThemeProvider';
import { TooltipProvider } from './components/ui/tooltip';
import { Toaster } from './components/ui/sonner';
import { AuthProvider } from './context/AuthContext';
import App from './App.jsx';
import { AssistantSurfaces } from './components/Assistant/AssistantSurfaces';

createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <TooltipProvider>
      <AuthProvider>
        <AssistantSurfaces><App /></AssistantSurfaces>
      </AuthProvider>
      <Toaster />
    </TooltipProvider>
  </ThemeProvider>
);
