// Code and terminal inserts for V4: real file lines (embedded by edit/build.ts) and real command output.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { C, fontFamily } from './theme';

const MONO = '"JetBrains Mono", "DejaVu Sans Mono", "Liberation Mono", monospace';
const KW = /\b(export|const|let|function|return|if|else|for|of|in|type|interface|import|from|await|async|new|throw|case|switch)\b/g;

const Line: React.FC<{ text: string }> = ({ text }) => {
  const parts: React.ReactNode[] = [];
  const comment = text.indexOf('//');
  const code = comment >= 0 ? text.slice(0, comment) : text;
  let last = 0;
  for (const m of code.matchAll(/('[^']*'|"[^"]*"|`[^`]*`)|\b(export|const|let|function|return|if|else|for|of|in|type|interface|import|from|await|async|new|throw|case|switch)\b/g)) {
    parts.push(code.slice(last, m.index));
    parts.push(<span key={m.index} style={{ color: m[1] ? '#A6E3A1' : '#C4A7FF' }}>{m[0]}</span>);
    last = m.index! + m[0].length;
  }
  parts.push(code.slice(last));
  if (comment >= 0) parts.push(<span key="c" style={{ color: '#7E8AA3' }}>{text.slice(comment)}</span>);
  void KW;
  return <>{parts}</>;
};

export const CodeView: React.FC<{ file: string; from: number; to: number; title?: string; lines?: string[] }> = ({ file, from, title, lines = [] }) => {
  const frame = useCurrentFrame();
  const MAX = 100;
  const shown = lines.map((l) => (l.length > MAX ? `${l.slice(0, MAX - 1)}…` : l));
  const longest = Math.max(20, ...shown.map((l) => l.length));
  // Fit the block: ~0.6 em per mono char across ~1440 px, and the lines within ~760 px of height.
  const fontSize = Math.min(30, Math.floor(1440 / (longest * 0.6)), Math.floor(680 / (shown.length * 1.55)));
  return (
    <AbsoluteFill style={{ background: C.bg, justifyContent: 'center', alignItems: 'center', paddingBottom: 150 }}>
      <div style={{ width: 1600, background: '#0F1522', border: `2px solid ${C.line}`, borderRadius: 20, overflow: 'hidden', boxShadow: '0 40px 100px rgba(0,0,0,.55)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 26px', background: '#131B2B', borderBottom: `2px solid ${C.line}`, fontFamily, color: C.sub, fontSize: 26 }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: '#F87168' }} />
          <span style={{ width: 14, height: 14, borderRadius: 7, background: '#F5CD47' }} />
          <span style={{ width: 14, height: 14, borderRadius: 7, background: '#4BCE97' }} />
          <span style={{ marginLeft: 16 }}>{title ?? file}</span>
        </div>
        <div style={{ padding: '26px 0', fontFamily: MONO, fontSize, lineHeight: 1.55, color: '#E6EAF2' }}>
          {shown.map((l, i) => (
            <div key={i} style={{ display: 'flex', opacity: interpolate(frame, [i * 2, i * 2 + 8], [0, 1], { extrapolateRight: 'clamp' }) }}>
              <span style={{ width: 90, textAlign: 'right', paddingRight: 26, color: '#56607A' }}>{from + i}</span>
              <span style={{ whiteSpace: 'pre' }}><Line text={l} /></span>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const TermView: React.FC<{ title: string; lines: string[] }> = ({ title, lines }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.bg, justifyContent: 'center', alignItems: 'center', paddingBottom: 150 }}>
      <div style={{ width: 1500, background: '#05070C', border: `2px solid ${C.line}`, borderRadius: 20, overflow: 'hidden', boxShadow: '0 40px 100px rgba(0,0,0,.55)' }}>
        <div style={{ padding: '16px 26px', background: '#111827', color: C.sub, fontFamily, fontSize: 26 }}>{title}</div>
        <div style={{ padding: '28px 34px', fontFamily: MONO, fontSize: 30, lineHeight: 1.6, color: '#D7DEEA' }}>
          {lines.map((l, i) => (
            <div key={i} style={{ whiteSpace: 'pre', opacity: interpolate(frame, [i * 5, i * 5 + 6], [0, 1], { extrapolateRight: 'clamp' }), color: /pass|✓/i.test(l) ? C.good : /fail/i.test(l) ? C.bad : undefined }}>{l}</div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
