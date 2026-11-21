// Collector contract (plan §11.3): one page of one surface per call, so the step runner can stop
// at any page boundary. Collectors only gather facts; the engine decides.
import type { Coverage, CoverageStatus, OwnedObject, Source, SurfaceId } from '../../shared/types';
import type { Http } from '../http';
import type { Repo } from '../store/repo';
import type { GraphClient } from '../twg/client';

export interface CollectCtx {
  http: Http;
  repo: Repo;
  caseId: string;
  leaverId: string;
  siteUrl: string;
  /** The admin running the scan (pages restricted to the leaver alone are invisible to anyone else). */
  actorId: string;
  graph?: GraphClient;
}

export interface CoverageDelta {
  surface: SurfaceId;
  found: number;
  scanned: number;
  status?: CoverageStatus; // default complete
  reason?: string;
  source?: Source;
  notApplicable?: boolean;
}

export interface JobOutput {
  objects?: OwnedObject[];
  meta?: Record<string, unknown>;
  coverage?: CoverageDelta[];
  /** Cursor for the next page; undefined when the job is finished. */
  next?: unknown;
}

export type Collector = (ctx: CollectCtx, cursor: unknown) => Promise<JobOutput>;

const RANK: Record<CoverageStatus, number> = { complete: 0, skipped: 1, partial: 2, denied: 3, failed: 4 };

/** Fold a page's coverage into the running total: counts add up, the worst status wins, reasons are kept once. */
export function mergeCoverage(prev: Coverage | undefined, d: CoverageDelta): Coverage {
  const status = d.status ?? 'complete';
  const out: Coverage = {
    surface: d.surface,
    status: prev && RANK[prev.status] >= RANK[status] ? prev.status : status,
    found: (prev?.found ?? 0) + d.found,
    scanned: (prev?.scanned ?? 0) + d.scanned,
    source: d.source ?? prev?.source ?? 'REST',
  };
  const reasons = [...new Set([prev?.reason, d.reason].filter((r): r is string => !!r))];
  if (reasons.length > 0) out.reason = reasons.join('; ');
  if (d.notApplicable || prev?.notApplicable) out.notApplicable = true;
  return out;
}
