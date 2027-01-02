// How heavily the things that matter are drawn. Nothing here is a rule.
//
// An upright phone shows the same 800 units of road as a desk does, on a
// screen a third as wide, so the runner, the hazards and the pickups are the
// same size in the world and much smaller in the hand. They are not drawn any
// larger, which would change what can be seen coming and what touches what.
// They are drawn heavier: a thicker keyline, a darker shadow on the road, a
// brighter lit edge.

export const weight = {
  /** True on an upright phone. */
  tall: false,
};
