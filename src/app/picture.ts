import { speciesById } from '~/config/tendril';
import { dayFrom, formatDate, formatMonthShort, dayNumber, type Day } from '~/core/dates';
import type { History } from '~/core/history';
import type { HabitRecord } from '~/core/types';
import { inksFor } from '~/garden/palette';
import { drawVine } from '~/garden/vine';

/** The vines as a PNG for sharing, drawn at 2x. */
export async function vinePicture(items: { habit: HabitRecord; history: History }[], from: Day, days: number, theme: 'day' | 'night'): Promise<Blob | null> {
  const sans = '"Schibsted Grotesk Variable"';
  const serif = '"Newsreader Variable"';
  await Promise.all([document.fonts.load(`800 40px ${sans}`), document.fonts.load(`500 20px ${sans}`), document.fonts.load(`italic 420 22px ${serif}`)]);
  const margin = 72;
  const width = 1440;
  const single = items.length === 1;
  const row = single ? 420 : items.length <= 8 ? 182 : 142;
  const amp = row - 92;
  const top = 168;
  // Browsers cap how large a canvas can be, so many vines are drawn at 1x.
  const height = top + row * items.length + 84;
  const scale = height * 2 > 8000 ? 1 : 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.scale(scale, scale);
  const base = inksFor(theme, 'poppy', 0);
  const text = theme === 'day' ? '#17281f' : '#e8ebe1';
  const quiet = theme === 'day' ? '#526157' : '#a7b2c8';
  pen.fillStyle = theme === 'day' ? '#f5f3ea' : '#171e33';
  pen.fillRect(0, 0, width, height);
  const start = dayNumber(from);
  const last = dayFrom(start + days - 1);
  pen.fillStyle = text;
  pen.font = `800 44px ${sans}`;
  pen.fillText(single ? items[0]!.habit.name : 'My garden', margin, 92);
  pen.fillStyle = quiet;
  pen.font = `500 20px ${sans}`;
  pen.fillText(`${formatDate(from)} to ${formatDate(last)}`, margin, 126);
  const span = width - margin * 2;
  const x = (number: number) => margin + ((number - start) / days) * span;
  pen.font = `500 17px ${sans}`;
  for (let number = start; number < start + days; number++) {
    const day = dayFrom(number);
    if (!day.endsWith('-01')) continue;
    pen.fillStyle = quiet;
    if (x(number) < width - margin - 30) pen.fillText(formatMonthShort(day), x(number), height - 42);
    pen.fillStyle = theme === 'day' ? '#e2dfcf' : '#28324f';
    pen.fillRect(x(number), top - 12, 1.5, height - top - 56);
  }
  items.forEach(({ habit, history }, i) => {
    const y = top + i * row;
    const inks = inksFor(theme, habit.color, speciesById(habit.species).tint);
    drawVine(pen, history, habit.species, { from: start, days, x: margin, y: y + 58, width: span, height: amp, inks });
    if (single) return;
    pen.font = `700 21px ${sans}`;
    const name = habit.name;
    const wide = pen.measureText(name).width;
    pen.lineJoin = 'round';
    pen.lineWidth = 6;
    pen.strokeStyle = theme === 'day' ? '#f5f3ea' : '#171e33';
    pen.strokeText(name, margin, y + 18);
    pen.fillStyle = text;
    pen.fillText(name, margin, y + 18);
    pen.font = `italic 420 21px ${serif}`;
    pen.fillStyle = quiet;
    pen.fillText(speciesById(habit.species).latin, margin + wide + 12, y + 18);
  });
  pen.fillStyle = base.stem;
  pen.font = `700 18px ${sans}`;
  pen.textAlign = 'right';
  pen.fillStyle = quiet;
  pen.fillText('Tendril', width - margin, 92);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
