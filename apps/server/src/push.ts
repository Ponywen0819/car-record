import { mutationSchema, type Mutation, type PushResult } from '@car-record/shared';
import type { Store } from './store';

type CheckedMutation = { mutation: Mutation } | { rejection: PushResult };

function describeZodError(issues: readonly { path: readonly PropertyKey[]; message: string }[]): string {
  return issues
    .map((i) => (i.path.length ? `${i.path.map(String).join('.')}: ${i.message}` : i.message))
    .join('; ');
}

const isUnstorable = (s: string) => s.includes('\0') || /\p{Surrogate}/u.test(s);

function hasUnstorableString(value: unknown): boolean {
  if (typeof value === 'string') return isUnstorable(value);
  if (Array.isArray(value)) return value.some(hasUnstorableString);
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => isUnstorable(key) || hasUnstorableString(child));
}

const reject = (mutationId: string, error: string): CheckedMutation => ({
  rejection: { mutationId, status: 'rejected', error },
});

function checkMutation(item: unknown): CheckedMutation {
  const parsed = mutationSchema.safeParse(item);
  if (!parsed.success) {
    const id = (item as { mutationId?: unknown } | null)?.mutationId;
    return reject(typeof id === 'string' ? id : '', describeZodError(parsed.error.issues));
  }
  if (hasUnstorableString(parsed.data)) {
    return reject(parsed.data.mutationId, 'NUL characters and unpaired surrogates are not allowed');
  }
  return { mutation: parsed.data as Mutation };
}

export async function applyPush(store: Store, items: readonly unknown[]): Promise<PushResult[]> {
  const checked = items.map(checkMutation);
  const applied = await store.applyMutations(checked.flatMap((c) => ('mutation' in c ? [c.mutation] : [])));
  let nextApplied = 0;
  return checked.map((c) => {
    if ('rejection' in c) return c.rejection;
    const { status, rev } = applied[nextApplied++]!;
    return { mutationId: c.mutation.mutationId, status, rev };
  });
}
