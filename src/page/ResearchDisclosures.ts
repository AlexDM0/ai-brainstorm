/** Which "Full research" User opened or closed in one view, so that a view that is rendered again shows it the same way. */
export class ResearchDisclosures {
  private readonly openness = new Map<string, boolean>();

  isOpen(researchId: string, isOpenAtFirst: boolean): boolean {
    return this.openness.get(researchId) ?? isOpenAtFirst;
  }

  setOpen(researchId: string, isOpen: boolean): void {
    this.openness.set(researchId, isOpen);
  }

  forget(): void {
    this.openness.clear();
  }
}
