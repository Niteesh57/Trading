import { AuthForm } from './parts/AuthForm';
import { AuthHero } from './parts/AuthHero';
import { BrandMark } from './parts/fields';

/** Split sign-in page: animated product panel on the left (desktop only), form on the right. */
export default function LoginScreen() {
  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-1 bg-background lg:p-3">
      <AuthHero className="hidden lg:flex lg:w-1/2" />

      <div className="flex min-w-0 flex-1 items-center justify-center overflow-y-auto px-4 py-8 sm:py-10">
        <div className="flex w-full max-w-sm animate-in flex-col gap-6 fade-in-0 slide-in-from-bottom-1 duration-300">
          <div className="flex flex-col items-center gap-3 text-center">
            <BrandMark />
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
