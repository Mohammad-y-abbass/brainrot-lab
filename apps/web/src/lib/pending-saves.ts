/** Saves still on their way to the server after their editor closed, by project id. */
const saves = new Map<string, Promise<unknown>>();

export function trackSave(projectId: string, save: Promise<unknown>): void {
  const settled = save
    .catch(() => undefined)
    .finally(() => {
      if (saves.get(projectId) === settled) saves.delete(projectId);
    });
  saves.set(projectId, settled);
}

export async function pendingSave(projectId: string): Promise<void> {
  await saves.get(projectId);
}
