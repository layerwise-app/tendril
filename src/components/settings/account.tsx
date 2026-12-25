import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { authClient } from '~/lib/auth-client';
import { garden as store, useGarden } from '~/app/store';
import { syncNow } from '~/app/sync';
import { openSheet } from '~/app/ui';
import { authMessage } from '../auth/auth-page';
import { Button } from '../ui/button';
import { CodeInput } from '../ui/code-input';
import { Dialog } from '../ui/dialog';
import { Field, FormError, Input } from '../ui/field';

const clock = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const changes = (count: number) => `${count} ${count === 1 ? 'change' : 'changes'}`;

export function AccountSettings() {
  const { account, sync, pending, lastAccount } = useGarden();
  const [deleting, setDeleting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  if (!account)
    return (
      <div className='grid justify-items-start gap-4'>
        <p>
          Tendril works without an account, and nothing leaves this device. An account keeps the same garden on all your devices.
          {lastAccount ? ' This garden was synced before, and signing in picks up where it left off.' : ''}
        </p>
        <div className='flex flex-wrap gap-2.5'>
          <Button asChild>
            <Link to='/sign-in'>Sign in</Link>
          </Button>
          <Button asChild variant='outline'>
            <Link to='/sign-up'>Create an account</Link>
          </Button>
        </div>
      </div>
    );
  return (
    <div className='grid gap-5'>
      <div>
        <p className='font-semibold wrap-anywhere'>{account.email}</p>
        <p className='numerals text-muted-foreground' role='status'>
          {sync.state === 'done'
            ? sync.at
              ? `Synced. Last checked ${clock.format(sync.at)}.`
              : 'Synced.'
            : sync.state === 'busy'
              ? 'Syncing now.'
              : sync.state === 'waiting'
                ? pending
                  ? `${changes(pending)} waiting, saved here until there’s a connection.`
                  : 'Waiting for a connection. Everything is saved here.'
                : sync.state === 'signed-out'
                  ? 'Your sign-in ran out. Your garden is safe here; sign in again to keep syncing.'
                  : sync.state === 'failing'
                    ? `Sync is failing. ${sync.message} ${pending ? `${changes(pending)} ${pending === 1 ? 'is' : 'are'} saved here` : 'Everything is saved here'}, and Tendril keeps trying.`
                    : null}
        </p>
      </div>
      <div className='flex flex-wrap gap-2.5'>
        {sync.state === 'signed-out' ? (
          <Button asChild>
            <Link to='/sign-in'>Sign in again</Link>
          </Button>
        ) : (
          <Button variant='outline' disabled={sync.state === 'busy'} onClick={() => void syncNow()}>
            Sync now
          </Button>
        )}
        {account.confirmed ? null : (
          <Button variant='outline' onClick={() => setVerifying(true)}>
            Confirm email
          </Button>
        )}
        <Button variant='outline' onClick={() => openSheet({ type: 'sign-out' })}>
          Sign out
        </Button>
        <Button variant='danger' onClick={() => setDeleting(true)}>
          Delete account
        </Button>
      </div>
      {deleting ? <DeleteAccount onClose={() => setDeleting(false)} /> : null}
      {verifying ? <VerifyEmail email={account.email} onClose={() => setVerifying(false)} /> : null}
    </div>
  );
}

function VerifyEmail({ email, onClose }: { email: string; onClose: () => void }) {
  const [step, setStep] = useState<'ask' | 'code' | 'done'>('ask');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ error: { message?: string; status?: number } | null }>, next: typeof step) => {
    setBusy(true);
    setError('');
    const { error: failed } = await work().catch(() => ({ error: {} }));
    setBusy(false);
    if (failed) {
      setCode('');
      setError(authMessage(failed, 'That didn’t work. Try again in a moment.'));
    }
    else setStep(next);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open) return;
        if (step === 'done') void store.confirmEmail();
        onClose();
      }}
      title={step === 'done' ? 'Email confirmed' : 'Confirm your email'}
      description={step === 'ask' ? `A 6‑digit code goes to ${email}. Until it’s confirmed, signing in with a code on another device signs you out here and removes the password.` : step === 'code' ? `Enter the code sent to ${email}. It works for 5 minutes.` : 'You can always get back into this account.'}
    >
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 'ask') void run(() => authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' }), 'code');
          else if (step === 'code') void run(() => authClient.emailOtp.verifyEmail({ email, otp: code }), 'done');
          else {
            void store.confirmEmail();
            onClose();
          }
        }}
      >
        {step === 'code' ? <CodeInput value={code} onChange={setCode} autoFocus invalid={!!error} /> : null}
        <FormError>{error}</FormError>
        <Button type='submit' disabled={busy || (step === 'code' && code.length < 6)}>
          {step === 'ask' ? (busy ? 'Sending' : 'Send the code') : step === 'code' ? (busy ? 'Checking' : 'Confirm') : 'Close'}
        </Button>
      </form>
    </Dialog>
  );
}

export function SignOutDialog({ onClose }: { onClose: () => void }) {
  const { pending, habits } = useGarden();
  const [busy, setBusy] = useState(false);
  const leave = async (keep: boolean) => {
    setBusy(true);
    await authClient.signOut().catch(() => undefined);
    if (keep) await store.unlink();
    else await store.clearDevice();
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title='Sign out' description={`What should happen to the ${habits.length} ${habits.length === 1 ? 'habit' : 'habits'} on this device?`}>
      <div className='grid gap-3'>
        <Button size='lg' disabled={busy} onClick={() => void leave(true)}>
          Keep them on this device
        </Button>
        <Button size='lg' variant='danger' disabled={busy} onClick={() => void leave(false)}>
          Remove them from this device
        </Button>
        <p className='text-sm text-muted-foreground'>
          {pending
            ? `${changes(pending)} ${pending === 1 ? 'hasn’t' : 'haven’t'} reached your account yet. Removing now would lose ${pending === 1 ? 'it' : 'them'}.`
            : 'Your account has everything, so signing in brings the garden back either way.'}
        </p>
      </div>
    </Dialog>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title='Delete your account?'
      description='This erases your account and every habit, check, and note stored with it. It can’t be undone. The copy on this device stays until you erase it.'
    >
      <form
        className='grid gap-4'
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          try {
            const response = await fetch('/api/account', { method: 'DELETE' });
            if (!response.ok) throw new Error(response.status === 401 ? 'Sign in again first, then delete the account.' : 'The server couldn’t delete the account. Nothing was changed.');
            await authClient.signOut().catch(() => undefined);
            await store.unlink(true);
            onClose();
          } catch (failed) {
            setError(failed instanceof TypeError ? 'There’s no connection right now. Nothing was changed.' : (failed as Error).message);
            setBusy(false);
          }
        }}
      >
        <Field label='Type “delete” to confirm' htmlFor='confirm-delete'>
          <Input id='confirm-delete' autoComplete='off' autoCapitalize='none' value={text} onChange={(event) => setText(event.target.value)} />
        </Field>
        <FormError>{error}</FormError>
        <Button type='submit' variant='danger' disabled={busy || text.trim().toLowerCase() !== 'delete'}>
          {busy ? 'Deleting' : 'Delete everything'}
        </Button>
      </form>
    </Dialog>
  );
}
