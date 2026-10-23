// Bogart's licence allows our own non-commercial use but not passing the files on, and per-deployment preview
// addresses (<hash>.<project>.pages.dev) are not behind Access. So the font files get the same check as the API.
import { currentUser } from '../../../lib/auth.js';

export async function onRequest(context) {
  let user = null;
  try {
    user = await currentUser(context.request, context.env);
  } catch {
    return new Response('auth unavailable', { status: 503 });
  }
  if (!user) return new Response('forbidden', { status: 403 });
  return context.next();
}
