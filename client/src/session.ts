export type RefreshResult = 'ok' | 'expired' | 'unreachable';

// Tauscht das Refresh-Token gegen neue Cookies
export async function refreshSession(): Promise<RefreshResult> {
  try {
    const response = await fetch('/auth/refresh', { method: 'POST' });
    if (response.ok) return 'ok';
    return response.status === 401 ? 'expired' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}
