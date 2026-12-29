/** Turns the authored pieces into short road segments, looked up by distance. */
import { STAGES, type PropKind } from '../content/stages';

export const SEG = 4;

export interface Prop {
  kind: PropKind;
  /** In road half-widths from the centre line. */
  offset: number;
  variant: number;
}

export interface Segment {
  stage: number;
  /** Change of heading per segment, which the renderer accumulates. */
  curve: number;
  y1: number;
  y2: number;
  props: Prop[];
  /** First segment of a section: the gate stands here. */
  gate: boolean;
}

export interface Track {
  segments: Segment[];
  length: number;
  /** Distance at which each section starts. */
  starts: number[];
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

export function buildTrack(): Track {
  const segments: Segment[] = [];
  const starts: number[] = [];
  let y = 0;
  STAGES.forEach((stage, index) => {
    starts.push(segments.length * SEG);
    const first = segments.length;
    for (const [metres, bend, climb] of stage.road) {
      const count = Math.round(metres / SEG);
      const ramp = Math.max(1, Math.floor(count * 0.28));
      for (let i = 0; i < count; i++) {
        const fade = i < ramp ? ease(i / ramp) : i > count - ramp ? ease((count - i) / ramp) : 1;
        segments.push({
          stage: index,
          curve: bend * fade,
          y1: y + climb * ease(i / count),
          y2: y + climb * ease((i + 1) / count),
          props: [],
          gate: false,
        });
      }
      y += climb;
    }
    segments[first].gate = true;
    stage.props.forEach((rule, r) => {
      const step = Math.max(1, Math.round(rule.every / SEG));
      let n = 0;
      for (let i = first + 4 + r; i < segments.length; i += step, n++) {
        const sides =
          rule.side === 'both' ? [-1, 1] : rule.side === 'left' ? [-1] : rule.side === 'right' ? [1] : [n % 2 ? 1 : -1];
        for (const side of sides) {
          const wobble = ((i * 7 + r * 13) % 10) / 20;
          segments[i].props.push({
            kind: rule.kind,
            offset: side * (rule.offset + (rule.offset > 1.4 ? wobble : 0)),
            variant: (i * 31 + r * 5 + (side > 0 ? 1 : 0)) % 6,
          });
        }
      }
    });
  });
  return { segments, length: segments.length * SEG, starts };
}

export const segmentAt = (track: Track, z: number): Segment =>
  track.segments[Math.floor((((z % track.length) + track.length) % track.length) / SEG) % track.segments.length];
