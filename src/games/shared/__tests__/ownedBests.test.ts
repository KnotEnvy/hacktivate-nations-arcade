import { OwnedBests, claimKey } from '@/games/shared/save/ownedBests';
import { setSaveOwner } from '@/games/shared/save/GameSave';

const KEY = 'snake_best';
const as = (owner: string | null) => {
  setSaveOwner(owner);
  return new OwnedBests('snake');
};

beforeEach(() => localStorage.clear());
afterAll(() => setSaveOwner(null));

it('keeps each account its own best', () => {
  as('ann').write(KEY, '90');
  expect(as('ben').read(KEY)).toBeNull();
  as('ben').write(KEY, '10');
  expect(as('ann').read(KEY)).toBe('90');
});

it('lets the first account take the old device-wide value over, once', () => {
  localStorage.setItem(KEY, '70');
  expect(as('ann').read(KEY)).toBe('70');
  expect(as('ben').read(KEY)).toBeNull();
  as('ann').write(KEY, '120');
  expect(as('ann').read(KEY)).toBe('120');
  // The old key is left as it was.
  expect(localStorage.getItem(KEY)).toBe('70');
});

it('shows the old value signed out without claiming it', () => {
  localStorage.setItem(KEY, '70');
  expect(as(null).read(KEY)).toBe('70');
  expect(localStorage.getItem(claimKey(KEY))).toBeNull();
  expect(as('ann').read(KEY)).toBe('70');
});

it('files a best under the account that started the run', () => {
  const ann = as('ann');
  expect(ann.read(KEY)).toBeNull();
  // Someone else signs in before the run is over.
  setSaveOwner('ben');
  ann.write(KEY, '55');
  expect(as('ben').read(KEY)).toBeNull();
  expect(as('ann').read(KEY)).toBe('55');
});

it('reads a damaged slot as no best', () => {
  localStorage.setItem('hna-save:snake:ann', '{not json');
  expect(as('ann').read(KEY)).toBeNull();
});
