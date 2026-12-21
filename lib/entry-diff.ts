import type { EditableEntryValues, EntryChanges, EntryField } from "@/lib/types";

const editableFields: EntryField[] = ["date", "activity", "output", "obstacles", "category"];

export function buildEntryDiff(
  before: EditableEntryValues,
  after: EditableEntryValues,
): { changedFields: EntryField[]; changes: EntryChanges } {
  const changedFields: EntryField[] = [];
  const changes: EntryChanges = {};

  editableFields.forEach((field) => {
    const from = before[field].trim();
    const to = after[field].trim();
    if (from === to) return;

    changedFields.push(field);
    changes[field] = { from, to };
  });

  return { changedFields, changes };
}
