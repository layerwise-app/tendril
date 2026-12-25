import type { Growth } from '~/garden/grow';
import { Status } from './history';

/** A made-up history for pictures: `x` done, `.` missed, `-` resting. */
export function growthFrom(picture: string, rate = 7): Growth {
  const length = picture.length;
  const status = new Uint8Array(length);
  const missed = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    status[i] = picture[i] === 'x' ? Status.Done : picture[i] === '-' ? Status.Rest : Status.Missed;
    missed[i] = picture[i] === '.' ? 1 : 0;
  }
  return { status, missed, rate: new Float32Array(length).fill(rate) };
}

/** 16 good weeks with a few gaps, for showing a species at its best. */
export const SPECIMEN = growthFrom(
  'xxxxxxxxxxxxxxxxxx.xxxxxxx..x.xxxxxxxxxxxxxxx.xxxxxxxxxxxxxx.x..xxxxxxxxxxxxxxxxxxxxxxxxxxxx.xxxxxxxxxxxxxxxxxx'
);
