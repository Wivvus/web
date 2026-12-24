import { continuousLines, describeRoute, nearestLng } from './route-lines';

describe('continuousLines', () => {
  it('leaves ordinary routes alone', () => {
    expect(continuousLines([[[41, 2], [42, 3]], [[43, -1], [44, -2]]])).toEqual([[[41, 2], [42, 3]], [[43, -1], [44, -2]]]);
  });

  it('continues past the 180° meridian, in both directions and in later lines', () => {
    expect(continuousLines([[[-17, 179], [-17, -179], [-17, -178]], [[-17, -177], [-17, 179]]]))
      .toEqual([[[-17, 179], [-17, 181], [-17, 182]], [[-17, 183], [-17, 179]]]);
    expect(continuousLines([[[-17, -179], [-17, 179]]])).toEqual([[[-17, -179], [-17, -181]]]);
  });

  it('leaves out empty lines', () => {
    expect(continuousLines([])).toEqual([]);
    expect(continuousLines([[], [[41, 2]], []])).toEqual([[[41, 2]]]);
  });
});

describe('nearestLng', () => {
  it('moves by whole turns', () => {
    expect([nearestLng(-179, 181), nearestLng(179, -181), nearestLng(2, 3)]).toEqual([181, -181, 2]);
  });
});

describe('describeRoute', () => {
  const start: [number, number] = [41, 2];

  for (const [name, points, meetingPoint, text] of [
    ['a loop', [start, [41.2, 2], [41.001, 2]], undefined, 'The route finishes back where it starts.'],
    ['a one-way route', [start, [41.1, 2]], undefined, 'The route finishes about 11 km from its start.'],
    ['the meeting point', [start, [41.03, 2]], { lat: 41, lng: 2.001 }, 'The route starts at the meeting point and finishes about 3.3 km from its start.'],
    ['a meeting point elsewhere', [start, [41.2, 2], start], { lat: 41.004, lng: 2 }, 'The route starts about 400 m from the meeting point and finishes back where it starts.'],
    ['a route across the 180° meridian', [[0, 179.99], [0, 180.01]], { lat: 0, lng: -179.99 }, 'The route starts about 2.2 km from the meeting point and finishes about 2.2 km from its start.'],
    ['one point', [start], undefined, 'Only the start of this route is known.'],
    ['one point at the meeting point', [start], { lat: 41, lng: 2 }, 'The route starts at the meeting point.'],
  ] as [string, [number, number][], { lat: number, lng: number } | undefined, string][]) {
    it(`describes ${name}`, () => expect(describeRoute([points], meetingPoint)).toBe(text));
  }

  it('describes a route without points', () => expect(describeRoute([], { lat: 41, lng: 2 })).toBe("We can't draw this route."));
});
