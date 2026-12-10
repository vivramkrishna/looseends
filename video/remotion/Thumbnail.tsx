// YouTube / README thumbnail: the hero illustration (generated with ChatGPT, no text in it) plus the title.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { C, fontFamily } from './theme';

export const Thumbnail: React.FC = () => (
  <AbsoluteFill style={{ fontFamily, color: C.text }}>
    <Img src={staticFile('hero.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    <AbsoluteFill style={{ background: 'linear-gradient(90deg, rgba(5,12,30,.94) 0%, rgba(5,12,30,.8) 36%, rgba(5,12,30,0) 60%)' }} />
    <div style={{ position: 'absolute', left: 110, top: 230, width: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22, fontSize: 40, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <svg width="58" height="58" viewBox="0 0 34 34"><path d="M4 22 C 10 6, 18 6, 17 17 S 24 28, 30 12" fill="none" stroke={C.accent} strokeWidth="3.2" strokeLinecap="round" /><circle cx="4" cy="22" r="3" fill={C.warn} /><circle cx="30" cy="12" r="3" fill={C.good} /></svg>
        LOOSE ENDS
      </div>
      <div style={{ fontSize: 108, fontWeight: 800, lineHeight: 1.02, marginTop: 34 }}>
        Someone leaves.<br /><span style={{ color: '#FFB547' }}>What breaks?</span>
      </div>
      <div style={{ fontSize: 40, fontWeight: 500, color: C.sub, marginTop: 40, lineHeight: 1.3 }}>
        Find every loose end in Jira and<br />Confluence before deactivation.
      </div>
    </div>
  </AbsoluteFill>
);
