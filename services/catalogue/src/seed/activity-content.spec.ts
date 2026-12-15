import { activityContent } from './activity-content.js';
import { sampleCatalogue } from './sample-catalogue.js';

describe('activity content', () => {
  it('exists for every seeded activity', () => {
    for (const a of sampleCatalogue.activities) expect(activityContent[a.key], a.key).toBeDefined();
  });

  it('has a valid answer and both languages for every step', () => {
    for (const [key, a] of Object.entries(activityContent)) {
      expect(a.key).toBe(key);
      expect(a.content.steps.length).toBeGreaterThan(0);
      for (const s of a.content.steps) {
        expect(s.answer).toBeGreaterThanOrEqual(0);
        expect(s.answer).toBeLessThan(s.options.length);
        for (const text of [s.prompt, s.explain, ...s.options]) {
          expect(text.ms.trim()).not.toBe('');
          expect(text.en.trim()).not.toBe('');
        }
      }
    }
  });
});
