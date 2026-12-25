import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useEffect } from 'react';
import { Wordmark } from './brand';
import { Button } from './ui/button';

export function DefaultCatchBoundary({ error }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => console.error(error), [error]);
  return (
    <div className='grid min-h-dvh place-content-center justify-items-start gap-4 p-6'>
      <Wordmark />
      <h1 className='max-w-md text-4xl font-extrabold tracking-[-0.03em]'>Something broke on this page</h1>
      <p className='max-w-md text-muted-foreground'>Your garden is saved on this device and wasn’t touched. Try the page again, or go back to the garden.</p>
      <div className='flex flex-wrap gap-2.5'>
        <Button onClick={() => void router.invalidate()}>Try again</Button>
        <Button asChild variant='outline'>
          <a href='/'>Back to the garden</a>
        </Button>
      </div>
    </div>
  );
}
