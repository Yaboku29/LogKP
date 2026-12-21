import type { EntryRevision, LogColumn, LogEntry, Profile } from "@/lib/types";

export type LocalDraftSnapshot = {
  entries: LogEntry[];
  revisions: EntryRevision[];
  profile: Profile;
  columns: LogColumn[];
};

export interface LogbookRepository {
  getEntries(): Promise<LogEntry[]>;
  upsertEntry(entry: LogEntry, weekNumber: number): Promise<void>;
  updateEntryWithRevision(entry: LogEntry, weekNumber: number): Promise<EntryRevision | null>;
  deleteEntry(entryId: string): Promise<void>;
  getRevisions(): Promise<EntryRevision[]>;
  upsertRevision(revision: EntryRevision): Promise<void>;
  getProfile(): Promise<Profile>;
  upsertProfile(profile: Profile): Promise<void>;
  getColumns(): Promise<LogColumn[]>;
  upsertColumns(columns: LogColumn[]): Promise<void>;
}
