// A recorded clip with eased zooms to logged clicks/markers, speed-up when the recording is longer than the
// narration (shown as a ×N chip), and a held last frame when it is shorter.
import React from 'react';
import { AbsoluteFill, Easing, Freeze, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Box, TimelineScene } from '../edit/types';
import { C, fontFamily } from './theme';

const ZOOM_SEC = 0.85;

function boxAt(t: number, zooms: { t: number; box: Box | null }[], vp: { width: number; height: number }): Box {
  const full: Box = { x: 0, y: 0, width: vp.width, height: vp.height };
  let prev = full;
  for (let i = 0; i < zooms.length; i++) {
    const z = zooms[i]!;
    const target = z.box ?? full;
    if (t < z.t) return prev;
    if (t < z.t + ZOOM_SEC) {
      const k = Easing.inOut(Easing.cubic)((t - z.t) / ZOOM_SEC);
      return {
        x: prev.x + (target.x - prev.x) * k,
        y: prev.y + (target.y - prev.y) * k,
        width: prev.width + (target.width - prev.width) * k,
        height: prev.height + (target.height - prev.height) * k,
      };
    }
    prev = target;
  }
  return prev;
}

export const Clip: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const c = scene.clip!;
  const playFrames = Math.max(1, Math.floor(((c.to - c.from) / c.rate) * fps));
  const f = Math.min(frame, playFrames - 1);
  const t = f / fps;
  const b = boxAt(t, c.zooms, c.viewport);
  const k = width / c.viewport.width; // css px → output px
  const scale = c.viewport.width / b.width;
  const video = (
    <OffthreadVideo src={staticFile(c.src)} startFrom={Math.round(c.from * fps)} playbackRate={c.rate} muted={!c.audio}
      style={{ width: '100%', height: '100%' }} />
  );
  return (
    <AbsoluteFill style={{ backgroundColor: '#fff', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `scale(${scale}) translate(${-b.x * k}px, ${-b.y * k}px)` }}>
        {frame >= playFrames ? <Freeze frame={playFrames - 1}>{video}</Freeze> : video}
      </AbsoluteFill>
      {c.rate > 1.25 && frame < playFrames ? <SpeedChip rate={c.rate} /> : null}
    </AbsoluteFill>
  );
};

const SpeedChip: React.FC<{ rate: number }> = ({ rate }) => (
  <div style={{ position: 'absolute', right: 40, top: 36, padding: '8px 16px', borderRadius: 10, background: 'rgba(11,15,23,.78)', color: C.text, fontFamily, fontSize: 26, fontWeight: 700 }}>
    ▶▶ {rate.toFixed(rate >= 2 ? 0 : 1)}×
  </div>
);

export const Still: React.FC<{ src: string; zoom?: Box; fit?: 'contain' | 'cover'; size?: { width: number; height: number } }> = ({ src, zoom, fit = 'contain', size }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width: W, height: H } = useVideoConfig();
  const s = interpolate(frame, [0, durationInFrames], [1, 1.06]);
  if (zoom && size) {
    // Spotlight one part of a diagram: fit the box (with some context around it) above the caption band,
    // dim everything else, and draw an accent outline that fades in.
    const pad = 1.3;
    const scale = Math.min(2, (W - 160) / (zoom.width * pad), (H - 300) / (zoom.height * pad)) * s;
    const cx = W / 2, cy = (H - 140) / 2 + 10;
    const left = cx - (zoom.x + zoom.width / 2) * scale;
    const top = cy - (zoom.y + zoom.height / 2) * scale;
    const o = interpolate(frame, [4, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill style={{ background: '#fff', overflow: 'hidden' }}>
        <img src={staticFile(src)} style={{ position: 'absolute', left, top, width: size.width * scale, height: size.height * scale }} />
        <div style={{ position: 'absolute', left: left + zoom.x * scale - 12, top: top + zoom.y * scale - 12, width: zoom.width * scale + 24, height: zoom.height * scale + 24,
          borderRadius: 18, border: `6px solid ${C.accent}`, boxShadow: `0 0 0 4000px rgba(11,15,23,${0.45 * o})`, opacity: o }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: C.bg, justifyContent: 'center', alignItems: 'center', padding: 60 }}>
      <img src={staticFile(src)} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: fit, transform: `scale(${s})`, borderRadius: 14, boxShadow: '0 30px 80px rgba(0,0,0,.5)' }} />
    </AbsoluteFill>
  );
};
