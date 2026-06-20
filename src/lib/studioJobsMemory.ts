import { StudioJob } from "@/lib/types";

type Store = {
  jobs: Map<string, StudioJob>;
};

declare global {
  var __studioStore__: Store | undefined;
}

const store: Store = global.__studioStore__ ?? {
  jobs: new Map<string, StudioJob>()
};

if (!global.__studioStore__) {
  global.__studioStore__ = store;
}

export function saveJob(job: StudioJob): StudioJob {
  store.jobs.set(job.id, job);
  return job;
}

export function getJob(id: string): StudioJob | undefined {
  return store.jobs.get(id);
}

export function listJobs(): StudioJob[] {
  return Array.from(store.jobs.values()).sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1
  );
}

export function removeJob(id: string): boolean {
  return store.jobs.delete(id);
}

export function clearJobs(status?: StudioJob["status"]): number {
  if (!status) {
    const count = store.jobs.size;
    store.jobs.clear();
    return count;
  }

  let removed = 0;
  for (const [jobId, job] of store.jobs.entries()) {
    if (job.status === status) {
      store.jobs.delete(jobId);
      removed += 1;
    }
  }
  return removed;
}
