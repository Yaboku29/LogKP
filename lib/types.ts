export type LogEntry = {
  id: string;
  date: string;
  activity: string;
  output: string;
  obstacles: string;
  category: string;
  createdAt: string;
  updatedAt?: string;
  weekNumber?: number;
};

export type EntryField = "date" | "activity" | "output" | "obstacles" | "category";
export type EditableEntryValues = Pick<LogEntry, EntryField>;
export type EntryFieldChange = { from: string; to: string };
export type EntryChanges = Partial<Record<EntryField, EntryFieldChange>>;

export type EntryRevision = {
  id: string;
  entryId: string;
  changedFields: EntryField[];
  changes: EntryChanges;
  changedAt: string;
};

export type Profile = {
  name: string;
  nim: string;
  program: string;
  company: string;
  fieldSupervisor: string;
  academicSupervisor: string;
  startDate: string;
  endDate: string;
};

export type LogColumn = {
  key: "number" | "date" | "activity" | "output" | "category";
  label: string;
  visible: boolean;
};

export const initialProfile: Profile = {
  name: "",
  nim: "",
  program: "",
  company: "",
  fieldSupervisor: "",
  academicSupervisor: "",
  startDate: "",
  endDate: "",
};

export const initialColumns: LogColumn[] = [
  { key: "number", label: "No.", visible: true },
  { key: "date", label: "Tanggal", visible: true },
  { key: "activity", label: "Kegiatan", visible: true },
  { key: "output", label: "Output", visible: true },
  { key: "category", label: "Kategori", visible: false },
];
