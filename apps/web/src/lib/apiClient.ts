export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface ApiResponse<T> {
  success: boolean;
  requestId: string;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
  meta?: { page: number; limit: number; total: number };
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<ApiResponse<T>> {
  const { token, headers, ...rest } = options;
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const payload = (await res.json().catch(() => ({
    success: false,
    requestId: 'client-parse-error',
    error: { code: 'INVALID_JSON', message: 'Unexpected server response.' },
  }))) as ApiResponse<T>;

  if (!res.ok || !payload.success) {
    throw new ApiClientError(
      res.status,
      payload.error?.code ?? 'REQUEST_FAILED',
      payload.error?.message ?? 'Request failed.'
    );
  }
  return payload;
}

export async function streamAiQuery(params: {
  query: string;
  token: string;
  signal: AbortSignal;
  onToken: (chunk: string) => void;
  onDone: (meta: {
    correlationId: string;
    citations: Array<{ id: string; sourceType: string; sourceId: string; score: number; snippet: string }>;
    promptVersion: string;
    degraded: boolean;
  }) => void;
}): Promise<void> {
  const res = await fetch(`${API_BASE}/ai/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({ query: params.query }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errPayload = (await res.json().catch(() => null)) as ApiResponse<unknown> | null;
    throw new ApiClientError(
      res.status,
      errPayload?.error?.code ?? 'AI_UNAVAILABLE',
      errPayload?.error?.message ?? 'AI assistant is currently unavailable.'
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      const eventLine = lines.find((l) => l.startsWith('event: '));
      const dataLine = lines.find((l) => l.startsWith('data: '));
      if (!eventLine || !dataLine) continue;
      const eventName = eventLine.slice(7).trim();
      const data = JSON.parse(dataLine.slice(6));
      if (eventName === 'token') params.onToken(data.text);
      if (eventName === 'done') params.onDone(data);
    }
  }
}
