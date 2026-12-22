export interface CommentDraft {
  readonly key:     string;
  /** The start of the block that User commented on, also when Claude reworded that block since. */
  readonly excerpt: string;
  blockIndex:       number;
  text:             string;
  isSending:        boolean;
}

interface PlacedComment {
  draft:      CommentDraft;
  blockIndex: number;
}

/** The comments on the plan that User is typing, each on its block of a plan that Claude can rewrite meanwhile. */
export class CommentDrafts {
  private drafts: CommentDraft[] = [];
  private openedCount = 0;

  /** Goes on with the comment that is open on this block, or starts one. An empty one elsewhere closes. */
  open(blockIndex: number, excerpt: string): CommentDraft {
    const existing = this.drafts.find((draft) => !draft.isSending && draft.blockIndex === blockIndex && draft.excerpt === excerpt);

    if (existing) return existing;
    this.openedCount += 1;
    const opened: CommentDraft = { key: `comment-${this.openedCount}`, excerpt, blockIndex, text: '', isSending: false };
    this.drafts = [...this.drafts.filter((draft) => draft.text.trim() !== ''), opened];

    return opened;
  }

  close(closed: CommentDraft): void {
    this.drafts = this.drafts.filter((draft) => draft !== closed);
  }

  /** Where each comment belongs among the blocks: on the same text, or else where it was. One on its way is left out. */
  placedAmong(excerpts: string[]): PlacedComment[] {
    return this.drafts.filter((draft) => !draft.isSending).map((draft) => {
      const distanceTo = (index: number) => Math.abs(index - draft.blockIndex);
      const [nearest] = excerpts.flatMap((excerpt, index) => (excerpt === draft.excerpt ? [index] : [])).sort((a, b) => distanceTo(a) - distanceTo(b));

      if (nearest === undefined) return { draft, blockIndex: Math.max(0, Math.min(draft.blockIndex, excerpts.length - 1)) };
      draft.blockIndex = nearest;

      return { draft, blockIndex: nearest };
    });
  }

  /** Closes the comment once `send` succeeds; after a failure it is open again. */
  async sendAndClose(draft: CommentDraft, send: () => Promise<boolean>): Promise<void> {
    if (draft.isSending) return;
    draft.isSending = true;

    try {
      if (await send()) this.close(draft);
    } finally {
      draft.isSending = false;
    }
  }
}
