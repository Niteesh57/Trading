import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/theme/ThemeProvider';

/** Sonner ships its own light/dark styles; we only feed it the active theme. */
export function Toaster(props) {
  const { resolvedTheme } = useTheme();
  return <Sonner theme={resolvedTheme} position="bottom-right" closeButton {...props} />;
}

// eslint-disable-next-line react/only-export-components
export { toast } from 'sonner';
