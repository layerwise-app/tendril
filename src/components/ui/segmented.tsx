import { RadioGroup } from 'radix-ui';
import { cn } from '~/lib/utils';

/** One choice out of a few. Arrow keys move between them. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(next) => onChange(next as T)}
      aria-label={label}
      className={cn('flex w-fit max-w-full flex-wrap gap-1 rounded-[1.375rem] bg-muted p-1', className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className='h-9 rounded-full px-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground data-[state=checked]:bg-selected data-[state=checked]:text-foreground data-[state=checked]:shadow-[0_1px_2px_rgb(0_0_0/0.14)]'
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
