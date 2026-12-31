import { describe, expect, it } from 'vitest';
import { extractQueryIntent } from '../../src/llm/tools';
import { redactPiiAndSecrets } from '../../src/utils/redact';

describe('Dhaka rental search intent', () => {
  it.each(['৳35,000', '৩৫,০০০ টাকা', 'BDT 35k', 'Tk. ৩৫০০০', '35,000৳'])(
    'keeps the cap and bedroom count for %s',
    (amount) => {
      const query = redactPiiAndSecrets(`২-bedroom apartment in Mirpur, budget: ${amount}`);
      expect(extractQueryIntent(query)).toMatchObject({
        neighborhood: 'Mirpur',
        minBedrooms: 2,
        maxTotalMonthlyCostMajor: 35000,
      });
    },
  );

  it('does not treat floor area as a price', () => {
    expect(extractQueryIntent('Mirpur flat, ১২০০ sqft')).not.toHaveProperty(
      'maxTotalMonthlyCostMajor', expect.any(Number),
    );
  });
});
