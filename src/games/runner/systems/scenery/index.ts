// One painter per stage.

import type { EnvironmentTheme } from '../EnvironmentSystem';
import { canopy } from './canopy';
import { city } from './city';
import { coast } from './coast';
import { dunes } from './dunes';
import type { Scenery } from './kit';
import { meadow } from './meadow';

const SCENERY: Record<EnvironmentTheme, Scenery> = {
  day: meadow,
  sunset: coast,
  night: city,
  desert: dunes,
  forest: canopy,
};

export const sceneryFor = (theme: EnvironmentTheme): Scenery => SCENERY[theme];
