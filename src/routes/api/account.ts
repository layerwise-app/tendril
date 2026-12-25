import { createFileRoute } from '@tanstack/react-router';
import { dependencies } from '~/server/bindings';
import { handleDeleteAccount } from '~/server/garden';

export const Route = createFileRoute('/api/account')({
  server: { handlers: { DELETE: ({ request }) => handleDeleteAccount(request, dependencies) } }
});
