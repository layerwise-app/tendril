import { createFileRoute } from '@tanstack/react-router';
import { useGarden } from '~/app/store';
import { HabitPanel } from '~/components/habit/habit-panel';
import { site, siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_app/_garden/')({
  head: () =>
    seo({
      title: 'Tendril: a habit tracker that grows',
      description: site.description,
      path: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: site.name,
        url: siteUrl('/'),
        description: site.description,
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript'
      }
    }),
  // On a large screen the garden always has a habit open beside it.
  component: function FirstHabit() {
    const { habits } = useGarden();
    const habit = habits.find((item) => !item.archived);
    return habit ? <HabitPanel key={habit.id} habit={habit} heading='h2' /> : null;
  }
});
