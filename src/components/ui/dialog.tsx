import { Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '~/lib/utils';
import { Button } from './button';
import { CloseMark } from '../marks';

/** A sheet from the bottom on a phone, a centered card on a larger screen. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className='veil' />
        <Primitive.Content className={cn('sheet', className)} {...(description ? {} : { 'aria-describedby': undefined })}>
          <div className='mb-5 flex items-start justify-between gap-4'>
            <div className='grid gap-1.5'>
              <Primitive.Title className='text-2xl font-bold tracking-tight'>{title}</Primitive.Title>
              {description ? (
                <Primitive.Description className='text-muted-foreground'>{description}</Primitive.Description>
              ) : null}
            </div>
            <Primitive.Close asChild>
              <Button variant='quiet' size='square' aria-label='Close' className='-mt-1.5 -mr-2'>
                <CloseMark />
              </Button>
            </Primitive.Close>
          </div>
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

export const DialogClose = Primitive.Close;
