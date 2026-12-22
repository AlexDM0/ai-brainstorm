const MINIMUM_FIELD_CHARACTERS = 4;

interface RenameFieldOptions {
  onCommit(label: string): void;
  onCancel(): void;
}

/** Replaces the label in a balloon with a field; Enter commits, Escape or leaving the field for another part of the page cancels. */
export function openRenameField(balloon: HTMLElement, { onCommit, onCancel }: RenameFieldOptions): boolean {
  const label = balloon.querySelector('.balloon-label');

  if (!label) return false;
  const field = document.createElement('input');
  let isFinished = false;

  const fitToText = () => {
    field.size = Math.max(field.value.length, MINIMUM_FIELD_CHARACTERS);
  };

  const finish = (commits: boolean) => {
    if (isFinished) return;
    isFinished = true;
    balloon.classList.remove('renaming');
    const text = field.value.trim();

    if (commits && text) onCommit(text);
    else onCancel();
  };

  field.className = 'rename-input';
  field.value = label.textContent ?? '';
  fitToText();
  field.addEventListener('input', fitToText);
  field.addEventListener('keydown', (event) => {
    event.stopPropagation();

    if (event.key === 'Enter') finish(true);

    if (event.key === 'Escape') finish(false);
  });
  field.addEventListener('blur', () => {
    // When User goes to another window, the field stays the active one of this page.
    if (document.activeElement !== field) finish(false);
  });
  field.addEventListener('pointerdown', (event) => event.stopPropagation());
  label.replaceWith(field);
  balloon.classList.add('renaming');
  field.focus();
  field.select();

  return true;
}
