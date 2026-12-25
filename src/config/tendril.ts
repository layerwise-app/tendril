/**
 * Everything that is a choice rather than code: species, flower colors,
 * limits, week start, day end, suggested habits, and the sample garden.
 * Change a value here and it changes everywhere in the app.
 */

export type StemHabit =
  | 'upright'
  | 'arching'
  | 'zigzag'
  | 'twining'
  | 'candelabra'
  | 'nodding'
  | 'leaning'
  | 'reed';
export type LeafShape =
  | 'oval'
  | 'needle'
  | 'coin'
  | 'heart'
  | 'lobed'
  | 'fan'
  | 'sickle'
  | 'paddle';
export type BloomShape =
  | 'bell'
  | 'daisy'
  | 'spike'
  | 'umbel'
  | 'cup'
  | 'star'
  | 'globe'
  | 'trumpet';

export type Species = {
  id: string;
  /** Common name, shown in the sans. */
  name: string;
  /** Invented botanical name, shown in the serif italic. */
  latin: string;
  /** One line for the species picker. */
  note: string;
  stem: StemHabit;
  leaf: LeafShape;
  bloom: BloomShape;
  /** Foliage tint: a shift toward blue (negative) or yellow (positive). */
  tint: number;
};

export const SPECIES = [
  {
    id: 'lanternwort',
    name: 'Lanternwort',
    latin: 'Lucerna pendula',
    note: 'Arches over and hangs small bells.',
    stem: 'arching',
    leaf: 'oval',
    bloom: 'bell',
    tint: 0
  },
  {
    id: 'moonpenny',
    name: 'Moonpenny',
    latin: 'Numella orbis',
    note: 'Round leaves on a zigzag stem, flat daisies.',
    stem: 'zigzag',
    leaf: 'coin',
    bloom: 'daisy',
    tint: 0.35
  },
  {
    id: 'comb-sedge',
    name: 'Comb sedge',
    latin: 'Scalaria recta',
    note: 'Straight, with needle leaves and a flower spike.',
    stem: 'reed',
    leaf: 'needle',
    bloom: 'spike',
    tint: -0.5
  },
  {
    id: 'heartbine',
    name: 'Heartbine',
    latin: 'Cordula volubilis',
    note: 'Twines upward with heart leaves and trumpets.',
    stem: 'twining',
    leaf: 'heart',
    bloom: 'trumpet',
    tint: 0.15
  },
  {
    id: 'candle-thistle',
    name: 'Candle thistle',
    latin: 'Pyrrhis candelabrum',
    note: 'Lifts lobed arms, each with a round head.',
    stem: 'candelabra',
    leaf: 'lobed',
    bloom: 'globe',
    tint: -0.25
  },
  {
    id: 'fanfoot',
    name: 'Fanfoot',
    latin: 'Flabellina tarda',
    note: 'Pleated fans and open umbels.',
    stem: 'leaning',
    leaf: 'fan',
    bloom: 'umbel',
    tint: 0.6
  },
  {
    id: 'sickleflower',
    name: 'Sickleflower',
    latin: 'Falcaria mitis',
    note: 'Nods at the tip, with curved leaves and stars.',
    stem: 'nodding',
    leaf: 'sickle',
    bloom: 'star',
    tint: -0.7
  },
  {
    id: 'paddle-lily',
    name: 'Paddle lily',
    latin: 'Remora erecta',
    note: 'Stands tall, with broad blades and deep cups.',
    stem: 'upright',
    leaf: 'paddle',
    bloom: 'cup',
    tint: 0.1
  }
] as const satisfies readonly Species[];

export type SpeciesId = (typeof SPECIES)[number]['id'];

export type FlowerColor = {
  id: string;
  name: string;
  /** Petal color on paper and at night. */
  day: string;
  night: string;
  /** Text color that reads on the petal color, for both themes. */
  onDay: string;
  onNight: string;
};

