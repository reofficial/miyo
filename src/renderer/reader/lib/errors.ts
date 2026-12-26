export function cleanError(error: unknown, fallback = 'Something went wrong.'): string {
  let message = '';
  if (error instanceof Error) message = error.message;
  else if (typeof error === 'string') message = error;
  message = message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '').trim();
  return message || fallback;
}
