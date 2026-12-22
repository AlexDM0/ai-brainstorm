/** What User typed or chose and has not sent yet, kept across renders until the server took it. */
export class Drafts {
  private readonly values = new Map<string, string>();
  private readonly keysInFlight = new Set<string>();

  get(key: string): string | undefined {
    return this.values.get(key);
  }

  set(key: string, value: string): void {
    this.values.set(key, value);
  }

  isSending(key: string): boolean {
    return this.keysInFlight.has(key);
  }

  /** Lets go of the drafts once `send` succeeds, except one that User changed meanwhile. What is under way is not sent twice. */
  async sendAndRelease(keys: string[], send: () => Promise<boolean>): Promise<void> {
    if (keys.some((key) => this.isSending(key))) return;
    const sentValues = keys.map((key) => ({ key, value: this.values.get(key) }));

    for (const key of keys) this.keysInFlight.add(key);

    try {
      if (!(await send())) return;

      for (const { key, value } of sentValues) {
        if (this.values.get(key) === value) this.values.delete(key);
      }
    } finally {
      for (const key of keys) this.keysInFlight.delete(key);
    }
  }
}
