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

import { profileTree } from './flamegraph';

test('flamegraph combines root-first sample paths without double counting', () => {
  const root = profileTree(
    {
      types: ['cpu'],
      units: ['ns'],
      total: [10],
      functions: [],
      samples: [
        { stack: ['leaf', 'main'], values: [4] },
        { stack: ['other', 'main'], values: [6] },
      ],
    },
    0,
  );
  expect(root.value).toBe(10);
  expect(root.children.get('main')?.value).toBe(10);
  expect(root.children.get('main')?.children.get('leaf')?.value).toBe(4);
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
