import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authMessage, AuthPage } from '~/components/auth/auth-page';
import { Button } from '~/components/ui/button';
import { CodeInput } from '~/components/ui/code-input';
import { Field, FormError, Input } from '~/components/ui/field';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/forgot-password')({
  head: () => seo({ title: 'Reset your password · Tendril', noindex: true }),
  component: ForgotPasswordPage
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  const send = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.emailOtp.requestPasswordReset({ email });
      if (error) throw new Error(authMessage(error, 'The code couldn’t be sent. Try again in a few minutes.'));
    }
  });
  const reset = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.emailOtp.resetPassword({ email, otp: code, password });
      if (error) throw new Error(authMessage(error, 'The password couldn’t be changed. Send a new code and try again.'));
    },
    onSuccess: () => track('password_reset_completed'),
    onError: () => setCode('')
  });

  if (reset.isSuccess)
    return (
      <AuthPage title='New password saved' lead='Sign in with it to get back to your garden.'>
        <Button asChild size='lg'>
          <Link to='/sign-in'>Sign in</Link>
        </Button>
      </AuthPage>
    );
  if (send.isSuccess)
    return (
      <AuthPage
        title='Choose a new password'
        lead={
          <>
            If <span className='wrap-anywhere text-foreground'>{email}</span> has an account, a 6‑digit code is on its way. It works for 5 minutes.
          </>
        }
      >
        <form
          className='grid gap-5'
          onSubmit={(event) => {
            event.preventDefault();
            reset.mutate();
          }}
        >
          <CodeInput autoFocus value={code} invalid={!!reset.error} onChange={(value) => { setCode(value); reset.reset(); }} />
          <Field label='New password' htmlFor='password' hint='At least 8 characters.'>
            <Input id='password' type='password' autoComplete='new-password' required minLength={8} maxLength={128} value={password} onChange={(event) => { setPassword(event.target.value); reset.reset(); }} />
          </Field>
          <FormError>{reset.error?.message}</FormError>
          <Button type='submit' size='lg' disabled={code.length < 6 || reset.isPending}>
            {reset.isPending ? 'Saving' : 'Save the password'}
          </Button>
        </form>
        <Button variant='link' size='text' className='justify-self-start' onClick={() => { send.reset(); setCode(''); }}>
          Use a different email, or send a new code
        </Button>
      </AuthPage>
    );
  return (
    <AuthPage title='Reset your password' lead='Tell us your email, and we’ll send a 6‑digit code.'>
      <form
        className='grid gap-5'
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate();
        }}
      >
        <Field label='Email' htmlFor='email'>
          <Input id='email' type='email' autoComplete='email' required value={email} onChange={(event) => { setEmail(event.target.value); send.reset(); }} />
        </Field>
        <FormError>{send.error?.message}</FormError>
        <Button type='submit' size='lg' disabled={send.isPending}>
          {send.isPending ? 'Sending' : 'Send the code'}
        </Button>
      </form>
      <Link to='/sign-in' className='justify-self-start rounded-sm underline underline-offset-4'>
        Back to sign in
      </Link>
    </AuthPage>
  );
}
