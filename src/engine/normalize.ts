import type { ObjectRef, OrgSnapshot, OwnedObject, Source } from '../shared/types';
import { cmpStr, refKey } from './util';

export interface Indexed {
  objects: OwnedObject[]; // deduped, sorted by refKey
  byKey: Map<string, OwnedObject>;
  /** filter refKey -> every object (board, dashboard, subscription) that uses it */
  usersOf: Map<string, OwnedObject[]>;
  /** filter refKey -> objects owned by someone other than the leaver that use it */
  consumersOf: Map<string, OwnedObject[]>;
}

const SOURCE_ORDER: Source[] = ['REST', 'GRAPH', 'EXPORT', 'MANUAL', 'DEMO'];

/** Merge two facts about the same object. REST wins on conflicting scalars; sources keep both (§9.2). */
function merge(a: OwnedObject, b: OwnedObject): OwnedObject {
  const [primary, secondary] = b.sources.includes('REST') && !a.sources.includes('REST') ? [b, a] : [a, b];
  const merged: OwnedObject = { ...secondary, ...stripUndefined(primary) };
  merged.sources = SOURCE_ORDER.filter((s) => a.sources.includes(s) || b.sources.includes(s));
  if (a.contributors || b.contributors) {
    merged.contributors = [...new Set([...(a.contributors ?? []), ...(b.contributors ?? [])])].sort(cmpStr);
  }
  return merged;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  return out;
}

export function normalize(snapshot: OrgSnapshot): Indexed {
  const byKey = new Map<string, OwnedObject>();
  for (const obj of snapshot.objects) {
    const key = refKey(obj.ref);
    const prev = byKey.get(key);
    byKey.set(key, prev ? merge(prev, obj) : obj);
  }
  const objects = [...byKey.values()].sort((x, y) => cmpStr(refKey(x.ref), refKey(y.ref)));

  const leaver = snapshot.leaver.accountId;
  const usersOf = new Map<string, OwnedObject[]>();
  const addUser = (filter: ObjectRef, user: OwnedObject) => {
    const k = refKey(filter);
    const list = usersOf.get(k) ?? [];
    if (!list.some((c) => refKey(c.ref) === refKey(user.ref))) list.push(user);
    usersOf.set(k, list);
  };
  for (const obj of objects) {
    for (const used of obj.uses ?? []) addUser(used, obj);
    for (const user of obj.usedBy ?? []) {
      const consumer = byKey.get(refKey(user));
      if (consumer) addUser(obj.ref, consumer);
    }
  }
  const consumersOf = new Map<string, OwnedObject[]>();
  for (const [k, list] of usersOf) {
    list.sort((x, y) => cmpStr(refKey(x.ref), refKey(y.ref)));
    const others = list.filter((c) => !!c.ownerId && c.ownerId !== leaver);
    if (others.length > 0) consumersOf.set(k, others);
  }
  return { objects, byKey, usersOf, consumersOf };
}
