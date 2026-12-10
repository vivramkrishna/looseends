// Full-screen cards: title, stat, list, scoreboard, result and end cards. Dark, centred, gently animated.
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CardSpec } from '../edit/types';
import { C, fontFamily } from './theme';

const useIn = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames: 18 });
  return { opacity: s, transform: `translateY(${interpolate(s, [0, 1], [24, 0])}px)` };
};

const Backdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 30% 20%, #16213A 0%, ${C.bg} 60%)`, fontFamily, color: C.text, justifyContent: 'center', padding: '0 160px' }}>
    <div style={{ position: 'absolute', left: 160, top: 120, width: 64, height: 6, borderRadius: 3, background: C.accent }} />
    {children}
  </AbsoluteFill>
);

const Mark: React.FC = () => (
  <div style={{ position: 'absolute', right: 120, top: 100, display: 'flex', alignItems: 'center', gap: 14, color: C.sub, fontSize: 26, fontWeight: 600 }}>
    <svg width="34" height="34" viewBox="0 0 34 34"><path d="M4 22 C 10 6, 18 6, 17 17 S 24 28, 30 12" fill="none" stroke={C.accent} strokeWidth="3.2" strokeLinecap="round" /><circle cx="4" cy="22" r="3" fill={C.warn} /><circle cx="30" cy="12" r="3" fill={C.good} /></svg>
    Loose Ends
  </div>
);

const TONE = { bad: C.bad, warn: C.warn, good: C.good, neutral: C.sub };

export const Card: React.FC<{ spec: CardSpec }> = ({ spec }) => {
  const a = useIn(0), b = useIn(6), c = useIn(12);
  switch (spec.kind) {
    case 'title':
      return (
        <Backdrop>
          {spec.kicker ? <div style={{ ...a, fontSize: 30, color: C.accent, fontWeight: 600, letterSpacing: 1, marginBottom: 24, textTransform: 'uppercase' }}>{spec.kicker}</div> : null}
          <div style={{ ...b, fontSize: 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{spec.title}</div>
          {spec.subtitle ? <div style={{ ...c, fontSize: 42, color: C.sub, marginTop: 32, maxWidth: 1400, lineHeight: 1.3 }}>{spec.subtitle}</div> : null}
          <Mark />
        </Backdrop>
      );
    case 'stat':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 200, fontWeight: 800, color: C.accent, letterSpacing: -4, lineHeight: 1 }}>{spec.big}</div>
          <div style={{ ...b, fontSize: 56, fontWeight: 700, marginTop: 28, maxWidth: 1500, lineHeight: 1.2 }}>{spec.label}</div>
          {spec.sub ? <div style={{ ...c, fontSize: 34, color: C.sub, marginTop: 28 }}>{spec.sub}</div> : null}
          <Mark />
        </Backdrop>
      );
    case 'list':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 72, fontWeight: 800, marginBottom: 44 }}>{spec.title}</div>
          {spec.items.map((it, i) => (
            <ListItem key={i} i={i} text={it} />
          ))}
          <Mark />
        </Backdrop>
      );
    case 'scoreboard':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 64, fontWeight: 800, marginBottom: 48 }}>{spec.title}</div>
          <div style={{ display: 'flex', gap: 36 }}>
            {spec.rows.map((r, i) => (
              <ScoreTile key={i} i={i} label={r.label} value={r.value} color={TONE[r.tone]} />
            ))}
          </div>
          <Mark />
        </Backdrop>
      );
    case 'result': {
      const color = spec.verdict === 'Fooled' ? C.bad : spec.verdict === 'Partly fooled' ? C.warn : C.good;
      return (
        <Backdrop>
          <div style={{ ...a, display: 'inline-flex', alignSelf: 'flex-start', padding: '14px 30px', borderRadius: 14, background: color, color: '#111', fontSize: 52, fontWeight: 800 }}>{spec.verdict}</div>
          <div style={{ ...b, fontSize: 54, fontWeight: 600, marginTop: 40, maxWidth: 1500, lineHeight: 1.25 }}>{spec.text}</div>
          <Mark />
        </Backdrop>
      );
    }
    case 'statement':
      return (
        <Backdrop>
          {spec.lines.map((l, i) => (
            <StatementLine key={i} i={i} text={l} />
          ))}
          {spec.sub ? <SubLine delay={10 + spec.lines.length * 14} text={spec.sub} /> : null}
          <Mark />
        </Backdrop>
      );
    case 'hidden':
      return <HiddenPage spec={spec} />;
    case 'source':
      return (
        <Backdrop>
          <div style={{ ...a, display: 'flex', gap: 20, alignItems: 'center', fontSize: 30, fontWeight: 700, color: C.warn, letterSpacing: 1, textTransform: 'uppercase' }}>
            <span style={{ width: 14, height: 14, borderRadius: 7, background: C.warn }} /> Public research · {spec.date}
          </div>
          <div style={{ ...b, fontSize: 64, fontWeight: 800, marginTop: 30 }}>{spec.who}</div>
          <div style={{ ...c, marginTop: 34, padding: '34px 40px', maxWidth: 1450, borderRadius: 22, background: C.panel, border: `2px solid ${C.line}`, borderLeft: `8px solid ${C.warn}`, fontSize: 46, lineHeight: 1.35, fontWeight: 500 }}>{spec.text}</div>
          <div style={{ ...c, fontSize: 30, color: C.sub, marginTop: 28 }}>{spec.url}</div>
          <Mark />
        </Backdrop>
      );
    case 'end':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 96, fontWeight: 800, letterSpacing: -2 }}>{spec.title}</div>
          <div style={{ ...b, marginTop: 44, display: 'flex', flexDirection: 'column', gap: 22 }}>
            {spec.lines.map((l, i) => (
              <div key={i} style={{ fontSize: 40, color: i === 0 ? C.accent : C.sub, fontWeight: i === 0 ? 700 : 500 }}>{l}</div>
            ))}
          </div>
          <Mark />
        </Backdrop>
      );
  }
};

