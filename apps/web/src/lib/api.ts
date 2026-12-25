import {
  API_PREFIX,
  type ApiErrorBody,
  type AppSettings,
  type Asset,
  type AssetKind,
  type BatchBody,
  type BatchResult,
  type Character,
  type CharacterInput,
  type ContinueScriptBody,
  type CreateProjectBody,
  type GenerateScriptBody,
  type GenerateScriptResult,
  type ModelInfo,
  type Project,
  type ProjectPatch,
  type ProjectSummary,
  type ProviderConfig,
  type ProviderInput,
  type ProviderTestResult,
  type ProviderType,
  type PublishKit,
  type Render,
  type RenderQuality,
  type RewriteLineBody,
  type ScriptLine,
  type SpeakBody,
  type SystemStatus,
  type VoiceInfo,
} from '@brainrot-lab/shared';

export type ApiErrorCode = ApiErrorBody['error']['code'] | 'network';

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly status = 0,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const OFFLINE_MESSAGE =
  'Can’t reach the Brainrot Lab server. Check that it is running, then try again.';

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value;
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

/** Turns any failed response into an ApiError, including proxies that answer with HTML. */
export function toApiError(status: number, body: string): ApiError {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isErrorBody(parsed)) {
      const { code, message, fields } = parsed.error;
      return new ApiError(code, message, status, fields);
    }
  } catch {
    // Not JSON: handled below.
  }
  if (status === 502 || status === 503 || status === 504) {
    return new ApiError('network', OFFLINE_MESSAGE, status);
  }
  return new ApiError(
    'internal',
    `The server answered with an error (${status}). Try again.`,
    status,
  );
}

const unauthorizedListeners = new Set<() => void>();
/** Called when a session ends while the app is open. */
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function reportUnauthorized(error: ApiError): ApiError {
  if (error.status === 401) for (const listener of unauthorizedListeners) listener();
  return error;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  /** Lets the request finish after the page is closed. */
  keepalive?: boolean;
}

async function send(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, signal, keepalive } = options;
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(API_PREFIX + path, {
      method,
      signal,
      keepalive,
      headers: body !== undefined && !isForm ? { 'content-type': 'application/json' } : undefined,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('network', OFFLINE_MESSAGE);
  }
  if (!response.ok) throw reportUnauthorized(toApiError(response.status, await response.text()));
  return response;
}

async function json<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await send(path, options)).json() as Promise<T>;
}

async function empty(path: string, options: RequestOptions): Promise<void> {
  await send(path, options);
}

function post<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  return json<T>(path, { method: 'POST', body, signal });
}

/** fetch cannot report upload progress, so uploads use XMLHttpRequest. */
function upload<T>(path: string, form: FormData, onProgress?: (fraction: number) => void) {
  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', API_PREFIX + path);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    request.onerror = () => reject(new ApiError('network', OFFLINE_MESSAGE));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve(JSON.parse(request.responseText));
      else reject(reportUnauthorized(toApiError(request.status, request.responseText)));
    };
    request.send(form);
  });
}

const id = encodeURIComponent;

