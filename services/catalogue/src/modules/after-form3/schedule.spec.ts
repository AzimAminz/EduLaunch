import { expectedSession, kvDue, packagesDue, shouldRead } from './schedule.js';

const at = (text: string) => new Date(`${text}+08:00`);

describe('the yearly look at the choices after Form 3', () => {
  it('expects next year\'s intake from 1 July, Malaysian time', () => {
    expect(expectedSession(at('2027-06-30T23:59:00'))).toBe('2027');
    expect(expectedSession(at('2027-07-01T00:00:00'))).toBe('2028');
    expect(expectedSession(at('2028-01-01T00:30:00'))).toBe('2028');
    expect(kvDue('2027', at('2026-12-30T12:00:00'))).toBe(false);
    expect(kvDue('2027', at('2027-07-01T00:00:00'))).toBe(true);
  });

  it('asks for the school packages once after each 1 July', () => {
    const checked = at('2026-12-29T08:00:00');
    expect(packagesDue(checked, at('2027-06-30T12:00:00'))).toBe(false);
    expect(packagesDue(checked, at('2027-07-01T00:00:00'))).toBe(true);
    expect(packagesDue(checked, at('2028-02-01T00:00:00'))).toBe(true);
    expect(packagesDue(at('2027-07-05T00:00:00'), at('2028-02-01T00:00:00'))).toBe(false);
  });

  it('reads the portal weekly until the session opens, the next day after a failure, and never when up to date', () => {
    const now = at('2027-07-10T12:00:00');
    expect(shouldRead('2027', null, now)).toBe(true);
    expect(shouldRead('2028', null, now)).toBe(false);
    expect(shouldRead('2027', { status: 'not_open', startedAt: at('2027-07-04T12:00:00') }, now)).toBe(false);
    expect(shouldRead('2027', { status: 'not_open', startedAt: at('2027-07-03T12:00:00') }, now)).toBe(true);
    expect(shouldRead('2027', { status: 'failed', startedAt: at('2027-07-09T12:00:00') }, now)).toBe(true);
  });
});
