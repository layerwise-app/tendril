/** The few hand-drawn marks the interface needs. Each one is an action. */
const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true
} as const;

export const TickMark = ({ size = 26 }: { size?: number }) => (
  <svg {...line} width={size} height={size} viewBox='0 0 24 24' strokeWidth={3}>
    <path className='tick' pathLength={1} d='M5 12.8c1.8 1.3 3.2 2.9 4.3 4.7C11.6 12.6 14.8 8.9 19.3 6.2' />
  </svg>
);
export const CloseMark = () => (
  <svg {...line} width={18} height={18} viewBox='0 0 18 18' strokeWidth={2.2}>
    <path d='M3 3.2 15 15M14.8 3 3.2 14.8' />
  </svg>
);
export const PlusMark = ({ size = 22 }: { size?: number }) => (
  <svg {...line} width={size} height={size} viewBox='0 0 22 22' strokeWidth={2.2}>
    <path d='M11 3.5v15M3.5 11h15' />
  </svg>
);
export const MinusMark = () => (
  <svg {...line} width={20} height={20} viewBox='0 0 22 22' strokeWidth={2.2}>
    <path d='M4 11h14' />
  </svg>
);
export const PlayMark = () => (
  <svg width={20} height={20} viewBox='0 0 20 20' fill='currentColor' aria-hidden>
    <path d='M6 3.6c0-.8.9-1.3 1.6-.9l9 6.3c.6.4.6 1.4 0 1.8l-9 6.3c-.7.5-1.6 0-1.6-.9z' />
  </svg>
);
export const BackMark = () => (
  <svg {...line} width={20} height={20} viewBox='0 0 20 20' strokeWidth={2.2}>
    <path d='M12.5 4 6.5 10l6 6' />
  </svg>
);
export const NextMark = () => (
  <svg {...line} width={20} height={20} viewBox='0 0 20 20' strokeWidth={2.2}>
    <path d='m7.5 4 6 6-6 6' />
  </svg>
);
export const GripMark = () => (
  <svg {...line} width={20} height={20} viewBox='0 0 20 20' strokeWidth={2}>
    <path d='M4 7h12M4 13h12' />
  </svg>
);
/** The blot a bulb fills with. Its edge is uneven, like ink in paper. */
export const InkBlot = () => (
  <svg className='ink' viewBox='-50 -50 100 100' aria-hidden>
    <path
      fill='currentColor'
      d='M2-49C15-50 22-41 31-37 41-32 48-22 48-10 48-1 51 9 46 20 42 30 36 35 28 41 19 47 9 47-1 49-12 50-21 44-30 39-39 33-44 26-47 15-50 5-47-3-48-13-48-24-40-32-31-38-21-45-11-48 2-49Z'
    />
  </svg>
);
