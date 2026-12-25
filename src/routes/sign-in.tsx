import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { authMessage, AuthPage, useFinishSignIn } from '~/components/auth/auth-page';
import { Button } from '~/components/ui/button';
import { Field, FormError, Input } from '~/components/ui/field';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-in')({
  head: () => seo({ title: 'Sign in · Tendril', noindex: true }),
  component: SignInPage
});

function SignInPage() {
  const navigate = useNavigate();
  const { finish, choice, error } = useFinishSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [withPassword, setWithPassword] = useState(false);

  const signIn = useMutation({
    mutationFn: async () => {
      if (withPassword) {
        const { error: failed } = await authClient.signIn.email({ email, password });
        if (failed) throw new Error(authMessage(failed, 'Signing in didn’t work. Try again.'));
        track('login_completed', { method: 'password' });
        await finish();
        return;
      }
      const { error: failed } = await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' });
      if (failed) throw new Error(authMessage(failed, 'The code couldn’t be sent. Try again in a few minutes.'));
      await navigate({ to: '/sign-in/otp', search: { email } });
    }
  });

  if (choice) return choice;
  return (
    <AuthPage title='Sign in' lead='What’s already on this device joins the garden in your account. Nothing is dropped from either.'>
      <form
        className='grid gap-5'
        onSubmit={(event) => {
          event.preventDefault();
          signIn.mutate();
        }}
      >
        <Field label='Email' htmlFor='email'>
          <Input id='email' type='email' autoComplete='email' required value={email} onChange={(event) => { setEmail(event.target.value); signIn.reset(); }} />
        </Field>
        {withPassword ? (
          <Field label='Password' htmlFor='password'>
            <Input id='password' type='password' autoComplete='current-password' required value={password} onChange={(event) => { setPassword(event.target.value); signIn.reset(); }} />
          </Field>
        ) : null}
        <FormError>{signIn.error?.message || error}</FormError>
        <Button type='submit' size='lg' disabled={signIn.isPending}>
          {withPassword ? (signIn.isPending ? 'Signing in' : 'Sign in') : signIn.isPending ? 'Sending' : 'Email me a code'}
        </Button>
      </form>
      <div className='flex flex-wrap justify-between gap-x-6 gap-y-3 text-[0.9375rem]'>
        <Button variant='link' size='text' onClick={() => { setWithPassword(!withPassword); signIn.reset(); }}>
          {withPassword ? 'Use a code instead' : 'Use a password'}
        </Button>
        {withPassword ? (
          <Link to='/forgot-password' className='rounded-sm underline underline-offset-4'>
            Forgot your password?
          </Link>
        ) : null}
      </div>
      <p className='text-muted-foreground'>
        New here?{' '}
        <Link to='/sign-up' className='rounded-sm text-foreground underline underline-offset-4'>
          Create an account
        </Link>
      </p>
    </AuthPage>
  );
}