export const FLOWER_COLORS = [
  { id: 'poppy', name: 'Poppy', day: '#E4572E', night: '#FF8560', onDay: '#1B0A04', onNight: '#2A0D04' },
  { id: 'cornflower', name: 'Cornflower', day: '#4F74D9', night: '#8FAEFF', onDay: '#FFFFFF', onNight: '#0B1638' },
  { id: 'buttercup', name: 'Buttercup', day: '#F2B705', night: '#FFD35C', onDay: '#231A00', onNight: '#2B2000' },
  { id: 'peony', name: 'Peony', day: '#E78BA7', night: '#FFAFC6', onDay: '#2E0A17', onNight: '#36101E' },
  { id: 'iris', name: 'Iris', day: '#7D5BA6', night: '#BC9AEB', onDay: '#FFFFFF', onNight: '#1F0F33' },
  { id: 'clementine', name: 'Clementine', day: '#F08A24', night: '#FFB066', onDay: '#251100', onNight: '#2E1700' },
  { id: 'flax', name: 'Flax', day: '#6BB3D6', night: '#8FD4F2', onDay: '#06202C', onNight: '#07222E' },
  { id: 'beet', name: 'Beet', day: '#A8285A', night: '#EE6FA0', onDay: '#FFFFFF', onNight: '#310818' }
] as const satisfies readonly FlowerColor[];

export type ColorId = (typeof FLOWER_COLORS)[number]['id'];

export const LIMITS = {
  /** Habits in one garden, archived ones included. */
  habits: 50,
  /** Characters in one note. */
  note: 280,
  /** Characters in a habit name. */
  name: 60,
  unit: 16,
  /** Largest number a day can hold. */
  amount: 100_000,
  /** Longest gap for "every so many days". */
  interval: 90,
  /** Largest file the importer reads, in bytes. */
  importBytes: 20_000_000
} as const;

export const DEFAULTS = {
  /** 0 is Sunday, 1 is Monday. */
  weekStart: 0 as 0 | 1 | 6,
  /** Hour the day ends: 0 is midnight, 3 is 3:00 AM. */
  dayEnd: 0,
  /** Hours offered in Settings. */
  dayEndChoices: [0, 1, 2, 3, 4, 5, 6],
  sound: false,
  theme: 'system' as 'system' | 'light' | 'dark',
  reminderTime: '09:00'
};

/** How strength and growth behave. The app explains strength in 2 sentences. */
export const GROWTH = {
  /** Daily check-ins for strength to cover half the distance to 100 or 0. */
  strengthHalfLife: 14,
  /** Share of a week that has to be done for it to count as steady. */
  steadyWeek: 0.8,
  /** A flower opens every this many steady weeks in a row. */
  weeksPerFlower: 2,
  /** Weeks on one stem before the plant sends up another. */
  weeksPerStem: 26
};

export type Schedule =
  | { type: 'daily' }
  /** 0 is Sunday. */
  | { type: 'weekdays'; days: number[] }
  | { type: 'perWeek'; times: number }
  | { type: 'interval'; days: number };

export type HabitKind = 'check' | 'number' | 'timer' | 'avoid';

export type HabitDraft = {
  name: string;
  kind: HabitKind;
  /** Amount for numbers, minutes for timers. */
  goal?: number;
  unit?: string;
  schedule: Schedule;
  species: SpeciesId;
  color: ColorId;
};

/** One-tap ideas on the first screen and in the new habit form. */
export const SUGGESTED_HABITS: HabitDraft[] = [
  { name: 'Walk outside', kind: 'timer', goal: 20, schedule: { type: 'daily' }, species: 'heartbine', color: 'poppy' },
  { name: 'Drink water', kind: 'number', goal: 6, unit: 'glasses', schedule: { type: 'daily' }, species: 'paddle-lily', color: 'flax' },
  { name: 'Read', kind: 'number', goal: 10, unit: 'pages', schedule: { type: 'daily' }, species: 'lanternwort', color: 'cornflower' },
  { name: 'Write 3 lines', kind: 'check', schedule: { type: 'daily' }, species: 'moonpenny', color: 'buttercup' },
  { name: 'Lift weights', kind: 'check', schedule: { type: 'perWeek', times: 3 }, species: 'candle-thistle', color: 'beet' }
];

