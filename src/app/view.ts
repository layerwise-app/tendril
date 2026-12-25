import { useSyncExternalStore } from 'react';
import { dayNumber, type Day } from '~/core/dates';
import type { HabitRecord } from '~/core/types';
import { firstDay, garden } from './store';

/**
 * The day being looked at. Kept outside React state because the garden redraws
 * on every step of a drag, and only what shows the day should follow along.
 */
let day: Day | null = null;
const listeners = new Set<() => void>();

let known: { habits: readonly HabitRecord[]; today: Day; first: Day } | null = null;
/** The first day there is something to look at. */
const first = (): Day => {
  const { habits, today } = garden.get();
  if (known?.habits !== habits || known.today !== today) known = { habits, today, first: firstDay(habits, today) };
  return known.first;
};

// A day can stop existing, as when the sample is undone. Then it's today again.
garden.subscribe(() => {
  if (day !== null && (day >= garden.get().today || day < first())) day = null;
});

export const viewDay = {
  get: (): Day => day ?? garden.get().today,
  isToday: () => day === null,
  /** `null` is today, and stays today when midnight passes. */
  set(next: Day | null) {
    const { today } = garden.get();
    const earliest = next === null || next >= first() ? next : first();
    const value = earliest !== null && earliest >= today ? null : earliest;
    if (value === day) return;
    day = value;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    const stop = garden.subscribe(listener);
    return () => {
      listeners.delete(listener);
      stop();
    };
  },
  /** Only the day, not every change to the garden. */
  onMove(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
};

export const useViewDay = (): Day =>
  useSyncExternalStore(viewDay.subscribe, viewDay.get, () => garden.getServer().today);

export const viewNumber = () => dayNumber(viewDay.get());

/* ---- Preferences of this device ---- */

export type DevicePreferences = { sound: boolean; layout: 'garden' | 'list' };
const KEY = 'tendril:device';
const initial: DevicePreferences = { sound: false, layout: 'garden' };
let device: DevicePreferences | null = null;
const deviceListeners = new Set<() => void>();

const readDevice = (): DevicePreferences => {
  if (!device) {
    try {
      device = { ...initial, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<DevicePreferences>) };
    } catch {
      device = initial;
    }
  }
  return device;
};

export function setDevice(patch: Partial<DevicePreferences>) {
  device = { ...readDevice(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(device));
  } catch {
    // Kept for this visit only.
  }
  for (const listener of deviceListeners) listener();
}

export const useDevice = (): DevicePreferences =>
  useSyncExternalStore(
    (listener) => {
      deviceListeners.add(listener);
      return () => deviceListeners.delete(listener);
    },
    readDevice,
    () => initial
  );
export const getDevice = readDevice;
