import { neighbour } from '../gridNavigation';

// Two shelves: three cards, then two (the second shelf hover-lifted by 2px).
const card = (column: number, row: number, lift = 0) => ({
  left: column * 100,
  top: row * 200 - lift,
  width: 90,
});
const boxes = [card(0, 0), card(1, 0), card(2, 0), card(0, 1), card(1, 1, 2)];

it('walks reading order sideways and stops at the ends', () => {
  expect(neighbour(boxes, 2, 'ArrowRight')).toBe(3);
  expect(neighbour(boxes, 0, 'ArrowLeft')).toBeNull();
  expect(neighbour(boxes, 4, 'ArrowRight')).toBeNull();
});

it('moves to the closest card in the next row', () => {
  expect(neighbour(boxes, 2, 'ArrowDown')).toBe(4);
  expect(neighbour(boxes, 3, 'ArrowUp')).toBe(0);
  expect(neighbour(boxes, 0, 'ArrowUp')).toBeNull();
  expect(neighbour(boxes, 4, 'ArrowDown')).toBeNull();
});

it('leaves other keys alone', () => {
  expect(neighbour(boxes, 0, 'Tab')).toBeNull();
});
