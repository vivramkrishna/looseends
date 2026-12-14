// One video = its timeline's scenes in sequence. Each scene: picture (clip/still/card/diagram/code/terminal),
// narration audio, burned-in sentence captions, and an optional label chip (dates, log ids, step numbers).
import React from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Timeline, TimelineScene } from '../edit/types';
import { Card } from './Cards';
import { Clip, Still } from './Clip';
import { CodeView, TermView } from './Code';
import { C, fontFamily } from './theme';

export const VideoFromTimeline: React.FC<{ timeline: Timeline }> = ({ timeline }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {timeline.scenes.map((s) => (
        <Sequence key={s.id} from={Math.round(s.start * fps)} durationInFrames={Math.round(s.duration * fps)} name={s.id}>
          <SceneView scene={s} framed={!!timeline.framed} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const Picture: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const sh = scene.shot;
  if ('clip' in sh) return scene.clip ? <Clip scene={scene} /> : <Missing text={`clip ${sh.clip} not recorded yet`} />;
  if ('still' in sh) return <Still src={sh.still} zoom={sh.zoom} fit={sh.fit} size={sh.size} />;
  if ('card' in sh) return <Card spec={sh.card} />;
  if ('diagram' in sh) return <Missing text={`diagram ${sh.diagram}`} />;
  if ('code' in sh) return <CodeView {...sh.code} />;
  if ('term' in sh) return <TermView {...sh.term} />;
  if ('video' in sh) return scene.clip ? <Clip scene={scene} /> : <Missing text={`video ${sh.video}`} />;
  return null;
};

const SceneView: React.FC<{ scene: TimelineScene; framed: boolean }> = ({ scene, framed }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fade = interpolate(frame, [0, 5], [0.0, 1], { extrapolateRight: 'clamp' });
  const isCard = 'card' in scene.shot;
  const isRecording = 'clip' in scene.shot || 'video' in scene.shot;
  if (framed && isRecording) {
    // The recording sits in a rounded frame on the dark backdrop; the label becomes a headline above it.
    return (
      <AbsoluteFill style={{ background: `radial-gradient(1400px 800px at 50% 0%, #1A2640 0%, ${C.bg} 65%)` }}>
        {scene.label ? <Headline text={scene.label} /> : null}
        <AbsoluteFill style={{ transform: 'translateY(46px) scale(0.84)', transformOrigin: 'center center', borderRadius: 26, overflow: 'hidden', boxShadow: '0 40px 120px rgba(0,0,0,.6)', border: `2px solid ${C.line}` }}>
          <Picture scene={scene} />
        </AbsoluteFill>
        {scene.audio ? <Audio src={staticFile(scene.audio.file)} /> : null}
        <Captions scene={scene} t={frame / fps} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: isCard ? fade : 1 }}>
        <Picture scene={scene} />
      </AbsoluteFill>
      {scene.label && !isCard ? <Label text={scene.label} /> : null}
      {scene.audio ? <Audio src={staticFile(scene.audio.file)} /> : null}
      <Captions scene={scene} t={frame / fps} />
    </AbsoluteFill>
  );
};

const Label: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [6, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 40, top: 36, opacity: o, maxWidth: 1100, padding: '12px 22px', borderRadius: 12, background: 'rgba(11,15,23,.84)', borderLeft: `6px solid ${C.accent}`, color: C.text, fontFamily, fontSize: 28, fontWeight: 600, lineHeight: 1.3 }}>
      {text}
    </div>
  );
};

const Headline: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [2, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const y = interpolate(frame, [2, 12], [10, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 30, height: 70, display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: o, transform: `translateY(${y}px)` }}>
      <div style={{ color: C.text, fontFamily, fontSize: Math.min(38, Math.floor(3300 / Math.max(1, text.length))), fontWeight: 700, letterSpacing: -0.3, whiteSpace: 'nowrap', maxWidth: 1840, overflow: 'hidden', textOverflow: 'ellipsis' }}>
        <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 6, background: C.accent, marginRight: 18, verticalAlign: 'middle' }} />
        {text}
      </div>
    </div>
  );
};

const Captions: React.FC<{ scene: TimelineScene; t: number }> = ({ scene, t }) => {
  const cur = scene.captions.find((c) => t >= c.start - 0.05 && t <= c.end + 0.25);
  if (!cur) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 52, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ maxWidth: 1500, padding: '14px 28px', borderRadius: 14, background: 'rgba(8,10,16,.86)', color: '#fff', fontFamily, fontSize: 40, fontWeight: 600, lineHeight: 1.3, textAlign: 'center' }}>
        {cur.text}
      </div>
    </div>
  );
};

const Missing: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ background: '#2B1B1B', color: '#FFB4AB', fontFamily, fontSize: 44, justifyContent: 'center', alignItems: 'center' }}>{text}</AbsoluteFill>
);
