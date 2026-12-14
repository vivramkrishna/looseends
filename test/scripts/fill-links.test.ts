import { describe, expect, it } from 'vitest';
import { fillLinks } from '../../scripts/fill-links';

const links = { v1: 'https://youtu.be/AAA', v2: 'https://youtu.be/BBB', devpost: 'https://devpost.com/software/loose-ends' };

describe('fillLinks (final URL swap before submitting)', () => {
  it('fills marked spots with a link and keeps the markers, so running it again updates them', () => {
    const md = 'Devpost: <!--link:devpost-->_coming soon_<!--/link--> · V1: <!--link:v1-->_coming soon_<!--/link-->';
    const once = fillLinks(md, links);
    expect(once).toBe('Devpost: <!--link:devpost-->[devpost.com/software/loose-ends](https://devpost.com/software/loose-ends)<!--/link--> · V1: <!--link:v1-->[youtu.be/AAA](https://youtu.be/AAA)<!--/link-->');
    expect(fillLinks(once, { ...links, v1: 'https://youtu.be/CCC' })).toContain('[youtu.be/CCC](https://youtu.be/CCC)');
  });

  it('replaces {{TOKENS}} in the Devpost draft and leaves unknown or missing ones alone', () => {
    expect(fillLinks('Video: {{YOUTUBE_V1}} and {{YOUTUBE_V3}}', links)).toBe('Video: https://youtu.be/AAA and {{YOUTUBE_V3}}');
  });

  it('points the README thumbnail at the submission video', () => {
    expect(fillLinks('[![Watch](docs/images/video-thumbnail.jpg)](docs/submission/VIDEOS.md)', links))
      .toBe('[![Watch](docs/images/video-thumbnail.jpg)](https://youtu.be/AAA)');
    expect(fillLinks('[![Watch](docs/images/video-thumbnail.jpg)](docs/submission/VIDEOS.md)', {})).toContain('(docs/submission/VIDEOS.md)');
  });
});
