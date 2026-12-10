import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import { lineSegment, type Segment } from '../../../src/track/segments';
import { coursesFor, type Course } from '../../../src/world/featureCourses';
import { TrackIndex } from '../../../src/world/TrackIndex';

/**
 * Tests : une voie droite (cap `heading`) qui part de (`x`, 0), avec au milieu le passage à niveau
 * de rang `index` ; sa route et le milieu de la pièce.
 */
export function crossingTrack(
  x = 0,
  index = 1,
  heading = 0,
): {
  seg: Segment;
  road: Course;
  courses: Course[];
  mid: { x: number; z: number };
  segments: Segment[];
} {
  const track = new TrackIndex();
  const before = lineSegment({ x, z: 0, heading }, 16, { piece: 'S', index: index - 1 });
  const seg = lineSegment(before.end, FEATURE_LENGTH.crossing, {
    piece: 'CROSSING',
    index,
    startS: x + 16,
    feature: 'crossing',
  });
  const after = lineSegment(seg.end, 16, {
    piece: 'S',
    index: index + 1,
    startS: x + 16 + seg.length,
  });
  for (const s of [before, seg, after]) track.add(s);
  const courses = coursesFor(seg, track);
  const mid = seg.sample(seg.length / 2, { x: 0, z: 0, heading: 0 });
  return { seg, road: courses[0] as Course, courses, mid, segments: [before, seg, after] };
}
