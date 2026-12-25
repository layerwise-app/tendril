import { cn } from '~/lib/utils';

/** The Layerwise badge, with the version that suits the background. */
export function PoweredBy({ className }: { className?: string }) {
  return (
    <a href='https://layerwise.app' target='_blank' rel='noopener noreferrer' className={cn('inline-block rounded-sm', className)}>
      <img src='https://layerwise.app/powered-by.png' alt='Powered by Layerwise' width={174} height={28} loading='lazy' className='h-7 w-[174px] dark:hidden' />
      <img src='https://layerwise.app/powered-by-dark.png' alt='Powered by Layerwise' width={174} height={28} loading='lazy' className='hidden h-7 w-[174px] dark:block' />
    </a>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('text-lg font-extrabold tracking-[-0.03em]', className)}>Tendril</span>;
}
