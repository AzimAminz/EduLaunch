import { containing } from './like.js';

it('reads % and _ typed by a person as plain characters', () => {
  expect(containing('sains')).toBe('%sains%');
  expect(containing('100%')).toBe('%100\\%%');
  expect(containing('a_b\\c')).toBe('%a\\_b\\\\c%');
});
