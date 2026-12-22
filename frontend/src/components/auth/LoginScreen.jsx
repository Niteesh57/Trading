import { AuthForm } from './parts/AuthForm';
import { AuthHero } from './parts/AuthHero';
import { BrandMark } from './parts/fields';

/** Split sign-in page: animated product panel on the left (desktop only), form on the right. */
export default function LoginScreen() {
  return (
    <div className="relative isolate flex min-h-[calc(100dvh-56px)] flex-1 flex-col overflow-hidden bg-background lg:flex-row lg:p-3">
      <AuthHero className="hidden lg:flex lg:w-1/2" />
      {/* Phones and tablets: the same scene as a short banner above the form. */}
      <AuthHero compact className="mx-3 mt-3 flex h-56 shrink-0 sm:mx-auto sm:mt-6 sm:h-64 sm:w-full sm:max-w-md lg:hidden" />

      <div className="flex min-w-0 flex-1 items-start justify-center overflow-y-auto lg:items-center px-4 py-6 sm:py-10">
        <div className="flex w-full max-w-sm animate-in flex-col gap-6 fade-in-0 slide-in-from-bottom-1 duration-300">
          <div className="flex flex-col items-center gap-3 text-center">
            <BrandMark className="max-lg:hidden" />
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight">Sign in to Advanced Formula</h1>
              <p className="text-[13px] text-muted-foreground">Markets, charts and your watchlists in one place.</p>
            </div>
          </div>
          <AuthForm idPrefix="login" loginErrorFallback="Invalid username or password." />
        </div>
      </div>
    </div>
  );
}
