// Timeline types shared by the build step (edit/build.ts) and the Remotion compositions.
export type Box = { x: number; y: number; width: number; height: number };

/** Where in a recorded clip a shot starts or ends: seconds, 'start', 'end', or 'marker[#n][+/-sec]'. */
export type ClipPoint = number | string;

export type CardSpec =
  | { kind: 'title'; title: string; subtitle?: string; kicker?: string }
  | { kind: 'stat'; big: string; label: string; sub?: string }
  | { kind: 'list'; title: string; items: string[] }
  | { kind: 'scoreboard'; title: string; rows: { label: string; value: string; tone: 'bad' | 'warn' | 'good' | 'neutral' }[] }
  | { kind: 'end'; title: string; lines: string[] }
  | { kind: 'result'; verdict: 'Fooled' | 'Partly fooled' | 'Resisted'; text: string }
  /** Kinetic statement: lines appear one by one; *word* is drawn in the accent colour. */
  | { kind: 'statement'; lines: string[]; sub?: string }
  /** An illustrated page: visible lines, then a hidden line (index `at`) is revealed as "what AI reads". */
  | { kind: 'hidden'; title: string; visible: string[]; hidden: string; at: number }
  /** A cited public source: who, when, what, where to read it. */
  | { kind: 'source'; who: string; date: string; text: string; url: string };

export type Shot =
  | { clip: string; from?: ClipPoint; to?: ClipPoint; zoom?: 'auto' | 'none' | Box | string; maxRate?: number; split?: string }
  | { still: string; zoom?: Box; fit?: 'contain' | 'cover'; size?: { width: number; height: number } }
  | { video: string; from?: number; to?: number; zoom?: Box; maxRate?: number; audio?: boolean }
  | { card: CardSpec }
  | { diagram: string }
  | { code: { file: string; from: number; to: number; title?: string; lines?: string[] } }
  | { term: { title: string; lines: string[] } };

/** One scene of a script, resolved for rendering. Times in seconds. */
export interface TimelineScene {
  id: string;
  start: number;
  duration: number;
  shot: Shot;
  label?: string;
  audio?: { file: string; duration: number };
  captions: { text: string; start: number; end: number }[];
  // Resolved for clip shots:
  clip?: { src: string; from: number; to: number; rate: number; zooms: { t: number; box: Box | null }[]; viewport: { width: number; height: number }; audio?: boolean };
  chapter?: string;
}

export interface Timeline {
  video: string;
  /** Recordings sit in a rounded frame with the scene label as a headline above (all videos since 10 Dec). */
  framed?: boolean;
  title: string;
  fps: number;
  width: number;
  height: number;
  duration: number;
  scenes: TimelineScene[];
}
