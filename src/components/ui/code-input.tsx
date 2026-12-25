import { OTPInput, type SlotProps } from 'input-otp';
import { cn } from '~/lib/utils';

/** 6 boxes for an emailed code; pasting and autofill work. */
export function CodeInput(props: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const { invalid, ...rest } = props;
  return (
    <OTPInput
      {...rest}
      maxLength={6}
      autoComplete='one-time-code'
      aria-label='6-digit code'
      aria-invalid={invalid}
      containerClassName='flex w-full gap-2'
      render={({ slots }) => slots.map((slot, index) => <Slot key={index} {...slot} invalid={invalid} />)}
    />
  );
}

function Slot({ char, isActive, invalid }: SlotProps & { invalid?: boolean }) {
  return (
    <div
      className={cn(
        'numerals grid h-14 flex-1 place-items-center rounded-md bg-card text-2xl font-semibold shadow-[inset_0_0_0_1.5px_var(--input)]',
        isActive && 'shadow-[inset_0_0_0_2.5px_var(--ring)]',
        invalid && 'shadow-[inset_0_0_0_2px_var(--destructive)]'
      )}
    >
      {char}
    </div>
  );
}
