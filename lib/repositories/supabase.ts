import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EntryChanges,
  EntryField,
  EntryRevision,
  initialColumns,
  initialProfile,
  LogColumn,
  LogEntry,
  Profile,
} from "@/lib/types";
import { LogbookRepository } from "@/lib/repositories/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isEntryField(value: unknown): value is EntryField {
  return value === "date" || value === "activity" || value === "output" || value === "obstacles" || value === "category";
}

function parseEntryFields(value: unknown): EntryField[] {
  if (!Array.isArray(value) || !value.length || !value.every(isEntryField)) {
    throw new Error("Daftar field revisi dari Supabase tidak valid.");
  }
  return value;
}

function parseEntryChanges(value: unknown): EntryChanges {
  if (!isRecord(value)) throw new Error("Data perubahan dari Supabase tidak valid.");
  const changes: EntryChanges = {};
  for (const [field, change] of Object.entries(value)) {
    if (!isEntryField(field) || !isRecord(change) || typeof change.from !== "string" || typeof change.to !== "string") {
      throw new Error("Isi perubahan field dari Supabase tidak valid.");
    }
    changes[field] = { from: change.from, to: change.to };
  }
  return changes;
}

function isColumns(value: unknown): value is LogColumn[] {
  return Array.isArray(value) && value.every((item) =>
    isRecord(item)
    && ["number", "date", "activity", "output", "category"].includes(String(item.key))
    && typeof item.label === "string"
    && typeof item.visible === "boolean",
  );
}

export class SupabaseRepository implements LogbookRepository {
  constructor(
    private readonly client: SupabaseClient,
    private readonly userId: string,
  ) {}

  async getEntries(): Promise<LogEntry[]> {
    const { data, error } = await this.client
      .from("logbook_entries")
      .select("id, entry_date, week_number, activity, output, obstacles, category, created_at, updated_at")
      .eq("user_id", this.userId)
      .order("entry_date", { ascending: false });
    if (error) throw new Error(`Gagal memuat catatan cloud: ${error.message}`);

    return (data ?? []).map((row) => ({
      id: row.id,
      date: row.entry_date,
      weekNumber: row.week_number,
      activity: row.activity,
      output: row.output,
      obstacles: row.obstacles,
      category: row.category,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async upsertEntry(entry: LogEntry, weekNumber: number) {
    const { error } = await this.client.from("logbook_entries").upsert({
      id: entry.id,
      user_id: this.userId,
      entry_date: entry.date,
      week_number: weekNumber,
      activity: entry.activity,
      output: entry.output,
      obstacles: entry.obstacles,
      category: entry.category,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt ?? entry.createdAt,
    }, { onConflict: "id" });
    if (error) throw new Error(`Gagal menyimpan catatan ke cloud: ${error.message}`);
  }

  async updateEntryWithRevision(entry: LogEntry, weekNumber: number): Promise<EntryRevision | null> {
    const { data, error } = await this.client.rpc("update_logbook_entry_with_revision", {
      p_entry_id: entry.id,
      p_entry_date: entry.date,
      p_week_number: weekNumber,
      p_activity: entry.activity,
      p_output: entry.output,
      p_obstacles: entry.obstacles,
      p_category: entry.category,
    });
    if (error) throw new Error(`Gagal memperbarui catatan cloud: ${error.message}`);
    const result: unknown = data;
    if (!isRecord(result) || typeof result.changed !== "boolean") {
      throw new Error("Respons pembaruan catatan dari Supabase tidak valid.");
    }
    if (!result.changed) return null;
    if (
      typeof result.revision_id !== "string"
      || typeof result.changed_at !== "string"
      || !Array.isArray(result.changed_fields)
    ) {
      throw new Error("Respons riwayat revisi dari Supabase tidak valid.");
    }
    return {
      id: result.revision_id,
      entryId: entry.id,
      changedAt: result.changed_at,
      changedFields: parseEntryFields(result.changed_fields),
      changes: parseEntryChanges(result.changes),
    };
  }

  async deleteEntry(entryId: string) {
    const { error } = await this.client
      .from("logbook_entries")
      .delete()
      .eq("id", entryId)
      .eq("user_id", this.userId);
    if (error) throw new Error(`Gagal menghapus catatan cloud: ${error.message}`);
  }

  async getRevisions(): Promise<EntryRevision[]> {
    const { data, error } = await this.client
      .from("logbook_entry_revisions")
      .select("id, entry_id, changed_fields, changes, changed_at")
      .eq("user_id", this.userId)
      .order("changed_at", { ascending: false });
    if (error) throw new Error(`Gagal memuat riwayat revisi: ${error.message}`);

    return (data ?? []).map((row) => ({
      id: row.id,
      entryId: row.entry_id,
      changedFields: parseEntryFields(row.changed_fields),
      changes: parseEntryChanges(row.changes),
      changedAt: row.changed_at,
    }));
  }

  async upsertRevision(revision: EntryRevision) {
    const { error } = await this.client.from("logbook_entry_revisions").upsert({
      id: revision.id,
      entry_id: revision.entryId,
      user_id: this.userId,
      changed_fields: revision.changedFields,
      changes: revision.changes,
      changed_at: revision.changedAt,
    }, { onConflict: "id" });
    if (error) throw new Error(`Gagal mengunggah riwayat revisi: ${error.message}`);
  }

  async getProfile(): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .select("full_name, nim, program_studi, company_name, field_supervisor, academic_supervisor, start_date, end_date")
      .eq("id", this.userId)
      .maybeSingle();
    if (error) throw new Error(`Gagal memuat profil cloud: ${error.message}`);
    if (!data) return initialProfile;
    return {
      name: data.full_name ?? "",
      nim: data.nim ?? "",
      program: data.program_studi ?? "",
      company: data.company_name ?? "",
      fieldSupervisor: data.field_supervisor ?? "",
      academicSupervisor: data.academic_supervisor ?? "",
      startDate: data.start_date ?? "",
      endDate: data.end_date ?? "",
    };
  }

  async upsertProfile(profile: Profile) {
    const { error } = await this.client.from("profiles").upsert({
      id: this.userId,
      full_name: profile.name,
      nim: profile.nim,
      program_studi: profile.program,
      company_name: profile.company,
      field_supervisor: profile.fieldSupervisor,
      academic_supervisor: profile.academicSupervisor,
      start_date: profile.startDate || null,
      end_date: profile.endDate || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (error) throw new Error(`Gagal menyimpan profil ke cloud: ${error.message}`);
  }

  async getColumns(): Promise<LogColumn[]> {
    const { data, error } = await this.client
      .from("templates")
      .select("columns_config")
      .eq("id", this.userId)
      .maybeSingle();
    if (error) throw new Error(`Gagal memuat pengaturan template: ${error.message}`);
    if (!data) return initialColumns;
    if (!isColumns(data.columns_config)) {
      throw new Error("Konfigurasi kolom cloud memiliki format yang tidak valid.");
    }
    return data.columns_config;
  }

  async upsertColumns(columns: LogColumn[]) {
    const { error } = await this.client.from("templates").upsert({
      id: this.userId,
      user_id: this.userId,
      name: "Pengaturan kolom LogKP",
      columns_config: columns,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (error) throw new Error(`Gagal menyimpan pengaturan template: ${error.message}`);
  }
}
