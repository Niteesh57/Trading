import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/misc';
import { toast } from '@/components/ui/sonner';
import { Field, FormError, PasswordInput } from '@/components/auth/parts/fields';

/** Change-password card used in the account workspace (min 6 characters, via AuthContext). */
export function PasswordSection({ email }) {
  const { changePassword } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    try {
      setIsUpdating(true);
      await changePassword(oldPassword, newPassword);
      setSuccess(true);
      toast.success('Password updated');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to change password.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div>
          <CardTitle>Change password</CardTitle>
          {email && (
            <CardDescription>
              For <span className="text-foreground">{email}</span>
            </CardDescription>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field id="acct-pwd-current" label="Current password">
            <PasswordInput
              id="acct-pwd-current"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              autoComplete="current-password"
              visible={false}
              required
            />
          </Field>
          <Field id="acct-pwd-new" label="New password" hint="At least 6 characters.">
            <PasswordInput
              id="acct-pwd-new"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              visible={showPwd}
              onToggle={() => setShowPwd((v) => !v)}
              required
            />
          </Field>
          <Field id="acct-pwd-confirm" label="Confirm new password">
            <PasswordInput
              id="acct-pwd-confirm"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              visible={showPwd}
              required
            />
          </Field>

          <FormError>{error}</FormError>
          {success && (
            <p role="status" className="flex items-center gap-1.5 text-[13px] text-gain">
              <CheckCircle2 className="size-3.5" />
              Password updated.
            </p>
          )}

          <Button type="submit" className="w-full" disabled={isUpdating}>
            {isUpdating ? (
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
  );
}

export default PasswordSection;