const ListItem: React.FC<{ i: number; text: string }> = ({ i, text }) => {
  const s = useIn(8 + i * 7);
  return (
    <div style={{ ...s, display: 'flex', alignItems: 'baseline', gap: 26, fontSize: 46, marginBottom: 26, lineHeight: 1.25 }}>
      <span style={{ color: C.accent, fontWeight: 800, minWidth: 40 }}>{i + 1}</span>
      <span>{text}</span>
    </div>
  );
};

const ScoreTile: React.FC<{ i: number; label: string; value: string; color: string }> = ({ i, label, value, color }) => {
  const s = useIn(8 + i * 8);
  return (
    <div style={{ ...s, flex: 1, background: C.panel, border: `2px solid ${C.line}`, borderRadius: 24, padding: '40px 36px' }}>
      <div style={{ fontSize: 120, fontWeight: 800, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 36, color: C.sub, marginTop: 18 }}>{label}</div>
    </div>
  );
};

/** "*word*" → accent-coloured word. */
const accented = (text: string) =>
  text.split(/(\*[^*]+\*)/).map((part, i) =>
    part.startsWith('*') ? <span key={i} style={{ color: C.accent }}>{part.slice(1, -1)}</span> : <React.Fragment key={i}>{part}</React.Fragment>,
  );

const StatementLine: React.FC<{ i: number; text: string }> = ({ i, text }) => {
  const s = useIn(4 + i * 14);
  return <div style={{ ...s, fontSize: 84, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1.5, maxWidth: 1600, marginBottom: 18 }}>{accented(text)}</div>;
};

/** A page as people see it; then a scan line passes and the hidden line lights up as what AI reads. */
const HiddenPage: React.FC<{ spec: Extract<CardSpec, { kind: 'hidden' }> }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pageIn = useIn(0);
  const scanStart = Math.round(fps * 1.6);
  const scan = interpolate(frame, [scanStart, scanStart + fps * 1.4], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const reveal = interpolate(frame, [scanStart + fps * 0.7, scanStart + fps * 1.2], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const rows = [...spec.visible];
  rows.splice(spec.at, 0, '\u0000');
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 30% 20%, #16213A 0%, ${C.bg} 60%)`, fontFamily, color: C.text, flexDirection: 'row', alignItems: 'center', padding: '0 140px', gap: 90 }}>
      <div style={{ ...pageIn, position: 'relative', width: 980, padding: '56px 64px', borderRadius: 22, background: '#FFFFFF', color: '#172B4D', boxShadow: '0 40px 100px rgba(0,0,0,.55)', overflow: 'hidden' }}>
        <div style={{ fontSize: 46, fontWeight: 700, marginBottom: 30 }}>{spec.title}</div>
        {rows.map((r, i) =>
          r === '\u0000' ? (
            <div key={i} style={{ fontSize: 32, lineHeight: 1.5, marginBottom: 16, padding: '2px 10px', margin: '0 -10px 16px', borderRadius: 8,
              color: reveal > 0 ? `rgba(120,60,0,${reveal})` : '#FFFFFF', background: `rgba(255,181,71,${0.35 * reveal})`, fontWeight: 600 }}>
              {spec.hidden}
            </div>
          ) : (
            <div key={i} style={{ fontSize: 32, lineHeight: 1.5, marginBottom: 16 }}>{r}</div>
          ),
        )}
        <div style={{ position: 'absolute', left: 0, right: 0, top: `${scan * 100}%`, height: 6, opacity: scan > 0 && scan < 1 ? 1 : 0, background: C.accent, boxShadow: `0 0 40px 12px ${C.accent}` }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
        <Tag on={1 - reveal} color={C.sub} title="What people see" text="An ordinary page." />
        <Tag on={reveal} color="#FFB547" title="What AI reads" text="Every word, including the line you can't see." />
      </div>
    </AbsoluteFill>
  );
};

const Tag: React.FC<{ on: number; color: string; title: string; text: string }> = ({ on, color, title, text }) => (
  <div style={{ opacity: 0.35 + 0.65 * on, transform: `scale(${0.96 + 0.04 * on})`, transformOrigin: 'left center' }}>
    <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color }}>{title}</div>
    <div style={{ fontSize: 44, fontWeight: 700, marginTop: 10, maxWidth: 560, lineHeight: 1.25 }}>{text}</div>
  </div>
);

const SubLine: React.FC<{ delay: number; text: string }> = ({ delay, text }) => {
  const s = useIn(delay);
  return <div style={{ ...s, fontSize: 34, color: C.sub, marginTop: 36 }}>{text}</div>;
};
