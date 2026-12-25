import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '~/lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,scale] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary/88',
        outline:
          'bg-transparent text-foreground shadow-[inset_0_0_0_1.5px_var(--input)] hover:bg-foreground/6',
        quiet: 'text-foreground hover:bg-foreground/7',
        danger:
          'bg-transparent text-destructive shadow-[inset_0_0_0_1.5px_var(--destructive)] hover:bg-destructive/10',
        soil: 'bg-soil-foreground text-soil hover:bg-soil-foreground/90',
        link: 'rounded-sm underline decoration-1 underline-offset-4 hover:decoration-2'
      },
      size: {
        md: 'h-11 px-5 text-[0.9375rem]',
        sm: 'h-9 px-3.5 text-sm',
        lg: 'h-13 px-7 text-base',
        square: 'size-11 text-lg',
        text: 'h-auto min-h-6 p-0 text-[length:inherit]'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      type={asChild ? undefined : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
