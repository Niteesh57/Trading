import { useAuth } from '@/context/AuthContext';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AuthForm } from './parts/AuthForm';
import { BrandMark } from './parts/fields';

export default function AuthModal({ isOpen, onClose, initialTab = 'login' }) {
  const { isAuthenticated } = useAuth();

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm gap-6" showClose={isAuthenticated}>
        <DialogHeader className="items-center pr-0 text-center">
          <BrandMark className="mb-1" />
          <DialogTitle className="text-lg">Advanced Formula</DialogTitle>
          <DialogDescription className="text-[13px]">Sign in or create an account.</DialogDescription>
        </DialogHeader>
        <AuthForm
          idPrefix="auth-modal"
          initialTab={initialTab}
          withFullName
          autoFocus
          loginErrorFallback="Login failed. Please check your credentials."
          onSuccess={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
