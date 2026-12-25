let holds = 0;

function warn(event: BeforeUnloadEvent): void {
  event.preventDefault();
}

/** Makes the browser ask before the tab closes while work is running that closing would cancel. */
export async function holdPage<T>(work: Promise<T>): Promise<T> {
  holds += 1;
  if (holds === 1) window.addEventListener('beforeunload', warn);
  try {
    return await work;
  } finally {
    holds -= 1;
    if (holds === 0) window.removeEventListener('beforeunload', warn);
  }
}
