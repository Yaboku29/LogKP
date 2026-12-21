import { buildEntryDiff } from "@/lib/entry-diff";
import { EntryRevision, initialColumns, initialProfile, LogColumn, LogEntry, Profile } from "@/lib/types";
import type { LocalDraftSnapshot, LogbookRepository } from "@/lib/repositories/types";

const entriesKey = "logkp.entries.v1";
const revisionsKey = "logkp.revisions.v1";
const logbookDataKey = "logkp.data.v1";
const profileKey = "logkp.profile.v1";
const columnsKey = "logkp.columns.v1";

type LocalBundle = { entries: LogEntry[]; revisions: EntryRevision[] };
const demoEntryIds = new Set(["sample-1", "sample-2", "sample-3"]);

export class LocalStorageRepository implements LogbookRepository {
  async getEntries() {
    return this.readBundle().entries;
  }

  async upsertEntry(entry: LogEntry, weekNumber: number) {
    const bundle = this.readBundle();
    const savedEntry = { ...entry, weekNumber };
    const existingIndex = bundle.entries.findIndex((item) => item.id === entry.id);
    if (existingIndex < 0) bundle.entries.push(savedEntry);
    else bundle.entries[existingIndex] = savedEntry;
    this.writeBundle(bundle);
  }

  async updateEntryWithRevision(entry: LogEntry, weekNumber: number) {
    const bundle = this.readBundle();
    const currentEntry = bundle.entries.find((item) => item.id === entry.id);
    if (!currentEntry) throw new Error("Catatan lokal tidak ditemukan.");

    const diff = buildEntryDiff(currentEntry, entry);
    if (!diff.changedFields.length) return null;

    const changedAt = new Date().toISOString();
    const updatedEntry = { ...entry, weekNumber, updatedAt: changedAt };
    const revision: EntryRevision = {
      id: crypto.randomUUID(),
      entryId: entry.id,
      changedFields: diff.changedFields,
      changes: diff.changes,
      changedAt,
    };
    bundle.entries = bundle.entries.map((item) => item.id === entry.id ? updatedEntry : item);
    bundle.revisions.push(revision);
    this.writeBundle(bundle);
    return revision;
  }

  async deleteEntry(entryId: string) {
    const bundle = this.readBundle();
    bundle.entries = bundle.entries.filter((entry) => entry.id !== entryId);
    bundle.revisions = bundle.revisions.filter((revision) => revision.entryId !== entryId);
    this.writeBundle(bundle);
  }

  async getRevisions() {
    return this.readBundle().revisions;
  }

  async upsertRevision(revision: EntryRevision) {
    const bundle = this.readBundle();
    const index = bundle.revisions.findIndex((item) => item.id === revision.id);
    if (index < 0) bundle.revisions.push(revision);
    else bundle.revisions[index] = revision;
    this.writeBundle(bundle);
  }

  async getProfile() {
    const saved = localStorage.getItem(profileKey);
    return saved ? { ...initialProfile, ...JSON.parse(saved) as Profile } : initialProfile;
  }

  async upsertProfile(profile: Profile) {
    localStorage.setItem(profileKey, JSON.stringify(profile));
  }

  async getColumns() {
    const saved = localStorage.getItem(columnsKey);
    return saved ? JSON.parse(saved) as LogColumn[] : initialColumns;
  }

  async upsertColumns(columns: LogColumn[]) {
    localStorage.setItem(columnsKey, JSON.stringify(columns));
  }

  async getDraftSnapshot(): Promise<LocalDraftSnapshot | null> {
    const bundle = this.readBundle();
    const entries = bundle.entries;
    const entryIds = new Set(entries.map((entry) => entry.id));
    const revisions = bundle.revisions.filter((revision) => entryIds.has(revision.entryId));
    const profile = await this.getProfile();
    const columns = await this.getColumns();
    const hasProfile = Object.values(profile).some((value) => value.trim().length > 0);
    const hasTemplate = JSON.stringify(columns) !== JSON.stringify(initialColumns);

    if (!entries.length && !revisions.length && !hasProfile && !hasTemplate) return null;
    return { entries, revisions, profile, columns };
  }

  private readBundle(): LocalBundle {
    const savedBundle = localStorage.getItem(logbookDataKey);
    if (savedBundle) {
      const parsed = JSON.parse(savedBundle) as Partial<LocalBundle>;
      const entries = Array.isArray(parsed.entries) ? parsed.entries : this.readLegacyEntries();
      return {
        entries: entries.filter((entry) => !demoEntryIds.has(entry.id)),
        revisions: (Array.isArray(parsed.revisions) ? parsed.revisions : this.readLegacyRevisions())
          .filter((revision) => !demoEntryIds.has(revision.entryId)),
      };
    }
    return {
      entries: this.readLegacyEntries(),
      revisions: this.readLegacyRevisions().filter((revision) => !demoEntryIds.has(revision.entryId)),
    };
  }

  private readLegacyEntries() {
    const saved = localStorage.getItem(entriesKey);
    const entries = saved ? JSON.parse(saved) as LogEntry[] : [];
    return entries.filter((entry) => !demoEntryIds.has(entry.id));
  }

  private readLegacyRevisions() {
    const saved = localStorage.getItem(revisionsKey);
    return saved ? JSON.parse(saved) as EntryRevision[] : [];
  }

  private writeBundle(bundle: LocalBundle) {
    localStorage.setItem(logbookDataKey, JSON.stringify(bundle));
  }
}
