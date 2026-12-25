import { createFileRoute, Link } from '@tanstack/react-router';
import { useGarden } from '~/app/store';
import { HabitPanel } from '~/components/habit/habit-panel';
import { BackMark } from '~/components/marks';
import { Button } from '~/components/ui/button';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_app/_garden/habit/$id')({
  head: () => seo({ title: 'Habit · Tendril', noindex: true }),
  component: HabitPage
});

function HabitPage() {
  const { id } = Route.useParams();
  const { habits } = useGarden();
  const habit = habits.find((item) => item.id === id);
  if (!habit)
    return (
      <div className='grid justify-items-start gap-4 px-5 py-12 md:px-8'>
        <h1 className='text-3xl'>This plant isn’t here</h1>
        <p className='text-muted-foreground'>It may have been deleted, or it belongs to a garden on another device.</p>
        <Button asChild variant='outline'>
          <Link to='/'>Back to the garden</Link>
        </Button>
      </div>
    );
  return (
    <>
      <div className='px-3 lg:hidden'>
        <Button asChild variant='quiet' size='sm'>
          <Link to='/'>
            <BackMark /> Garden
          </Link>
        </Button>
      </div>
      <HabitPanel key={habit.id} habit={habit} />
    </>
  );
}
