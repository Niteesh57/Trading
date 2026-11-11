import { Card, CardContent } from '@/components/ui/card';
import { AuthForm } from './parts/AuthForm';
import { BrandMark } from './parts/fields';

export default function LoginScreen() {
  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-1 items-center justify-center overflow-y-auto bg-background px-4 py-8 sm:py-10">
      <Card className="w-full max-w-sm shadow-xs animate-in fade-in-0 zoom-in-95 duration-300">
        <CardContent className="flex flex-col gap-6 px-6 pt-7 pb-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <BrandMark />
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold tracking-tight">Sign in to Advanced Formula</h1>
              <p className="text-[13px] text-muted-foreground">Markets, charts and your watchlists in one place.</p>
            </div>
          </div>
          <AuthForm idPrefix="login" loginErrorFallback="Invalid username or password." />
        </CardContent>
      </Card>
    </div>
  );
}
