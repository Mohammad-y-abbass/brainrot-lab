import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Logo } from '@/components/ui/logo';
import { ApiError, api, errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { queries } from '@/lib/queries';

function loginError(error: Error): string {
  if (error instanceof ApiError && error.code === 'unauthorized') {
    return 'That password isn’t right. Try again.';
  }
  return errorMessage(error);
}

export function LoginPage() {
  useDocumentTitle('Sign in');
  const client = useQueryClient();
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: () => client.invalidateQueries({ queryKey: queries.status().queryKey }),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate(password);
  };
  return (
    <main className="px-gutter grid min-h-dvh place-items-center py-10">
      <div className="w-full max-w-sm">
        <Logo className="size-14" />
        <h1 className="mt-6 text-3xl">Welcome back</h1>
        <p className="mt-2 text-ink-soft">Enter the password for this Brainrot Lab server.</p>
        <form onSubmit={submit} className="mt-7 flex flex-col gap-5">
          <Field label="Password" error={login.error ? loginError(login.error) : undefined}>
            <Input
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-12 text-lg"
            />
          </Field>
          <Button
            variant="primary"
            size="lg"
            type="submit"
            loading={login.isPending}
            disabled={!password}
          >
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
