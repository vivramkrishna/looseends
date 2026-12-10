// Five compositions, each sized from its timeline JSON (built by edit/build.ts).
import React from 'react';
import { Composition, staticFile } from 'remotion';
import type { Timeline } from '../edit/types';
import { VideoFromTimeline } from './Video';
import { Thumbnail } from './Thumbnail';

const EMPTY: Timeline = { video: '', title: '', fps: 30, width: 1920, height: 1080, duration: 1, scenes: [] };
const VIDEOS = ['v1', 'v2', 'v3', 'v4', 'v5'];

export const RemotionRoot: React.FC = () => (
  <>
    {VIDEOS.map((v) => (
      <Composition
        key={v}
        id={v.toUpperCase()}
        component={({ timeline }: { timeline: Timeline }) => <VideoFromTimeline timeline={timeline} />}
        width={1920}
        height={1080}
        fps={30}
        durationInFrames={30}
        defaultProps={{ timeline: EMPTY }}
        calculateMetadata={async () => {
          const timeline: Timeline = await fetch(staticFile(`timeline/${v}.json`)).then((r) => r.json());
          return { durationInFrames: Math.max(1, Math.round(timeline.duration * timeline.fps)), props: { timeline } };
        }}
      />
    ))}
    <Composition id="Thumbnail" component={Thumbnail} width={1920} height={1080} fps={30} durationInFrames={1} />
  </>
);
