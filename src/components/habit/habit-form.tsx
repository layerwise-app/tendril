import { useId, useState } from 'react';
import { DEFAULTS, FLOWER_COLORS, LIMITS, SPECIES, SUGGESTED_HABITS, type HabitDraft, type HabitKind, type Schedule } from '~/config/tendril';
import { WEEKDAYS } from '~/core/dates';
import { currentSchedule } from '~/core/history';
import { SPECIMEN } from '~/core/grown';
import type { Habit, HabitRecord } from '~/core/types';
import { garden, useGarden } from '~/app/store';
import { cn } from '~/lib/utils';
import { PlantSvg } from '../garden/plant-svg';
import { MinusMark, PlusMark } from '../marks';
import { Button } from '../ui/button';
import { Field, FormError, Input } from '../ui/field';
import { Segmented } from '../ui/segmented';

/** The next species and color nobody in the garden has yet. */
export function freshLook(habits: readonly Habit[]) {
  const next = <T extends { id: string }>(items: readonly T[], used: string[]) =>
    items.reduce((best, item) => {
      const count = (id: string) => used.filter((value) => value === id).length;
      return count(item.id) < count(best.id) ? item : best;
    }, items[0]!).id;
  return {
    species: next(SPECIES, habits.map((habit) => habit.species)) as Habit['species'],
    color: next(FLOWER_COLORS, habits.map((habit) => habit.color)) as Habit['color']
  };
}

export function plantHabit(draft: HabitDraft): string | null {
  return garden.addHabit({
    name: draft.name.trim(),
    kind: draft.kind,
    goal: draft.goal ?? 1,
    unit: draft.unit?.trim() ?? '',
    schedules: [{ from: garden.get().today, schedule: draft.schedule }],
    species: draft.species,
    color: draft.color,
    reminder: DEFAULTS.reminderTime
  });
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  id,
  label
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  id?: string;
  label: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * 100) / 100));
  return (
    <div className='flex items-center gap-1.5'>
      <Button variant='outline' size='square' aria-label={`Less, ${label}`} disabled={value <= min} onClick={() => { setText(null); onChange(clamp(value - step)); }}>
        <MinusMark />
      </Button>
      <Input
        id={id}
        inputMode='decimal'
        aria-label={label}
        className='numerals w-24 text-center font-semibold'
        value={text ?? String(value)}
        onChange={(event) => {
          setText(event.target.value);
          const next = Number(event.target.value.replace(',', '.'));
          if (event.target.value.trim() && Number.isFinite(next)) onChange(clamp(next));
        }}
        onBlur={() => setText(null)}
      />
      <Button variant='outline' size='square' aria-label={`More, ${label}`} disabled={value >= max} onClick={() => { setText(null); onChange(clamp(value + step)); }}>
        <PlusMark size={20} />
      </Button>
    </div>
  );
}

const KINDS: { value: HabitKind; label: string; hint: string }[] = [
  { value: 'check', label: 'Yes or no', hint: 'Press once when it’s done.' },
  { value: 'number', label: 'A number', hint: 'Count toward a goal, such as 20 pages.' },
  { value: 'timer', label: 'A timer', hint: 'Press to start, and it logs the minutes.' },
  { value: 'avoid', label: 'Avoid', hint: 'Check each day you stayed clear of it.' }
];

type Values = {
  name: string;
  kind: HabitKind;
  goal: number;
  unit: string;
  schedule: Schedule;
  species: Habit['species'];
  color: Habit['color'];
};

