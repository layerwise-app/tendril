import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authMessage, AuthPage, useFinishSignIn } from '~/components/auth/auth-page';
import { Button } from '~/components/ui/button';
import { CodeInput } from '~/components/ui/code-input';
import { FormError } from '~/components/ui/field';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-in_/otp')({
  validateSearch: (search: Record<string, unknown>) => ({
    email: typeof search.email === 'string' ? search.email.trim() : ''
  }),
  beforeLoad: ({ search }) => {
    if (!search.email) throw redirect({ to: '/sign-in' });
  },
  head: () => seo({ title: 'Check your email · Tendril', noindex: true }),
  component: CodePage
});

function CodePage() {
  const { email } = Route.useSearch();
  const { finish, choice, error } = useFinishSignIn();
  const [code, setCode] = useState('');

  const verify = useMutation({
    mutationFn: async () => {
      const { error: failed } = await authClient.signIn.emailOtp({ email, otp: code });
      if (failed) throw new Error(authMessage(failed, 'That code didn’t work. Send a new one.'));
      track('login_completed', { method: 'email_code' });
      await finish();
    },
    // Empty boxes, so the next try starts clean.
    onError: () => setCode('')
  });
  const resend = useMutation({
    mutationFn: async () => {
      const { error: failed } = await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' });
      if (failed) throw new Error(authMessage(failed, 'The code couldn’t be sent. Try again in a few minutes.'));
    },
    onSuccess: () => {
      setCode('');
      verify.reset();
    }
  });

  if (choice) return choice;
  return (
    <AuthPage
      title='Check your email'
      lead={
        <>
          Enter the 6‑digit code sent to <span className='wrap-anywhere text-foreground'>{email}</span>. It works for 5 minutes.
        </>
      }
    >
      <form
        className='grid gap-5'
        onSubmit={(event) => {
          event.preventDefault();
          if (code.length === 6) verify.mutate();
        }}
      >
        <CodeInput autoFocus value={code} invalid={!!verify.error} onChange={(value) => { setCode(value); verify.reset(); }} />
        <FormError>{verify.error?.message || resend.error?.message || error}</FormError>
        <Button type='submit' size='lg' disabled={code.length < 6 || verify.isPending}>
          {verify.isPending ? 'Signing in' : 'Sign in'}
        </Button>
      </form>
      <div className='flex flex-wrap justify-between gap-3 text-[0.9375rem]'>
        <Button variant='link' size='text' disabled={resend.isPending} onClick={() => resend.mutate()}>
          {resend.isPending ? 'Sending' : resend.isSuccess ? 'Sent. Send another' : 'Send a new code'}
        </Button>
        <Link to='/sign-in' className='rounded-sm underline underline-offset-4'>
          Use a different email
        </Link>
      </div>
    </AuthPage>
  );
}
