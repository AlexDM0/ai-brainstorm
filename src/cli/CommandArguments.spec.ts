import { describe, expect, test } from 'bun:test';
import { CommandLineError, readCommandArguments } from './CommandArguments.ts';

/** A mistyped option must be named, not taken for a file or left out in silence. */

const ACCEPTED = { positionalLimit: 1, optionNames: ['port', 'topic'] };

function read(...commandArguments: string[]) {
  const { positional, options } = readCommandArguments(commandArguments, ACCEPTED);

  return { positional, options: Object.fromEntries(options) };
}

describe('reads', () => {
  test('an option with its value apart and with an equals sign', () => {
    expect(read('my.json', '--port', '4500')).toEqual({ positional: ['my.json'], options: { port: '4500' } });
    expect(read('--port=4500', 'my.json')).toEqual({ positional: ['my.json'], options: { port: '4500' } });
  });

  test('a value that holds an equals sign or starts with dashes', () => {
    expect(read('--topic=Is a=b?').options).toEqual({ topic: 'Is a=b?' });
    expect(read('--topic=--fast or not?').options).toEqual({ topic: '--fast or not?' });
    expect(read('--topic', 'Is a=b?').options).toEqual({ topic: 'Is a=b?' });
  });

  test('nothing from nothing', () => {
    expect(read()).toEqual({ positional: [], options: {} });
  });
});

describe('refuses', () => {
  test('an option it does not know', () => {
    for (const option of ['--prot', '--prot=4500', '-p', '--toString']) {
      expect(() => read(option, '4500')).toThrow(new CommandLineError(`Unknown option ${option.split('=')[0]}; "brainstorm help" shows the usage.`));
    }
  });

  test('an option without a value', () => {
    for (const commandArguments of [['--port'], ['--port='], ['--port', ''], ['--port', '--topic', 'Example']]) {
      expect(() => read(...commandArguments)).toThrow(new CommandLineError('--port needs a value.'));
    }
  });

  test('more arguments than the command takes', () => {
    expect(() => read('my.json', '4500')).toThrow(new CommandLineError('Unexpected argument "4500"; "brainstorm help" shows the usage.'));
  });
});
