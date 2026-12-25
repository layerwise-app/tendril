import { createFileRoute } from '@tanstack/react-router';
import { dependencies } from '~/server/bindings';
import { handleSync } from '~/server/garden';

export const Route = createFileRoute('/api/sync')({
  server: { handlers: { POST: ({ request }) => handleSync(request, dependencies) } }
});
