interface Box {
  left: number;
  top: number;
  width: number;
}

const centre = (box: Box) => box.left + box.width / 2;

/**
 * Which card an arrow key moves to, given cards in reading order. Up and down
 * go to the nearest card in the next row, however the rows are filled.
 */
export function neighbour(
  boxes: Box[],
  from: number,
  key: string
): number | null {
  if (key === 'ArrowLeft') return from > 0 ? from - 1 : null;
  if (key === 'ArrowRight') return from < boxes.length - 1 ? from + 1 : null;
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;

  const here = boxes[from];
  const sign = key === 'ArrowDown' ? 1 : -1;
  // Cards in one row share a top, give or take a hover lift.
  const beyond = boxes
    .map((box, index) => ({ box, index, gap: (box.top - here.top) * sign }))
    .filter(candidate => candidate.gap > 8);
  if (beyond.length === 0) return null;
  const row = Math.min(...beyond.map(candidate => candidate.gap));
  const distance = (box: Box) => Math.abs(centre(box) - centre(here));
  return beyond
    .filter(candidate => candidate.gap - row < 8)
    .sort((a, b) => distance(a.box) - distance(b.box))[0].index;
}
