import { useState } from 'react';
import { ArrowLeft, Check, KeyRound, X } from 'lucide-react';
import { changeUserPassword } from '@/services/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/misc';
import { toast } from '@/components/ui/sonner';
import { PageHeader } from '@/components/shared';
import { Field, FormError, PasswordInput } from './parts/fields';

function Requirement({ met, children }) {
  return (
    <li className={cn('flex items-center gap-1.5', met ? 'text-gain' : 'text-muted-foreground')}>
      {met ? <Check className="size-3.5" /> : <X className="size-3.5" />}
      {children}
    </li>
  );
}

export default function ChangePasswordPage({ onBack, onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /\d/.test(newPassword);
  const hasSpecial = /[@$!%*?&#^()_+=-]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const isFormValid =
    currentPassword.length > 0 && hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial && passwordsMatch;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      await changeUserPassword(currentPassword, newPassword);
      toast.success('Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      if (onSuccess) setTimeout(onSuccess, 1500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update password. Please verify your current password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        icon={KeyRound}
        title="Change password"
        description="Update the password for your account."
        actions={
          onBack && (
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft />
              Back
            </Button>
          )
        }
      />

      <Card className="w-full max-w-md">
        <CardHeader>
          <div>
            <CardTitle>New password</CardTitle>
            <CardDescription>You'll stay signed in on this device.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <Field id="cpp-current" label="Current password">
              <PasswordInput
                id="cpp-current"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                autoComplete="current-password"
                visible={showCurrent}
                onToggle={() => setShowCurrent((v) => !v)}
                required
              />
            </Field>
            <Field id="cpp-new" label="New password">
              <PasswordInput
                id="cpp-new"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                autoComplete="new-password"
                visible={showNew}
                onToggle={() => setShowNew((v) => !v)}
                required
              />
            </Field>
            <Field id="cpp-confirm" label="Confirm new password">
              <PasswordInput
                id="cpp-confirm"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type new password"
                autoComplete="new-password"
                visible={showConfirm}
                onToggle={() => setShowConfirm((v) => !v)}
                required
              />
            </Field>

            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-[12px]" aria-label="Password requirements">
              <Requirement met={hasMinLength}>8+ characters</Requirement>
              <Requirement met={hasUpper}>Uppercase letter</Requirement>
              <Requirement met={hasLower}>Lowercase letter</Requirement>
              <Requirement met={hasNumber}>Number</Requirement>
              <Requirement met={hasSpecial}>Symbol (@$!%*?)</Requirement>
              <Requirement met={passwordsMatch}>Passwords match</Requirement>
            </ul>

            <FormError>{errorMsg}</FormError>

            <Button type="submit" className="w-full" disabled={!isFormValid || isSubmitting}>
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
        </CardContent>
      </Card>
    </div>
  );
}
