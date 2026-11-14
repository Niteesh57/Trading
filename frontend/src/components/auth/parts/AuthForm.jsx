import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input, Spinner } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Field, FormError, PasswordInput } from './fields';

/**
 * Sign-in / create-account form shared by LoginScreen and AuthModal.
 *  - withFullName: show the optional full-name field on register (AuthModal).
 *  - loginErrorFallback: message used when login throws without a message.
 *  - onSuccess: called after a successful login/register.
 *  - idPrefix: keeps input ids unique when two forms could be mounted.
 */
export function AuthForm({
  initialTab = 'login',
  withFullName = false,
  loginErrorFallback = 'Invalid username or password.',
  onSuccess,
  autoFocus = false,
  idPrefix = 'auth',
}) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState(initialTab === 'register' ? 'register' : 'login');

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const id = (name) => `${idPrefix}-${name}`;
  const togglePassword = () => setShowPassword((v) => !v);

  const handleTabChange = (next) => {
    setTab(next);
    setError(null);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!loginIdentifier.trim() || !loginPassword.trim()) {
      setError('Please provide your username/email and password.');
      return;
    }
    try {
      setIsSubmitting(true);
      await login(loginIdentifier.trim(), loginPassword);
      onSuccess?.();
    } catch (err) {
      setError(err.message || loginErrorFallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!regUsername.trim() || !regEmail.trim() || !regPassword) {
      setError('Username, email, and password are required.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    try {
      setIsSubmitting(true);
      if (withFullName) {
        await register(regUsername.trim(), regEmail.trim(), regPassword, regFullName.trim());
      } else {
        await register(regUsername.trim(), regEmail.trim(), regPassword);
      }
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Tabs value={tab} onValueChange={handleTabChange} className="gap-5">
      <TabsList variant="pill" className="grid w-full grid-cols-2">
        <TabsTrigger value="login">Sign in</TabsTrigger>
        <TabsTrigger value="register">Create account</TabsTrigger>
      </TabsList>

      <TabsContent value="login">
        <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4" noValidate>
          <Field id={id('identifier')} label="Email or username">
            <Input
              id={id('identifier')}
              placeholder="you@example.com"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              autoComplete="username"
              autoFocus={autoFocus}
            />
          </Field>
          <Field id={id('password')} label="Password">
            <PasswordInput
              id={id('password')}
              placeholder="Enter password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              autoComplete="current-password"
              visible={showPassword}
              onToggle={togglePassword}
            />
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner className="text-current" />
                Signing in…
              </>
            ) : (
              <>
                Sign in
                <ArrowRight />
              </>
            )}
          </Button>
        </form>
      </TabsContent>

      <TabsContent value="register">
        <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4" noValidate>
          <Field id={id('username')} label="Username">
            <Input
              id={id('username')}
              placeholder="Choose a username"
              value={regUsername}
              onChange={(e) => setRegUsername(e.target.value)}
              autoComplete="username"
            />
          </Field>
          <Field id={id('email')} label="Email">
            <Input
              id={id('email')}
              type="email"
              placeholder="you@example.com"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              autoComplete="email"
            />
          </Field>
          {withFullName && (
            <Field id={id('fullname')} label="Full name (optional)">
              <Input
                id={id('fullname')}
                placeholder="Jane Doe"
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                autoComplete="name"
              />
            </Field>
          )}
          <Field id={id('new-password')} label="Password">
            <PasswordInput
              id={id('new-password')}
              placeholder="At least 6 characters"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              autoComplete="new-password"
              visible={showPassword}
              onToggle={togglePassword}
            />
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner className="text-current" />
                Creating account…
              </>
            ) : (
              <>
                Create account
                <ArrowRight />
              </>
            )}
          </Button>
        </form>
      </TabsContent>
    </Tabs>
  );
}

export default AuthForm;
