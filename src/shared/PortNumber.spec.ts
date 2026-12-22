import { expect, test } from 'bun:test';
import { portNumberIn } from './PortNumber.ts';

/** A port comes from the command line or the environment; 0 lets the system pick a free one. */

test('reads a port', () => {
  expect([portNumberIn('0'), portNumberIn('4500'), portNumberIn('65535')]).toEqual([0, 4500, 65_535]);
});

test('finds no port in anything else', () => {
  for (const text of ['abc', '', '-1', '4500.5', '4500a', '65536', '1e3']) expect(portNumberIn(text)).toBeNull();
});
