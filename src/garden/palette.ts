import { colorById, type FlowerColor } from '~/config/tendril';

/** Ink and flat color for a drawing. Night is its own set, not an inversion. */
export type Inks = {
  line: string;
  stem: string;
  /** Leaf tones from young to old, for a neutral species. */
  leaves: [string, string, string];
  soil: string;
  paper: string;
  petal: string;
  petalShade: string;
  eye: string;
};

type Theme = 'day' | 'night';
type RGB = [number, number, number];

const LEAVES: Record<Theme, [RGB, RGB, RGB]> = {
  day: [
    [150, 184, 106],
    [94, 145, 84],
    [52, 107, 73]
  ],
  night: [
    [140, 190, 160],
    [84, 146, 134],
    [52, 106, 112]
  ]
};
// Where a species' tint leans: toward blue-green, or toward yellow-green.
const COOL: Record<Theme, RGB> = { day: [58, 122, 112], night: [70, 118, 158] };
const WARM: Record<Theme, RGB> = { day: [172, 178, 72], night: [150, 184, 120] };

const mix = (a: RGB, b: RGB, amount: number): RGB => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount
];
const css = (color: RGB) => `rgb(${color.map(Math.round).join(',')})`;
const parse = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
];

const cache = new Map<string, Inks>();

export function inksFor(theme: Theme, color: string, tint: number): Inks {
  const key = `${theme}|${color}|${tint}`;
  let inks = cache.get(key);
  if (!inks) {
    const flower: FlowerColor = colorById(color);
    const petal = parse(theme === 'day' ? flower.day : flower.night);
    const lean = tint < 0 ? COOL[theme] : WARM[theme];
    const leaves = LEAVES[theme].map((tone) =>
      css(mix(tone, lean, Math.abs(tint) * 0.5))
    ) as [string, string, string];
    inks = {
      line: theme === 'day' ? '#1C3226' : '#B4CDC4',
      stem: theme === 'day' ? '#4C7A4E' : '#7FB59F',
      leaves,
      soil: theme === 'day' ? '#17382A' : '#0B1122',
      paper: theme === 'day' ? '#F5F3EA' : '#1A2138',
      petal: css(petal),
      petalShade: css(mix(petal, theme === 'day' ? [28, 50, 38] : [16, 20, 44], 0.28)),
      eye: theme === 'day' ? '#FBE9B0' : '#FFF3C4'
    };
    cache.set(key, inks);
  }
  return inks;
}
