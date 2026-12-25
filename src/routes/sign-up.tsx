import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authMessage, AuthPage, useFinishSignIn } from '~/components/auth/auth-page';
import { Button } from '~/components/ui/button';
import { CodeInput } from '~/components/ui/code-input';
import { Field, FormError, Input } from '~/components/ui/field';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-up')({
  head: () => seo({ title: 'Create an account · Tendril', noindex: true }),
  component: SignUpPage
});

function SignUpPage() {
  const { finish, choice, error } = useFinishSignIn();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');

  const signUp = useMutation({
    mutationFn: async () => {
      const { error: failed } = await authClient.signUp.email({ name: name.trim(), email, password });
      if (failed) throw new Error(authMessage(failed, 'The account couldn’t be created. Try again.'));
      track('signup_completed', { method: 'password' });
      // Without this step, the first sign-in with a code would drop the password.
      await authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' }).catch(() => null);
    },
    onSuccess: () => setPassword('')
  });
  const confirm = useMutation({
    mutationFn: async () => {
      const { error: failed } = await authClient.emailOtp.verifyEmail({ email, otp: code });
      if (failed) throw new Error(authMessage(failed, 'That code didn’t work. Confirm later in Settings.'));
      await finish();
    },
    onError: () => setCode('')
  });

  if (choice) return choice;
  if (signUp.isSuccess)
    return (
      <AuthPage
        title='Confirm your email'
        lead={
          <>
            Your account is ready. Enter the 6‑digit code sent to <span className='wrap-anywhere text-foreground'>{email}</span>, so you can always get back in.
          </>
        }
      >
        <form
          className='grid gap-5'
          onSubmit={(event) => {
            event.preventDefault();
            if (code.length === 6) confirm.mutate();
          }}
        >
          <CodeInput autoFocus value={code} invalid={!!confirm.error} onChange={(value) => { setCode(value); confirm.reset(); }} />
          <FormError>{confirm.error?.message || error}</FormError>
          <Button type='submit' size='lg' disabled={code.length < 6 || confirm.isPending}>
            {confirm.isPending ? 'Checking' : 'Confirm'}
          </Button>
        </form>
        <Button variant='link' size='text' className='justify-self-start' onClick={() => void finish()}>
          Do this later
        </Button>
      </AuthPage>
    );
  return (
    <AuthPage title='Create an account' lead='It keeps 1 garden on all your devices. The habits you already have here come along.'>
      <form
        className='grid gap-5'
        onSubmit={(event) => {
          event.preventDefault();
          signUp.mutate();
        }}
      >
        <Field label='Name' htmlFor='name'>
          <Input id='name' autoComplete='name' required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label='Email' htmlFor='email'>
          <Input id='email' type='email' autoComplete='email' required value={email} onChange={(event) => { setEmail(event.target.value); signUp.reset(); }} />
        </Field>
        <Field label='Password' htmlFor='password' hint='At least 8 characters.'>
          <Input id='password' type='password' autoComplete='new-password' required minLength={8} maxLength={128} value={password} onChange={(event) => { setPassword(event.target.value); signUp.reset(); }} />
        </Field>
        <FormError>{signUp.error?.message || error}</FormError>
        <Button type='submit' size='lg' disabled={signUp.isPending}>
          {signUp.isPending ? 'Creating' : 'Create the account'}
        </Button>
      </form>
      <p className='text-muted-foreground'>
        Already have one?{' '}
        <Link to='/sign-in' className='rounded-sm text-foreground underline underline-offset-4'>
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
