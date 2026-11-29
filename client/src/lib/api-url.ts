export function getApiBaseUrl(): string {
  // Always use same-origin /api/v1 in the browser so HttpOnly session cookies & CSRF work uniformly across dev/prod
  if (typeof window !== 'undefined') {
    return '/api/v1';
  }
  const internal = process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:4000';
  return `${internal}/api/v1`;
}
