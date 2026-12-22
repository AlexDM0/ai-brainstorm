/** A mistake on the command line, with the sentence that says what it is. */
export class CommandLineError extends Error {}

export interface AcceptedArguments {
  positionalLimit: number;
  optionNames:     string[];
}

export interface CommandArguments {
  positional: string[];
  options:    Map<string, string>;
}

/** Reads `--name value` and `--name=value`; a value that starts with `--` can only be given in the second way. */
export function readCommandArguments(commandArguments: string[], { positionalLimit, optionNames }: AcceptedArguments): CommandArguments {
  const positional: string[] = [];
  const options = new Map<string, string>();
  const remaining = [...commandArguments];

  for (let argument = remaining.shift(); argument !== undefined; argument = remaining.shift()) {
    if (!argument.startsWith('-')) {
      if (positional.length === positionalLimit) throw new CommandLineError(`Unexpected argument "${argument}"; "brainstorm help" shows the usage.`);
      positional.push(argument);
      continue;
    }

    const [option = '', ...valueParts] = argument.split('=');
    const name = optionNames.find((candidate) => `--${candidate}` === option);

    if (name === undefined) throw new CommandLineError(`Unknown option ${option}; "brainstorm help" shows the usage.`);
    const nextIsValue = remaining[0] !== undefined && !remaining[0].startsWith('--');
    const value = valueParts.length > 0 ? valueParts.join('=') : nextIsValue && remaining.shift();

    if (!value) throw new CommandLineError(`${option} needs a value.`);
    options.set(name, value);
  }

  return { positional, options };
}
