import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { Field, FormError, PasswordInput } from './parts/fields';

export default function ChangePasswordModal({ isOpen, onClose }) {
  const { changePassword } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!oldPassword || !newPassword || !confirmPassword) {
      setError('Please fill out all fields.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    try {
      setIsSubmitting(true);
      await changePassword(oldPassword, newPassword);
      setSuccess(true);
      toast.success('Password updated');
      setTimeout(() => {
        onClose();
        setSuccess(false);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm gap-5">
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription className="text-[13px]">Use at least 6 characters.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <Field id="cpm-current" label="Current password">
            <PasswordInput
              id="cpm-current"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              autoComplete="current-password"
              visible={false}
              autoFocus
            />
          </Field>
          <Field id="cpm-new" label="New password">
            <PasswordInput
              id="cpm-new"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              visible={showPassword}
              onToggle={() => setShowPassword((v) => !v)}
            />
          </Field>
          <Field id="cpm-confirm" label="Confirm new password">
            <PasswordInput
              id="cpm-confirm"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              visible={showPassword}
            />
          </Field>

          <FormError>{error}</FormError>
          {success && (
            <p role="status" className="flex items-center gap-1.5 text-[13px] text-gain">
              <CheckCircle2 className="size-3.5" />
              Password updated.
            </p>
          )}

          <Button type="submit" className="mt-1 w-full" disabled={isSubmitting || success}>
            {isSubmitting ? (
              <>
                <Spinner className="text-current" />
                Updating…
              </>
            ) : (
              'Update password'
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
