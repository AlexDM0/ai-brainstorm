/** The environment variables that the server listens to; an argument of a command wins from each of them. */
export const ServerEnvironment = {
  /** The board file, instead of `board.json` in the current folder. */
  get boardFile(): string | undefined {
    return process.env.BOARD_FILE;
  },

  /** The port, instead of the default one. */
  get port(): string | undefined {
    return process.env.PORT;
  },

  /** The topic of a new board. */
  get topic(): string | undefined {
    return process.env.TOPIC;
  },

  /** `production` turns off the reloading of the page while its code changes. */
  get isDevelopment(): boolean {
    return process.env.NODE_ENV !== 'production';
  },
} as const;
