import { Link } from '@tanstack/react-router';
import { growthFrom } from '~/core/grown';
import { PoweredBy, Wordmark } from './brand';
import { PlantSvg } from './garden/plant-svg';
import { Button } from './ui/button';

const SPROUT = growthFrom('xx');

export function NotFound() {
  return (
    <div className='flex min-h-dvh flex-col'>
      <header className='flex h-16 items-center px-5 md:px-8'>
        <Link to='/' className='rounded-sm'>
          <Wordmark />
        </Link>
      </header>
      <main className='flex flex-1 flex-col items-center px-5 pt-10 text-center'>
        <h1 className='text-5xl font-extrabold tracking-[-0.04em]'>Nothing grows here</h1>
        <p className='mt-4 mb-6 text-muted-foreground'>This page doesn’t exist, or it moved.</p>
        <Button asChild>
          <Link to='/'>Back to the garden</Link>
        </Button>
        <PlantSvg growth={SPROUT} species='heartbine' color='poppy' width={240} height={560} className='mt-auto h-[280px]' />
      </main>
      <footer className='soil grid justify-items-center py-7'>
        <span className='dark'>
          <PoweredBy />
        </span>
      </footer>
    </div>
  );
}
