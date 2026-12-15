'use client';

import { Stepper } from './stepper';

/**
 * The steps of writing a requirement: route, Syarat Am, Syarat Khas, check and send. The route is chosen once (step
 * 1, before the draft exists), so in the editor only the later steps can be opened.
 */
export function RequirementSteps({ labels, step, onStep }: { labels: readonly string[]; step: number; onStep?: (index: number) => void }) {
  return <Stepper labels={labels} step={step} onStep={onStep} from={1} />;
}
