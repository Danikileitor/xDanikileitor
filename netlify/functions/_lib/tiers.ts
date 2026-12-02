import type { Tier } from '../../../shared/types';

export function classifyTier(bst: number, isLegendaryOrMythical: boolean): Tier {
  if (isLegendaryOrMythical) return 'Z';
  if (bst <= 399) return 'C';
  if (bst <= 499) return 'B';
  if (bst <= 569) return 'A';
  return 'S';
}