export const api = {
  status: () => json<SystemStatus>('/status'),
  login: (password: string) => empty('/auth/login', { method: 'POST', body: { password } }),
  logout: () => empty('/auth/logout', { method: 'POST' }),

  projects: {
    list: () => json<ProjectSummary[]>('/projects'),
    get: (projectId: string) => json<Project>(`/projects/${id(projectId)}`),
    create: (body: CreateProjectBody) => post<Project>('/projects', body),
    update: (
      projectId: string,
      patch: ProjectPatch,
      options?: Pick<RequestOptions, 'signal' | 'keepalive'>,
    ) => json<Project>(`/projects/${id(projectId)}`, { method: 'PATCH', body: patch, ...options }),
    remove: (projectId: string) => empty(`/projects/${id(projectId)}`, { method: 'DELETE' }),
    duplicate: (projectId: string) => post<Project>(`/projects/${id(projectId)}/duplicate`),
    rewriteLine: (projectId: string, body: RewriteLineBody) =>
      post<ScriptLine>(`/projects/${id(projectId)}/lines/rewrite`, body),
    continueScript: (projectId: string, body: ContinueScriptBody) =>
      post<ScriptLine[]>(`/projects/${id(projectId)}/lines/continue`, body),
    translate: (projectId: string, language: string) =>
      post<Project>(`/projects/${id(projectId)}/translate`, { language }),
    publishKit: (projectId: string) => post<PublishKit>(`/projects/${id(projectId)}/publish-kit`),
    render: (projectId: string, quality: RenderQuality) =>
      post<Render>(`/projects/${id(projectId)}/renders`, { quality }),
  },

  generateScript: (body: GenerateScriptBody, signal?: AbortSignal) =>
    post<GenerateScriptResult>('/scripts/generate', body, signal),
  batch: (body: BatchBody) => post<BatchResult>('/batch', body),

  renders: {
    list: () => json<Render[]>('/renders'),
    cancel: (renderId: string) => post<Render>(`/renders/${id(renderId)}/cancel`),
    retry: (renderId: string) => post<Render>(`/renders/${id(renderId)}/retry`),
    remove: (renderId: string) => empty(`/renders/${id(renderId)}`, { method: 'DELETE' }),
  },

  characters: {
    list: () => json<Character[]>('/characters'),
    create: (body: CharacterInput) => post<Character>('/characters', body),
    update: (characterId: string, body: Partial<CharacterInput>) =>
      json<Character>(`/characters/${id(characterId)}`, { method: 'PATCH', body }),
    remove: (characterId: string) => empty(`/characters/${id(characterId)}`, { method: 'DELETE' }),
    /** Clones the character's saved voice sample into a voice. */
    cloneVoice: (characterId: string) =>
      post<Character>(`/characters/${id(characterId)}/voice`, {}),
  },

  assets: {
    list: (kind: AssetKind) => json<Asset[]>(`/assets?kind=${kind}`),
    upload: (kind: AssetKind, file: File, onProgress?: (fraction: number) => void) => {
      const form = new FormData();
      form.append('file', file);
      const name = id(file.name.replace(/\.[^.]+$/, ''));
      return upload<Asset>(`/assets?kind=${kind}&name=${name}`, form, onProgress);
    },
    removeBackground: (assetId: string, force = false) =>
      post<Asset>(`/assets/${id(assetId)}/remove-background`, { force }),
    rename: (assetId: string, name: string) =>
      json<Asset>(`/assets/${id(assetId)}`, { method: 'PATCH', body: { name } }),
    remove: (assetId: string) => empty(`/assets/${id(assetId)}`, { method: 'DELETE' }),
  },

  providers: {
    types: () => json<ProviderType[]>('/providers/types'),
    list: () => json<ProviderConfig[]>('/providers'),
    create: (body: ProviderInput) => post<ProviderConfig>('/providers', body),
    update: (providerId: string, body: Partial<ProviderInput>) =>
      json<ProviderConfig>(`/providers/${id(providerId)}`, { method: 'PATCH', body }),
    remove: (providerId: string) => empty(`/providers/${id(providerId)}`, { method: 'DELETE' }),
    test: (providerId: string) => post<ProviderTestResult>(`/providers/${id(providerId)}/test`),
    models: (providerId: string) => json<ModelInfo[]>(`/providers/${id(providerId)}/models`),
    voices: (providerId: string) => json<VoiceInfo[]>(`/providers/${id(providerId)}/voices`),
    removeVoice: (providerId: string, voiceId: string) =>
      empty(`/providers/${id(providerId)}/voices/${id(voiceId)}`, { method: 'DELETE' }),
  },

  speak: async (body: SpeakBody, signal?: AbortSignal): Promise<Blob> =>
    (await send('/voices/speak', { method: 'POST', body, signal })).blob(),

  settings: {
    get: () => json<AppSettings>('/settings'),
    update: (body: Partial<AppSettings>, options?: Pick<RequestOptions, 'keepalive'>) =>
      json<AppSettings>('/settings', { method: 'PATCH', body, ...options }),
  },
};

export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Try again, and reload the page if it keeps happening.';
}
