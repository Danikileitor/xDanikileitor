import { describe, expect, it } from 'vitest';
import { classifyTier } from '../netlify/functions/_lib/tiers';

describe('classifyTier', () => {
  it('puts BST up to 399 in tier C', () => {
    expect(classifyTier(399, false)).toBe('C');
  });

  it('puts BST 400–499 in tier B', () => {
    expect(classifyTier(400, false)).toBe('B');
    expect(classifyTier(499, false)).toBe('B');
  });

  it('puts BST 500–569 in tier A', () => {
    expect(classifyTier(500, false)).toBe('A');
    expect(classifyTier(569, false)).toBe('A');
  });

  it('puts BST 570+ non-legendary in tier S', () => {
    expect(classifyTier(570, false)).toBe('S');
  });

  it('puts every legendary or mythical in tier Z regardless of BST', () => {
    expect(classifyTier(680, true)).toBe('Z');
    expect(classifyTier(300, true)).toBe('Z');
  });
});
