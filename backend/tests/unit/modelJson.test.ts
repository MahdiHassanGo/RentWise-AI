import { describe, expect, it } from 'vitest';
import { extractJsonObject } from '../../src/llm/model';

describe('extractJsonObject', () => {
  it('parses fenced json blocks cleanly', () => {
    const out = extractJsonObject('```json\n{"overview":"Good","pros":[],"cons":[]}\n```');
    expect(out).toEqual({ overview: 'Good', pros: [], cons: [] });
  });

  it('extracts balanced JSON object wrapped in prose and containing braces inside strings', () => {
    const out = extractJsonObject(
      'Here is the summary:\n{"overview":"Quiet {flat} with \\"nice\\" light","pros":["Lift"],"cons":[]}\nHope this helps!',
    );
    expect(out).toEqual({
      overview: 'Quiet {flat} with "nice" light',
      pros: ['Lift'],
      cons: [],
    });
  });

  it('strips think blocks before parsing', () => {
    const out = extractJsonObject('<think>reasoning {ignored}</think>{"overview":"Ok"}');
    expect(out).toEqual({ overview: 'Ok' });
  });
});
