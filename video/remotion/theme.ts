// Visual language for every video: dark cards, one sans font, Atlassian-like blue accent, high-contrast captions.
import { loadFont } from '@remotion/google-fonts/Inter';

export const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700', '800'], subsets: ['latin'] });

export const C = {
  bg: '#0B0F17',
  bg2: '#111827',
  panel: '#161E2E',
  line: '#2A3447',
  text: '#F3F5F9',
  sub: '#A9B4C8',
  accent: '#4C9AFF',
  accent2: '#9F8FEF',
  good: '#4BCE97',
  warn: '#F5CD47',
  bad: '#F87168',
};
