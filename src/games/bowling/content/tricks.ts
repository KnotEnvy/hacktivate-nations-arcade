// Spare-shooting trick shots. Posts are rubber bumpers standing on the lane.

export interface Post {
  x: number;
  z: number;
}

export interface Trick {
  name: string;
  hint: string;
  pins: number[];
  posts?: Post[];
}

export const POST_R = 2.6;

export const TRICKS: Trick[] = [
  { name: 'Ten Pin', hint: 'Cross the lane to it. Plastic stays true', pins: [10] },
  { name: 'Lonely Seven', hint: 'The mirror image', pins: [7] },
  { name: 'Clothesline', hint: 'Catch the front pin on its right side', pins: [1, 2, 4, 7] },
  { name: 'The Bucket', hint: 'A firm ball into the middle of it', pins: [2, 4, 5, 8] },
  { name: 'Washout', hint: 'Send the front pins across to the ten', pins: [1, 2, 4, 10] },
  { name: 'Baby Split', hint: 'Drive between, or push one into the other', pins: [3, 10] },
  { name: 'Round the Post', hint: 'Bend it past the bumper', pins: [1, 3, 5], posts: [{ x: 0, z: 440 }] },
  { name: 'The Gate', hint: 'Straight through the middle', pins: [1, 5], posts: [{ x: -7, z: 400 }, { x: 7, z: 400 }] },
  { name: 'Sleeper', hint: 'One hides behind the other', pins: [2, 8] },
  { name: 'Slalom', hint: 'Two bumpers, one swerve', pins: [4, 7, 8], posts: [{ x: -2, z: 300 }, { x: -12, z: 520 }] },
  { name: 'Showtime', hint: 'All ten, with a bumper in your road', pins: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], posts: [{ x: 3, z: 430 }] },
  { name: 'Dime Store Split', hint: 'Clip the five thin and send it right', pins: [5, 10] },
];
