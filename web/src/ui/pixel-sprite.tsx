// Small two-tone pixel sprites. '#' is the sprite color, 'o' its tint, 'w' white, 'k' ink, '.' empty.
export const sprites = {
  gopher: `
.#.....#.
.#######.
##w###w##
#wk###wk#
#########
###www###
###w.w###
.#######.
..#...#..`,
  handoff: `
.........
##.....##
##..#..##
##..##.##
#########
##..##.##
##..#..##
##.....##
.........`,
  pool: `
###.###.###
#w#.#w#.#w#
###.###.###
...........
.#...#...#.
..#..#..#..
...#####...
...#www#...
...#####...`,
  stop: `
..#####..
.#######.
##w###w##
###w#w###
####w####
###w#w###
##w###w##
.#######.
..#####..`,
  lock: `
...###...
..#...#..
..#...#..
.#######.
.#######.
.###w###.
.###w###.
.#######.
.#######.`,
  drop: `
....#....
...###...
...###...
..#####..
.###w###.
.##w####.
.##w####.
..#####..
...###...`,
  list: `
##.######
##.######
.........
##.######
##.######
.........
##.######
##.######
.........`,
  play: `
##.......
####.....
######...
########.
#########
########.
######...
####.....
##.......`,
  signal: `
.#.....#.
#..#.#..#
#.#...#.#
#.#.#.#.#
#.#...#.#
#..#.#..#
.#.....#.
....#....
...###...`,
  lens: `
.####....
#....#...
#.ww.#...
#.w..#...
#....#...
.####....
.....##..
......##.
.......##`,
  bars: `
.........
ooooooooo
ooooooooo
.........
.........
#####....
#####....
.........
.........`,
};

export function PixelSprite({
  art,
  color,
  size = 28,
}: {
  art: keyof typeof sprites;
  color: string;
  size?: number;
}) {
  const rows = sprites[art].trim().split('\n');
  const width = rows[0].length;
  const fills: Record<string, string> = { '#': color, o: color, w: '#fff', k: '#1f2937' };
  return (
    <svg
      viewBox={`0 0 ${width} ${rows.length}`}
      width={size}
      height={(size * rows.length) / width}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          fills[cell] ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill={fills[cell]}
              fillOpacity={cell === 'o' ? 0.35 : 1}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
