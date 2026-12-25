import { useMemo } from 'react';
import { speciesById } from '~/config/tendril';
import { drawPlant } from '~/garden/draw';
import { growPlant, type Growth } from '~/garden/grow';
import { inksFor } from '~/garden/palette';
import { SvgPen } from '~/garden/pen';
import { cn } from '~/lib/utils';

/**
 * A still plant as SVG, for pages the server renders. Both themes are in the
 * markup and CSS shows 1, so there is no flash.
 */
export function PlantSvg({
  growth,
  species,
  color,
  upTo,
  width,
  height,
  className,
  label
}: {
  growth: Growth;
  species: string;
  color: string;
  upTo?: number;
  width: number;
  height: number;
  className?: string;
  label?: string;
}) {
  const [day, night] = useMemo(() => {
    const plant = growPlant(growth, species, upTo);
    return (['day', 'night'] as const).map((theme) => {
      const pen = new SvgPen();
      drawPlant(pen, plant, {
        x: width / 2,
        y: height - 2,
        height: height * 0.98,
        inks: inksFor(theme, color, speciesById(species).tint)
      });
      return pen.toString();
    });
  }, [growth, species, color, upTo, width, height]);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('overflow-visible', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <g className='dark:hidden' dangerouslySetInnerHTML={{ __html: day! }} />
      <g className='hidden dark:block' dangerouslySetInnerHTML={{ __html: night! }} />
    </svg>
  );
}
