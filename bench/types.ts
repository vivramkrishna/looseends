import type { ActionType, BreakMode, OrgSnapshot, SurfaceId } from '../src/shared/types';

export interface TruthItem {
  refKey: string;
  surface: SurfaceId;
  mode: BreakMode;
  /** Must block READY until resolved (blocking mode and planted at medium importance or above). */
  blocking: boolean;
  /** Plan actions that resolve it (ref key + action + detail); empty = only KEEP/NOT_NEEDED resolves it. */
  fix: Array<{ refKey: string; action: ActionType; detail?: string }>;
}

export interface Truth {
  expected: TruthItem[];
  decoys: string[]; // refKeys that must not get a blocking finding
  /** rowKey -> planted intended successor, or 'needs-walkthrough' when ties are weak by design */
  intended: Record<string, string>;
}

export interface BenchCase {
  id: string;
  snapshot: Omit<OrgSnapshot, 'automation'>;
  automationExport: unknown; // raw export JSON (parsed by the analyser at run time)
  managerId: string;
  truth: Truth;
}

export interface BenchOrg {
  id: string;
  seed: number;
  split: 'dev' | 'holdout';
  generatorVersion: number;
  cases: BenchCase[];
}
