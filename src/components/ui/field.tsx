import type { ComponentProps, ReactNode } from 'react';
import { cn } from '~/lib/utils';

const control =
  'w-full rounded-md bg-card text-base text-foreground shadow-[inset_0_0_0_1.5px_var(--input)] outline-none placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_2.5px_var(--ring)] aria-invalid:shadow-[inset_0_0_0_2px_var(--destructive)]';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-12 px-3.5', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-24 resize-y px-3.5 py-3', className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(control, 'h-12 px-3', className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-sm font-semibold', className)} {...props} />;
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid gap-2', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className='text-sm text-muted-foreground'>{hint}</p> : null}
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? (
    <p role='alert' className='text-sm font-medium text-destructive'>
      {children}
    </p>
  ) : null;
}
