export interface SaveScheduler {
  schedule(): void;
  flush(): void;
  cancel(): void;
}

/** Coalesce repeated state writes while keeping an explicit synchronous flush path. */
export function createSaveScheduler(write: () => void, delayMs = 600): SaveScheduler {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
  };

  return {
    schedule() {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        write();
      }, delayMs);
    },
    flush() {
      cancel();
      write();
    },
    cancel,
  };
}
