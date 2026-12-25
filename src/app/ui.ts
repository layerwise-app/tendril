import { useSyncExternalStore } from 'react';
import type { Day } from '~/core/dates';

/** The 1 dialog that can be open. */
export type Sheet =
  | { type: 'new' }
  | { type: 'edit'; habitId: string }
  | { type: 'day'; habitId: string; day: Day }
  | { type: 'keys' }
  | { type: 'sign-out' }
  | null;

let sheet: Sheet = null;
const listeners = new Set<() => void>();

export function openSheet(next: Sheet) {
  sheet = next;
  for (const listener of listeners) listener();
}
export const useSheet = (): Sheet =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => sheet,
    () => null
  );
export const isSheetOpen = () => sheet !== null;

/** Text for screen readers when something changes without moving focus. */
let said = '';
const hearing = new Set<() => void>();
export function say(text: string) {
  said = text;
  for (const listener of hearing) listener();
}
export const useSaid = (): string =>
  useSyncExternalStore(
    (listener) => {
      hearing.add(listener);
      return () => hearing.delete(listener);
    },
    () => said,
    () => ''
  );
