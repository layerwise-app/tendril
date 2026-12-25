import { Link, useHydrated, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { garden } from '~/app/store';
import type { Account } from '~/app/idb';
import { belongsToAnother, connect, startSync } from '~/app/sync';
import { authClient } from '~/lib/auth-client';
import { SPECIMEN } from '~/core/grown';
import { PoweredBy, Wordmark } from '../brand';
import { PlantSvg } from '../garden/plant-svg';
import { Button } from '../ui/button';

/** The account pages: a form on paper, with 1 plant for company. */
export function AuthPage({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <div className='flex min-h-dvh flex-col'>
      <header className='flex h-16 items-center px-5 md:px-8'>
        <Link to='/' className='rounded-sm'>
          <Wordmark />
        </Link>
      </header>
      <main className='mx-auto grid w-full max-w-4xl flex-1 content-start gap-12 px-5 pt-4 md:grid-cols-[minmax(0,26rem)_1fr] md:content-stretch md:pt-12'>
        <div className='pb-10'>
          <h1 className='text-4xl font-extrabold tracking-[-0.035em] md:text-5xl'>{title}</h1>
          {lead ? <p className='mt-3 text-muted-foreground'>{lead}</p> : null}
          {/* Until the script runs, a submit would put the fields in the address. */}
          <fieldset disabled={!hydrated} className='mt-8 grid min-w-0 gap-5 [&:disabled_*]:opacity-100'>
            {children}
          </fieldset>
        </div>
        <PlantSvg growth={SPECIMEN} species='sickleflower' color='flax' upTo={96} width={380} height={470} className='hidden h-[470px] self-end justify-self-end md:block' />
      </main>
      <footer className='soil py-6'>
        <div className='mx-auto flex max-w-4xl px-5 flex-wrap items-center justify-between gap-4'>
          <Link to='/about' className='rounded-sm underline underline-offset-4'>
            How it works, and privacy
          </Link>
          <span className='dark'>
            <PoweredBy />
          </span>
        </div>
      </footer>
    </div>
  );
}

/** After any kind of sign-in: ties this device's garden to the account. */
export function useFinishSignIn() {
  const navigate = useNavigate();
  const [other, setOther] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const home = () => navigate({ to: '/' });

  const finish = async () => {
    setError('');
    await garden.open();
    const { data } = await authClient.getSession();
    if (!data) return setError('You’re signed in, but the account didn’t load. Check your connection and try again.');
    const account = { id: data.user.id, email: data.user.email, name: data.user.name, confirmed: data.user.emailVerified };
    if (belongsToAnother(account)) return setOther(account);
    await connect(account);
    startSync();
    await home();
  };
  const choose = async (replace: boolean) => {
    await connect(other!, { replace });
    startSync();
    await home();
  };

  const choice = other ? (
    <AuthPage title='2 gardens' lead={`This device holds a garden that was synced with another account. What should happen to it now that you’re signed in as ${other.email}?`}>
      <Button size='lg' onClick={() => void choose(false)}>
        Add it to this account
      </Button>
      <Button size='lg' variant='danger' onClick={() => void choose(true)}>
        Remove it from this device
      </Button>
      <p className='text-sm text-muted-foreground'>The other account keeps what it already has, either way.</p>
    </AuthPage>
  ) : null;
  return { finish, choice, error };
}

/** Better Auth's messages, in the app's own words where they matter. */
export function authMessage(error: { message?: string; status?: number; code?: string } | null, fallback: string): string {
  if (!error) return fallback;
  if (error.status === 429) return 'Too many tries. Wait a few minutes, then try again.';
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email and password don’t match an account.';
    case 'INVALID_OTP':
      return 'That code isn’t right. Check the newest email.';
    case 'OTP_EXPIRED':
      return 'That code ran out. Send a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'That code was tried too many times. Send a new one.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'There’s already an account with this email. Sign in instead.';
  }
  return error.status ? fallback : 'There’s no connection right now. Try again in a moment.';
}
