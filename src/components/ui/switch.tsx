import { Switch as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '~/lib/utils';

export function Switch({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className={cn(
        'relative h-8 w-14 shrink-0 rounded-full bg-input transition-colors data-[state=checked]:bg-primary',
        className
      )}
      {...props}
    >
      <Primitive.Thumb className='block size-6 translate-x-1 rounded-full bg-card transition-transform duration-300 ease-(--spring) data-[state=checked]:translate-x-7' />
    </Primitive.Root>
  );
}
