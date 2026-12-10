import { expect, test } from 'bun:test';
import { importJSON, ns, waitingTime } from './model';

test('malformed imports fail loudly', () => {
  expect(() => importJSON({ schema: 1 })).toThrow();
  expect(() => importJSON({ events: [], goroutines: [], duration: -1 })).toThrow();
});
test('durations keep units', () => {
  expect(ns(1000000)).toBe('1.00 ms');
  expect(waitingTime()).toBe(0);
});

test('malformed profile reports are rejected before rendering', () => {
  expect(() =>
    importJSON({
      schema: 1,
      mode: 'profile',
      command: [],
      output: '',
      warnings: [],
      durationMs: 0,
      exitCode: 0,
      profiles: { cpu: { samples: [null] } },
    }),
  ).toThrow();
});
