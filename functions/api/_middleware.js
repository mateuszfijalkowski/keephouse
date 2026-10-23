// Every /api request must come from one of the two allowed people.
import { currentUser } from '../../lib/auth.js';

export async function onRequest(context) {
  let user = null;
  try {
    user = await currentUser(context.request, context.env);
  } catch {
    return Response.json({ error: 'auth unavailable' }, { status: 503 });
  }
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 });
  context.data.user = user;
  return context.next();
}
