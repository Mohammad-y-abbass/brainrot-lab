import type { Project, ProjectPatch } from '@brainrot-lab/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Autosave } from '@/features/editor/state/autosave';
import { type EditorDoc, toDoc } from '@/features/editor/state/document';
import { ApiError } from '@/lib/api';
import { makeProject } from './fixtures';

interface Request {
  patch: ProjectPatch;
  signal: AbortSignal;
  keepalive: boolean;
  succeed: () => void;
  fail: (error: Error) => void;
}

const project = makeProject();
let requests: Request[];
let doc: EditorDoc;
let autosave: Autosave;

function retitle(title: string): void {
  doc = { ...doc, title };
  autosave.update(doc);
}
/** Lets the timers and the promises behind them run. */
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const last = () => requests.at(-1) as Request;

beforeEach(() => {
  vi.useFakeTimers();
  requests = [];
  doc = toDoc(project);
  autosave = new Autosave(
    doc,
    (patch, options) =>
      new Promise<Project>((resolve, reject) => {
        const succeed = () => resolve(project);
        requests.push({ patch, ...options, succeed, fail: reject });
      }),
  );
});

describe('Autosave', () => {
  it('waits for a pause, then sends only what changed', async () => {
    retitle('A');
    retitle('AB');
    await pass(1000);
    expect(requests.map(({ patch }) => patch)).toEqual([{ title: 'AB' }]);
  });

  it('never has two saves running, and ends with the newest content', async () => {
    retitle('Old');
    await pass(1000);
    retitle('Newer');
    retitle('Newest');
    await pass(5000);
    expect(requests).toHaveLength(1);

    last().succeed();
    await pass(1000);
    expect(requests.map(({ patch }) => patch.title)).toEqual(['Old', 'Newest']);
    last().succeed();
    await pass(0);
    expect(autosave.status.getState().state).toBe('saved');
  });

  it('flush waits for the running save and then sends the rest at once', async () => {
    retitle('One');
    await pass(1000);
    retitle('Two');
    const done = vi.fn();
    void autosave.flush().then(done);
    last().succeed();
    await pass(0);
    expect(last().patch).toEqual({ title: 'Two' });
    expect(done).not.toHaveBeenCalled();
    last().succeed();
    await pass(0);
    expect(done).toHaveBeenCalled();
  });

  it('tries again by itself when the connection is lost', async () => {
    retitle('Kept');
    await pass(1000);
    last().fail(new ApiError('network', 'Offline'));
    await pass(0);
    expect(autosave.status.getState().state).toBe('failed');
    await pass(2000);
    expect(requests).toHaveLength(2);
    expect(last().patch).toEqual({ title: 'Kept' });
  });

  it('does not repeat a save the server refused, and flush reports it', async () => {
    const refused = new ApiError('validation', 'Too long', 400);
    retitle('Bad');
    const flushed = expect(autosave.flush()).rejects.toBe(refused);
    last().fail(refused);
    await flushed;
    await pass(60_000);
    expect(requests).toHaveLength(1);
  });

  it('keeps the last title while the field is empty', async () => {
    retitle('  ');
    await pass(1000);
    expect(requests).toHaveLength(0);
  });

  it('replaces a running save with one that survives closing the page', async () => {
    retitle('Started');
    await pass(1000);
    retitle('Final');
    autosave.flushOnExit();
    expect(requests[0]?.signal.aborted).toBe(true);
    expect(last()).toMatchObject({ patch: { title: 'Final' }, keepalive: true });
  });

  it('leaves the running save alone when the rest is too large to outlive the page', async () => {
    retitle('Started');
    await pass(1000);
    expect(autosave.losesWorkOnExit).toBe(false);
    doc = { ...doc, brief: { ...doc.brief, source: 'é'.repeat(35_000) } };
    autosave.update(doc);
    expect(autosave.losesWorkOnExit).toBe(true);
    autosave.flushOnExit();
    expect(requests).toHaveLength(1);
    expect(last().signal.aborted).toBe(false);
  });

  it('is saved again when an edit is undone before it was sent', async () => {
    const original = doc;
    retitle('Typed');
    expect(autosave.status.getState().state).toBe('waiting');
    autosave.update(original);
    expect(autosave.status.getState().state).toBe('saved');
    await pass(5000);
    expect(requests).toHaveLength(0);
  });

  it('sends the old value again when an edit is undone while it was being saved', async () => {
    const original = doc;
    retitle('Typed');
    await pass(1000);
    autosave.update(original);
    last().fail(new ApiError('network', 'Lost the answer'));
    await pass(3000);
    // The server may have kept "Typed", so what is on screen has to be sent once more.
    expect(last().patch).toEqual({ title: original.title });
    last().succeed();
    await pass(0);
    expect(autosave.status.getState().state).toBe('saved');
  });
});