/**
 * How a sample habit's 120 days are generated. `keep` is the chance of doing
 * it on a scheduled day; `gaps` are stretches with nothing done, counted in
 * days before today; the generator is seeded, so the garden is always the same.
 */
export type SampleHabit = HabitDraft & {
  keep: number;
  /** Chance by weekday, Sunday first, multiplied with `keep`. */
  weekdays?: number[];
  gaps?: { from: number; to: number }[];
  /** Days since today that always count as done, for a streak. */
  streak?: number;
  notes?: { daysAgo: number; text: string }[];
};

export const SAMPLE = {
  days: 120,
  /** A trip, saved as a break for every habit, in days before today. */
  holiday: { from: 58, to: 49 },
  habits: [
    {
      name: 'Read 20 pages',
      kind: 'number',
      goal: 20,
      unit: 'pages',
      schedule: { type: 'daily' },
      species: 'lanternwort',
      color: 'cornflower',
      keep: 0.88,
      streak: 11,
      notes: [
        { daysAgo: 3, text: 'Finished the lighthouse chapter on the train.' },
        { daysAgo: 24, text: 'Started the new one. Slow first 50 pages.' }
      ]
    },
    {
      name: 'Stretch',
      kind: 'timer',
      goal: 10,
      schedule: { type: 'daily' },
      species: 'fanfoot',
      color: 'peony',
      keep: 0.72,
      weekdays: [0.7, 1.1, 1.1, 1, 0.8, 0.6, 0.9],
      gaps: [{ from: 34, to: 27 }],
      notes: [{ daysAgo: 26, text: 'Back at it after a sore week.' }]
    },
    {
      name: 'Practice cello',
      kind: 'timer',
      goal: 30,
      schedule: { type: 'perWeek', times: 4 },
      species: 'candle-thistle',
      color: 'beet',
      keep: 0.62,
      gaps: [{ from: 92, to: 84 }],
      notes: [
        { daysAgo: 6, text: 'The slow movement finally sits in 1 bow.' },
        { daysAgo: 40, text: 'New strings. Everything sounds bright.' }
      ]
    },
    {
      name: 'Walk outside',
      kind: 'check',
      schedule: { type: 'daily' },
      species: 'heartbine',
      color: 'poppy',
      keep: 0.94,
      streak: 23,
      notes: [{ daysAgo: 9, text: 'First frost on the canal path.' }]
    },
    {
      name: 'No phone in bed',
      kind: 'avoid',
      schedule: { type: 'daily' },
      species: 'sickleflower',
      color: 'iris',
      keep: 0.6,
      weekdays: [1, 1.2, 1.2, 1.1, 1, 0.5, 0.5],
      notes: [{ daysAgo: 12, text: 'Left the charger in the kitchen. It helps.' }]
    },
    {
      name: 'Water the real plants',
      kind: 'check',
      schedule: { type: 'interval', days: 3 },
      species: 'paddle-lily',
      color: 'clementine',
      keep: 0.9,
      notes: [{ daysAgo: 15, text: 'Fern moved to the north window.' }]
    },
    {
      name: 'Call Dad',
      kind: 'check',
      schedule: { type: 'weekdays', days: [0] },
      species: 'moonpenny',
      color: 'buttercup',
      keep: 0.9,
      notes: [{ daysAgo: 7, text: 'He found the old recipe box.' }]
    }
  ] satisfies SampleHabit[] as SampleHabit[]
};

export function speciesById(id: string): Species {
  return SPECIES.find((item) => item.id === id) ?? SPECIES[0];
}

export function colorById(id: string): FlowerColor {
  return FLOWER_COLORS.find((item) => item.id === id) ?? FLOWER_COLORS[0];
}
