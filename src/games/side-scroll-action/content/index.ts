import type { StageId } from '../sim/types';
import { foundry } from './foundry';
import { skyhook } from './skyhook';
import type { StageDef } from './stageTypes';
import { train } from './train';
import { yard } from './yard';

export const STAGES: Record<StageId, StageDef> = { yard, train, foundry, skyhook };

export const STAGE_ORDER: StageId[] = ['yard', 'train', 'foundry', 'skyhook'];
