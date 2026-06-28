import type { ActivityInput, ActivityResult, WorldState } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json() as Promise<T>;
}

export const api = {
  state: () => request<WorldState>('/api/state'),
  recordActivity: (input: ActivityInput) => request<ActivityResult>('/api/activities', { method: 'POST', body: JSON.stringify(input) }),
  resetDemo: () => request<WorldState>('/api/progress/reset-demo', { method: 'POST', body: '{}' }),
};