export function HabitForm({ habit, onDone }: { habit?: HabitRecord; onDone: (id?: string) => void }) {
  const { habits, preferences, today } = useGarden();
  const id = useId();
  const [touched, setTouched] = useState(false);
  const [values, setValues] = useState<Values>(() =>
    habit
      ? { name: habit.name, kind: habit.kind, goal: habit.goal, unit: habit.unit, schedule: currentSchedule(habit), species: habit.species, color: habit.color }
      : { name: '', kind: 'check', goal: 1, unit: '', schedule: { type: 'daily' }, ...freshLook(habits) }
  );
  const set = (patch: Partial<Values>) => setValues((old) => ({ ...old, ...patch }));
  const { schedule } = values;
  const full = !habit && habits.length >= LIMITS.habits;
  const unused = SUGGESTED_HABITS.filter((idea) => !habits.some((item) => item.name === idea.name));

  const submit = () => {
    setTouched(true);
    const name = values.name.trim();
    if (!name || full) return;
    if (!habit) {
      const created = plantHabit(values);
      if (created) onDone(created);
      return;
    }
    const patch: Partial<Habit> = { name, goal: values.goal, unit: values.unit.trim(), species: values.species, color: values.color };
    if (JSON.stringify(currentSchedule(habit)) !== JSON.stringify(schedule))
      // The new schedule starts today. Days before it keep the old one.
      patch.schedules = [...habit.schedules.filter((step) => step.from < today), { from: today, schedule }];
    garden.editHabit(habit.id, patch, `Edited ${name}`);
    onDone(habit.id);
  };

  const days = Array.from({ length: 7 }, (_, i) => (i + preferences.weekStart) % 7);

  return (
    <form
      className='grid gap-7'
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className='grid gap-3'>
        <Field label='What is it?' htmlFor={`${id}-name`}>
          <Input
            id={`${id}-name`}
            value={values.name}
            maxLength={LIMITS.name}
            placeholder='Read before bed'
            autoComplete='off'
            autoFocus={!habit}
            aria-invalid={touched && !values.name.trim()}
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>
        <FormError>
          {full
            ? `A garden holds ${LIMITS.habits} habits. Delete 1 to make room.`
            : touched && !values.name.trim()
              ? 'Give it a name first.'
              : null}
        </FormError>
        {!habit && !values.name && unused.length ? (
          <div className='flex flex-wrap gap-2'>
            {unused.map((idea) => (
              <Button
                key={idea.name}
                variant='outline'
                size='sm'
                onClick={() => set({ name: idea.name, kind: idea.kind, goal: idea.goal ?? 1, unit: idea.unit ?? '', schedule: idea.schedule })}
              >
                {idea.name}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {habit ? null : (
        <Field label='How do you track it?' hint={KINDS.find((kind) => kind.value === values.kind)!.hint}>
          <Segmented
            label='How do you track it?'
            value={values.kind}
            options={KINDS}
            onChange={(kind) => set({ kind, goal: kind === 'number' ? 10 : kind === 'timer' ? 20 : 1, unit: kind === 'number' ? values.unit || 'times' : '' })}
          />
        </Field>
      )}

      {values.kind === 'number' || values.kind === 'timer' ? (
        <div className='flex flex-wrap gap-x-4 gap-y-3'>
          <Field label='Daily goal' htmlFor={`${id}-goal`} hint={habit ? 'Days you already finished stay finished.' : undefined}>
            <div className='flex items-center gap-3'>
              <Stepper
                id={`${id}-goal`}
                label='daily goal'
                value={values.goal}
                min={0.1}
                max={LIMITS.amount}
                step={values.kind === 'timer' || values.goal >= 20 ? 5 : 1}
                onChange={(goal) => set({ goal })}
              />
              {values.kind === 'timer' ? <span>minutes</span> : null}
            </div>
          </Field>
          {values.kind === 'number' ? (
            <Field label='Unit' htmlFor={`${id}-unit`}>
              <Input id={`${id}-unit`} className='w-32' maxLength={LIMITS.unit} value={values.unit} placeholder='pages' onChange={(event) => set({ unit: event.target.value })} />
            </Field>
          ) : null}
        </div>
      ) : null}

      <Field label='When?' hint={habit ? 'A new schedule starts today. The days before keep the old one.' : undefined}>
        <Segmented
          className='max-sm:grid max-sm:w-full max-sm:grid-cols-2'
          label='When?'
          value={schedule.type}
          options={[
            { value: 'daily', label: 'Every day' },
            { value: 'weekdays', label: 'Certain days' },
            { value: 'perWeek', label: 'Times a week' },
            { value: 'interval', label: 'Every few days' }
          ]}
          onChange={(type) =>
            set({
              schedule:
                type === 'weekdays'
                  ? { type, days: [1, 2, 3, 4, 5] }
                  : type === 'perWeek'
                    ? { type, times: 3 }
                    : type === 'interval'
                      ? { type, days: 3 }
                      : { type: 'daily' }
            })
          }
        />
        {schedule.type === 'weekdays' ? (
          <div className='flex gap-1.5 pt-1' role='group' aria-label='Weekdays'>
            {days.map((day) => {
              const on = schedule.days.includes(day);
              return (
                <button
                  key={day}
                  type='button'
                  aria-pressed={on}
                  aria-label={WEEKDAYS[day]}
                  // At least 1 day stays chosen.
                  onClick={() => {
                    const next = on ? schedule.days.filter((item) => item !== day) : [...schedule.days, day].sort();
                    if (next.length) set({ schedule: { type: 'weekdays', days: next } });
                  }}
                  className={cn(
                    'grid size-11 place-items-center rounded-full text-sm font-semibold transition-colors',
                    on ? 'bg-primary text-primary-foreground' : 'shadow-[inset_0_0_0_1.5px_var(--input)] hover:bg-foreground/6'
                  )}
                >
                  {WEEKDAYS[day]!.slice(0, 2)}
                </button>
              );
            })}
          </div>
        ) : schedule.type === 'perWeek' ? (
          <div className='flex items-center gap-3 pt-1'>
            <Stepper label='times a week' value={schedule.times} min={1} max={7} onChange={(times) => set({ schedule: { type: 'perWeek', times: Math.round(times) } })} />
            <span>{schedule.times === 1 ? 'time' : 'times'} a week, any day</span>
          </div>
        ) : schedule.type === 'interval' ? (
          <div className='flex items-center gap-3 pt-1'>
            <span>Every</span>
            <Stepper label='days between' value={schedule.days} min={2} max={LIMITS.interval} onChange={(count) => set({ schedule: { type: 'interval', days: Math.round(count) } })} />
            <span>days</span>
          </div>
        ) : null}
      </Field>

      <fieldset className='grid gap-2'>
        <legend className='mb-2 text-sm font-semibold'>Which plant?</legend>
        <div className='grid grid-cols-4 gap-1.5'>
          {SPECIES.map((species) => {
            const on = values.species === species.id;
            return (
              <label
                key={species.id}
                className={cn(
                  'relative grid cursor-pointer justify-items-center rounded-md px-1 pt-2 pb-1.5 text-center has-focus-visible:outline-[2.5px] has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                  on ? 'bg-accent' : 'hover:bg-foreground/5'
                )}
              >
                <input type='radio' name={`${id}-species`} className='sr-only' checked={on} onChange={() => set({ species: species.id })} />
                <PlantSvg growth={SPECIMEN} species={species.id} color={values.color} upTo={62} width={100} height={128} className='h-32 w-25 max-w-full' />
                <span className='mt-1 text-[0.8125rem] leading-tight font-medium'>{species.name}</span>
              </label>
            );
          })}
        </div>
        <p className='text-sm text-muted-foreground'>
          <span className='latin text-base text-foreground'>{SPECIES.find((item) => item.id === values.species)!.latin}</span>
          {'. '}
          {SPECIES.find((item) => item.id === values.species)!.note}
        </p>
      </fieldset>

      <fieldset>
        <legend className='mb-3 text-sm font-semibold'>Flower color</legend>
        <div className='flex flex-wrap gap-2.5'>
          {FLOWER_COLORS.map((color) => (
            <label key={color.id} title={color.name} className='relative cursor-pointer'>
              <input type='radio' name={`${id}-color`} className='peer sr-only' checked={values.color === color.id} onChange={() => set({ color: color.id })} aria-label={color.name} />
              <span
                className='block size-10 rounded-full outline-offset-3 peer-checked:outline-[2.5px] peer-checked:outline-foreground peer-focus-visible:outline-[2.5px] peer-focus-visible:outline-ring'
                style={{ background: `light-dark(${color.day}, ${color.night})` }}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <Button type='submit' size='lg' disabled={full}>
        {habit ? 'Save' : 'Plant it'}
      </Button>
    </form>
  );
}
