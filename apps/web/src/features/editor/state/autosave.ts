import type { Project, ProjectPatch } from '@brainrot-lab/shared';
import { createStore, type StoreApi } from 'zustand';
import { ApiError } from '@/lib/api';
import { changedKeys, type DocKey, type EditorDoc, pickDoc } from './document';

export type SaveStatus =
  | { state: 'saved' }
  | { state: 'waiting' }
  | { state: 'saving' }
  | { state: 'failed'; error: unknown };

type SaveFn = (
  patch: ProjectPatch,
  options: { signal: AbortSignal; keepalive: boolean },
) => Promise<Project>;

const DEBOUNCE_MS = 700;
const RETRY_MS = [2000, 5000, 15_000, 30_000];
/** Browsers refuse requests that outlive the page above 64 KB. This leaves room for headers. */
const KEEPALIVE_BYTES = 60_000;

function fitsKeepalive(patch: ProjectPatch): boolean {
  return new TextEncoder().encode(JSON.stringify(patch)).length <= KEEPALIVE_BYTES;
}

/**
 * Saves one document, one request at a time. A new save starts only after the previous one has
 * settled and always carries the latest content, so an older save can never land on a newer one.
 */
export class Autosave {
  readonly status: StoreApi<SaveStatus> = createStore<SaveStatus>(() => ({ state: 'saved' }));
  private current: EditorDoc;
  private running: Promise<void> | null = null;
  private abort: AbortController | null = null;
  /**
   * Fields sent without a definite answer yet. The server may hold either version, so they are
   * sent again even when the document is back to what was last confirmed.
   */
  private unconfirmed = new Set<DocKey>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private stopped = false;

  constructor(
    private saved: EditorDoc,
    private readonly save: SaveFn,
    private readonly onSaved: (project: Project) => void = () => {},
  ) {
    this.current = saved;
  }

  get dirty(): boolean {
    return this.patch() !== null;
  }

  /** True when closing the page now would lose work that cannot be sent on the way out. */
  get losesWorkOnExit(): boolean {
    const patch = this.patch();
    if (!patch) return false;
    return this.status.getState().state === 'failed' || !fitsKeepalive(patch);
  }

  update(doc: EditorDoc): void {
    this.current = doc;
    if (this.dirty) {
      if (!this.running) this.status.setState({ state: 'waiting' }, true);
      this.schedule(DEBOUNCE_MS);
    } else {
      // Back to what is saved, by undo or by typing it again.
      clearTimeout(this.timer);
      this.status.setState({ state: 'saved' }, true);
    }
  }

  /** Saves everything now. Rejects when the latest content could not be saved. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    while (this.running) await this.running;
    const patch = this.patch();
    if (!patch) return;
    await this.send(patch);
    if (this.dirty) {
      const status = this.status.getState();
      if (status.state === 'failed') throw status.error;
      await this.flush();
    }
  }

  /**
   * Last chance while the page closes. Replaces a save in flight with one that outlives the page.
   * Content too large for that leaves the running save alone; the person was asked to stay.
   */
  flushOnExit(): void {
    clearTimeout(this.timer);
    const patch = this.patch();
    if (!patch) return;
    if (fitsKeepalive(patch)) {
      this.abort?.abort();
      void this.send(patch, true);
    } else if (!this.running) void this.send(patch);
  }

  /** Ends background retries, so a late one cannot undo edits made in a newer editor. */
  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  start(): void {
    this.stopped = false;
  }

  private patch(): ProjectPatch | null {
    const keys = new Set([...changedKeys(this.saved, this.current), ...this.unconfirmed]);
    // The server needs a title. An emptied field keeps the last saved one.
    if (!this.current.title.trim()) keys.delete('title');
    return keys.size > 0 ? pickDoc(this.current, keys) : null;
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      const patch = this.patch();
      if (patch && !this.running) void this.send(patch);
    }, delay);
  }

  private send(patch: ProjectPatch, keepalive = false): Promise<void> {
    const sent = this.current;
    const settled = this.unconfirmed;
    const abort = new AbortController();
    this.abort = abort;
    this.unconfirmed = new Set([...settled, ...(Object.keys(patch) as DocKey[])]);
    this.status.setState({ state: 'saving' }, true);
    this.running = this.save(patch, { signal: abort.signal, keepalive }).then(
      (project) => {
        if (!abort.signal.aborted) this.succeed(sent, project);
      },
      (error: unknown) => {
        if (!abort.signal.aborted) this.fail(error, settled);
      },
    );
    return this.running;
  }

  private succeed(sent: EditorDoc, project: Project): void {
    this.running = null;
    this.failures = 0;
    this.saved = sent;
    this.unconfirmed = new Set();
    this.onSaved(project);
    if (this.dirty) {
      this.status.setState({ state: 'waiting' }, true);
      this.schedule(DEBOUNCE_MS);
    } else this.status.setState({ state: 'saved' }, true);
  }

  private fail(error: unknown, before: Set<DocKey>): void {
    this.running = null;
    this.status.setState({ state: 'failed', error }, true);
    // Only a lost connection is worth repeating: a rejected save fails the same way again.
    if (error instanceof ApiError && error.code === 'network') {
      this.schedule(RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)] ?? 30_000);
      this.failures += 1;
    } else this.unconfirmed = before;
  }
}
