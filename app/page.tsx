"use client";

import {
  ArrowDownToLine,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  Filter,
  History,
  Menu,
  Pencil,
  MoreHorizontal,
  Moon,
  Plus,
  Search,
  SlidersHorizontal,
  Printer,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { buildEntryDiff } from "@/lib/entry-diff";
import { LocalStorageRepository } from "@/lib/repositories/local-storage";
import { LocalDraftSnapshot } from "@/lib/repositories/types";
import { SupabaseRepository } from "@/lib/repositories/supabase";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { handleInvalidSession, INVALID_SESSION_MESSAGE, isInvalidSessionError } from "@/lib/supabase/session";
import { EditableEntryValues, EntryField, EntryRevision, initialColumns, initialProfile, LogColumn, LogEntry, Profile } from "@/lib/types";
import type { User } from "@supabase/supabase-js";

const logbookDataKey = "logkp.data.v1";
const profileKey = "logkp.profile.v1";
const columnsKey = "logkp.columns.v1";

const categories = ["Coding", "Meeting", "Riset", "Dokumentasi", "Lainnya"];
const revisionFieldLabels: Record<EntryField, string> = {
  date: "Tanggal",
  activity: "Kegiatan",
  output: "Output",
  obstacles: "Kendala / solusi",
  category: "Kategori",
};

const localRepository = new LocalStorageRepository();

const formatDate = (date: string, options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", options ?? { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${date}T00:00:00`),
  );

const formatRevisionTimestamp = (date: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));

const formatRevisionValue = (field: EntryField, value: string) =>
  field === "date" && value ? formatDate(value) : value || "(kosong)";

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function getWeekNumber(date: string, startDate: string, firstEntryDate: string) {
  const anchor = startDate || firstEntryDate || date;
  const start = new Date(`${anchor}T00:00:00`);
  const current = new Date(`${date}T00:00:00`);
  const diff = Math.floor((current.getTime() - start.getTime()) / 86400000);
  return Math.max(1, Math.floor(diff / 7) + 1);
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "KP";
}

export default function Home() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [revisions, setRevisions] = useState<EntryRevision[]>([]);
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [columns, setColumns] = useState<LogColumn[]>(initialColumns);
  const [hydrated, setHydrated] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Semua kategori");
  const [dialog, setDialog] = useState<"entry" | "edit" | "profile" | "template" | "revisions" | "auth" | null>(null);
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [revisionEntryId, setRevisionEntryId] = useState<string | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [supabaseClient, setSupabaseClient] = useState<ReturnType<typeof createBrowserSupabaseClient>>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudMode, setCloudMode] = useState(false);
  const [cloudOwnerId, setCloudOwnerId] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState("");
  const [localDraft, setLocalDraft] = useState<LocalDraftSnapshot | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authBusy, setAuthBusy] = useState(false);
  const [draftUploading, setDraftUploading] = useState(false);
  const isCloudSynced = Boolean(authUser && cloudOwnerId === authUser.id);
  const syncLabel = isCloudSynced ? "CLOUD_SYNC" : authUser ? (cloudError ? "CLOUD_ERROR" : "SYNCING") : "LOCAL_ONLY";

  const invalidateSession = useCallback(async (client: NonNullable<ReturnType<typeof createBrowserSupabaseClient>>) => {
    await handleInvalidSession(client);
    setAuthUser(null);
    setCloudOwnerId(null);
    setCloudMode(false);
    setCloudError("");
    setLocalDraft(null);
    setAuthMode("login");
    setDialog("auth");
    setAuthReady(true);
    setNotice(INVALID_SESSION_MESSAGE);
  }, []);

  const recoverInvalidSession = useCallback(async (
    error: unknown,
    client: NonNullable<ReturnType<typeof createBrowserSupabaseClient>> | null = supabaseClient,
  ) => {
    if (!isInvalidSessionError(error)) return false;
    if (client) await invalidateSession(client);
    return true;
  }, [invalidateSession, supabaseClient]);

  useEffect(() => {
    let active = true;
    try {
      setDarkMode(localStorage.getItem("logkp.theme") === "dark");
    } catch (error) {
      console.error("Gagal membaca tema LogKP dari penyimpanan lokal.", error);
    }

    void Promise.all([
      localRepository.getEntries(),
      localRepository.getRevisions(),
      localRepository.getProfile(),
      localRepository.getColumns(),
    ]).then(([localEntries, localRevisions, localProfile, localColumns]) => {
      if (!active) return;
      setEntries(localEntries);
      setRevisions(localRevisions);
      setProfile(localProfile);
      setColumns(localColumns);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error("Gagal membaca data LogKP dari penyimpanan lokal.", error);
      setEntries([]);
      setRevisions([]);
      setProfile(initialProfile);
      setColumns(initialColumns);
    }).finally(() => {
      if (active) setHydrated(true);
    });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hydrated || cloudMode) return;
    localStorage.setItem(logbookDataKey, JSON.stringify({ entries, revisions }));
  }, [entries, revisions, hydrated, cloudMode]);

  useEffect(() => {
    if (!hydrated || cloudMode) return;
    localStorage.setItem(profileKey, JSON.stringify(profile));
  }, [profile, hydrated, cloudMode]);

  useEffect(() => {
    if (!hydrated || cloudMode) return;
    localStorage.setItem(columnsKey, JSON.stringify(columns));
  }, [columns, hydrated, cloudMode]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("logkp.theme", darkMode ? "dark" : "light");
  }, [darkMode, hydrated]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Gagal mendaftarkan service worker LogKP.", error);
    });
  }, []);

  useEffect(() => {
    const client = createBrowserSupabaseClient();
    setSupabaseClient(client);
    if (!client) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
      setCloudError("");
    });
    void (async () => {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (!active) return;
      if (sessionError) {
        console.error("Gagal membaca sesi Supabase.", sessionError);
        await invalidateSession(client);
        return;
      }

      if (!sessionData.session) {
        setAuthUser(null);
        setAuthReady(true);
        return;
      }

      const { data: userData, error: userError } = await client.auth.getUser();
      if (!active) return;
      if (userError || !userData.user) {
        if (userError) console.error("Sesi Supabase tidak dapat divalidasi.", userError);
        await invalidateSession(client);
        return;
      }

      setAuthUser(userData.user);
      setAuthReady(true);
    })().catch(async (error: unknown) => {
      if (!active) return;
      console.error("Gagal memeriksa sesi Supabase.", error);
      setCloudError(error instanceof Error ? error.message : "Sesi cloud tidak dapat diperiksa.");
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [invalidateSession]);

  const authUserId = authUser?.id ?? null;

  useEffect(() => {
    if (!hydrated || !authReady) return;
    let active = true;

    if (!authUserId || !supabaseClient) {
      setCloudOwnerId(null);
      setLocalDraft(null);
      void Promise.all([
        localRepository.getEntries(),
        localRepository.getRevisions(),
        localRepository.getProfile(),
        localRepository.getColumns(),
      ]).then(([localEntries, localRevisions, localProfile, localColumns]) => {
        if (!active) return;
        setEntries(localEntries);
        setRevisions(localRevisions);
        setProfile(localProfile);
        setColumns(localColumns);
        setCloudMode(false);
      }).catch((error: unknown) => {
        if (!active) return;
        console.error("Gagal memulihkan data lokal LogKP.", error);
        setNotice("Data lokal tidak dapat dimuat. Periksa penyimpanan browser.");
        setCloudMode(false);
      });
      return () => { active = false; };
    }

    setCloudMode(true);
    setCloudOwnerId(null);
    setCloudError("");
    const repository = new SupabaseRepository(supabaseClient);
    void (async () => {
      const draft = await localRepository.getDraftSnapshot();
      const [cloudEntries, cloudRevisions, cloudProfile, cloudColumns] = await Promise.all([
        repository.getEntries(),
        repository.getRevisions(),
        repository.getProfile(),
        repository.getColumns(),
      ]);
      if (!active) return;
      setLocalDraft(draft);
      setEntries(cloudEntries);
      setRevisions(cloudRevisions);
      setProfile(cloudProfile);
      setColumns(cloudColumns);
      setCloudOwnerId(authUserId);
    })().catch(async (error: unknown) => {
      if (!active) return;
      console.error("Gagal menyinkronkan data LogKP dari Supabase.", error);
      if (await recoverInvalidSession(error, supabaseClient)) return;
      setCloudError(error instanceof Error ? error.message : "Data cloud tidak dapat dimuat.");
      setNotice("Sinkronisasi gagal. Data lokal tetap tersedia; periksa koneksi atau konfigurasi Supabase.");
    });

    return () => { active = false; };
  }, [authReady, authUserId, hydrated, recoverInvalidSession, supabaseClient]);

  useEffect(() => {
    if (!isCloudSynced || !authUserId || !supabaseClient) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void new SupabaseRepository(supabaseClient).upsertColumns(columns).catch(async (error: unknown) => {
        if (!active) return;
        console.error("Gagal menyimpan konfigurasi template di Supabase.", error);
        if (await recoverInvalidSession(error, supabaseClient)) return;
        setNotice(error instanceof Error ? error.message : "Gagal menyimpan konfigurasi template ke cloud.");
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [authUserId, columns, isCloudSynced, recoverInvalidSession, supabaseClient]);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return [...entries]
      .filter((entry) => categoryFilter === "Semua kategori" || entry.category === categoryFilter)
      .filter((entry) => !query || [entry.activity, entry.output, entry.obstacles, entry.category].some((value) => value.toLocaleLowerCase("id").includes(query)))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, search, categoryFilter]);

  const groupedEntries = useMemo(() => {
    const groups = new Map<number, LogEntry[]>();
    const firstDate = [...entries].sort((a, b) => a.date.localeCompare(b.date))[0]?.date ?? "";
    filteredEntries.forEach((entry) => {
      const week = getWeekNumber(entry.date, profile.startDate, firstDate);
      groups.set(week, [...(groups.get(week) ?? []), entry]);
    });
    return [...groups.entries()].sort(([a], [b]) => b - a);
  }, [entries, filteredEntries, profile.startDate]);

  const weekCount = entries.length ? Math.max(...entries.map((entry) => getWeekNumber(entry.date, profile.startDate, [...entries].sort((a, b) => a.date.localeCompare(b.date))[0].date))) : 0;
  const activeDays = new Set(entries.map((entry) => entry.date)).size;
  const visibleColumns = columns.filter((column) => column.visible);
  const revisionCounts = useMemo(() => revisions.reduce<Record<string, number>>((counts, revision) => {
    counts[revision.entryId] = (counts[revision.entryId] ?? 0) + 1;
    return counts;
  }, {}), [revisions]);
  const selectedRevisions = useMemo(
    () => revisions.filter((revision) => revision.entryId === revisionEntryId).sort((a, b) => b.changedAt.localeCompare(a.changedAt)),
    [revisions, revisionEntryId],
  );
  const revisionEntry = revisionEntryId ? entries.find((entry) => entry.id === revisionEntryId) : undefined;

  function getActiveRepository() {
    if (!authUser) return localRepository;
    if (!supabaseClient || !isCloudSynced) {
      throw new Error("Akun sedang disinkronkan. Tunggu hingga status CLOUD_SYNC sebelum menyimpan.");
    }
    return new SupabaseRepository(supabaseClient);
  }

  function getEntryWeek(date: string, entryList: LogEntry[] = entries, currentProfile: Profile = profile) {
    const firstDate = [...entryList].sort((a, b) => a.date.localeCompare(b.date))[0]?.date ?? date;
    return getWeekNumber(date, currentProfile.startDate, firstDate);
  }

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const createdAt = new Date().toISOString();
    const entry: LogEntry = {
      id: crypto.randomUUID(),
      date: String(formData.get("date")).trim(),
      activity: String(formData.get("activity")).trim(),
      output: String(formData.get("output")).trim(),
      obstacles: String(formData.get("obstacles")).trim(),
      category: String(formData.get("category")).trim(),
      createdAt,
      updatedAt: createdAt,
    };
    if (!entry.activity || !entry.output) return;
    const weekNumber = getEntryWeek(entry.date);
    try {
      await getActiveRepository().upsertEntry(entry, weekNumber);
    } catch (error) {
      if (await recoverInvalidSession(error)) return;
      console.error("Gagal menyimpan catatan LogKP.", error);
      setNotice(error instanceof Error ? error.message : "Catatan gagal disimpan.");
      return;
    }
    setEntries((current) => [...current, entry]);
    setDialog(null);
    setNotice(authUser ? "Catatan tersimpan dan tersinkron ke cloud." : "Catatan berhasil disimpan.");
  }

  async function editEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingEntry) return;

    const formData = new FormData(event.currentTarget);
    const values: EditableEntryValues = {
      date: String(formData.get("date")).trim(),
      activity: String(formData.get("activity")).trim(),
      output: String(formData.get("output")).trim(),
      obstacles: String(formData.get("obstacles")).trim(),
      category: String(formData.get("category")).trim(),
    };
    if (!values.activity || !values.output) return;

    const diff = buildEntryDiff(editingEntry, values);
    if (diff.changedFields.length === 0) {
      setDialog(null);
      setEditingEntry(null);
      setNotice("Tidak ada perubahan untuk disimpan.");
      return;
    }

    const updatedWeekEntries = entries
      .filter((entry) => entry.id !== editingEntry.id)
      .concat({ ...editingEntry, ...values });
    const weekNumber = getEntryWeek(values.date, updatedWeekEntries);
    const changedAt = new Date().toISOString();
    let revision: EntryRevision | null;
    try {
      revision = await getActiveRepository().updateEntryWithRevision(
        { ...editingEntry, ...values, updatedAt: changedAt },
        weekNumber,
      );
    } catch (error) {
      if (await recoverInvalidSession(error)) return;
      console.error("Gagal memperbarui catatan LogKP.", error);
      setNotice(error instanceof Error ? error.message : "Perubahan catatan gagal disimpan.");
      return;
    }
    if (!revision) {
      setDialog(null);
      setEditingEntry(null);
      setNotice("Catatan sudah sesuai; tidak ada revisi baru.");
      return;
    }
    const updatedEntry: LogEntry = {
      ...editingEntry,
      ...values,
      weekNumber,
      updatedAt: revision.changedAt,
    };
    setEntries((current) => current.map((entry) => entry.id === editingEntry.id ? updatedEntry : entry));
    setRevisions((current) => [...current, revision]);
    setDialog(null);
    setEditingEntry(null);
    setNotice(authUser ? "Catatan dan riwayat revisi tersimpan di cloud." : "Catatan diperbarui dan revisi dicatat.");
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const updatedProfile: Profile = {
      name: String(formData.get("name")).trim(),
      nim: String(formData.get("nim")).trim(),
      program: String(formData.get("program")).trim(),
      company: String(formData.get("company")).trim(),
      fieldSupervisor: String(formData.get("fieldSupervisor")).trim(),
      academicSupervisor: String(formData.get("academicSupervisor")).trim(),
      startDate: String(formData.get("startDate")),
      endDate: String(formData.get("endDate")),
    };
    try {
      await getActiveRepository().upsertProfile(updatedProfile);
    } catch (error) {
      if (await recoverInvalidSession(error)) return;
      console.error("Gagal menyimpan profil LogKP.", error);
      setNotice(error instanceof Error ? error.message : "Profil gagal disimpan.");
      return;
    }
    setProfile(updatedProfile);
    setDialog(null);
    setNotice(authUser ? "Profil KP tersimpan di cloud." : "Profil KP berhasil diperbarui.");
  }

  async function deleteEntry(entryId: string) {
    try {
      await getActiveRepository().deleteEntry(entryId);
      setEntries((current) => current.filter((entry) => entry.id !== entryId));
      setRevisions((current) => current.filter((revision) => revision.entryId !== entryId));
      setNotice(authUser ? "Catatan dihapus dari akun cloud." : "Catatan dihapus.");
    } catch (error) {
      if (await recoverInvalidSession(error)) return;
      console.error("Gagal menghapus catatan LogKP.", error);
      setNotice(error instanceof Error ? error.message : "Catatan gagal dihapus.");
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabaseClient) {
      setNotice("Supabase belum dikonfigurasi. Isi URL dan anon key untuk mengaktifkan login.");
      return;
    }
    setAuthBusy(true);
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email")).trim();
    const password = String(formData.get("password"));
    try {
      if (authMode === "register") {
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setDialog(null);
          setNotice("Pendaftaran diterima. Periksa email untuk konfirmasi akun.");
          return;
        }
      } else {
        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      setDialog(null);
      setNotice("Login berhasil. Memuat data cloud...");
    } catch (error) {
      console.error("Autentikasi Supabase gagal.", error);
      setNotice(error instanceof Error ? error.message : "Autentikasi gagal.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    if (!supabaseClient) return;
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;
      setNotice("Logout berhasil. Data lokal dipulihkan.");
    } catch (error) {
      if (await recoverInvalidSession(error)) return;
      console.error("Gagal logout dari Supabase.", error);
      setNotice(error instanceof Error ? `Logout gagal: ${error.message}` : "Logout gagal.");
    }
  }

  async function uploadLocalDraft() {
    if (!localDraft || !authUser || !supabaseClient || !isCloudSynced) return;
    setDraftUploading(true);
    const repository = new SupabaseRepository(supabaseClient);
    try {
      const cloudProfileBeforeUpload = await repository.getProfile();
      const sortedEntries = [...localDraft.entries].sort((a, b) => a.date.localeCompare(b.date));
      const firstDate = [...entries, ...sortedEntries].sort((a, b) => a.date.localeCompare(b.date))[0]?.date ?? "";
      for (const entry of localDraft.entries) {
        const weekNumber = getWeekNumber(entry.date, localDraft.profile.startDate, firstDate || entry.date);
        await repository.upsertEntry(entry, weekNumber);
      }
      for (const revision of localDraft.revisions) {
        await repository.upsertRevision(revision);
      }
      if (Object.values(localDraft.profile).some((value) => value.trim().length > 0)) {
        await repository.upsertProfile({
          name: localDraft.profile.name || cloudProfileBeforeUpload.name,
          nim: localDraft.profile.nim || cloudProfileBeforeUpload.nim,
          program: localDraft.profile.program || cloudProfileBeforeUpload.program,
          company: localDraft.profile.company || cloudProfileBeforeUpload.company,
          fieldSupervisor: localDraft.profile.fieldSupervisor || cloudProfileBeforeUpload.fieldSupervisor,
          academicSupervisor: localDraft.profile.academicSupervisor || cloudProfileBeforeUpload.academicSupervisor,
          startDate: localDraft.profile.startDate || cloudProfileBeforeUpload.startDate,
          endDate: localDraft.profile.endDate || cloudProfileBeforeUpload.endDate,
        });
      }
      if (JSON.stringify(localDraft.columns) !== JSON.stringify(initialColumns)) {
        await repository.upsertColumns(localDraft.columns);
      }
      const [cloudEntries, cloudRevisions, cloudProfile, cloudColumns] = await Promise.all([
        repository.getEntries(),
        repository.getRevisions(),
        repository.getProfile(),
        repository.getColumns(),
      ]);
      setEntries(cloudEntries);
      setRevisions(cloudRevisions);
      setProfile(cloudProfile);
      setColumns(cloudColumns);
      setLocalDraft(null);
      setNotice(`Draft lokal berhasil diunggah (${localDraft.entries.length} catatan).`);
    } catch (error) {
      if (await recoverInvalidSession(error, supabaseClient)) return;
      console.error("Gagal mengunggah draft lokal ke Supabase.", error);
      setNotice(error instanceof Error ? error.message : "Draft lokal gagal diunggah.");
    } finally {
      setDraftUploading(false);
    }
  }

  function exportExcel() {
    if (!entries.length) {
      setNotice("Belum ada catatan untuk diekspor.");
      return;
    }
    const rows = [...entries]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((entry, index) => {
        const values: Record<string, string | number> = {
          number: index + 1,
          date: formatDate(entry.date),
          activity: entry.activity,
          output: entry.output,
          category: entry.category,
        };
        return Object.fromEntries(visibleColumns.map((column) => [column.label, values[column.key]]));
      });
    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = visibleColumns.map((column) => ({ wch: column.key === "activity" || column.key === "output" ? 42 : 18 }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Logbook KP");
    XLSX.writeFile(workbook, `LogKP-${todayISO()}.xlsx`);
  }

  function shareTemplate() {
    const config = JSON.stringify({ version: 1, columns }, null, 2);
    void navigator.clipboard.writeText(config).then(() => setNotice("Konfigurasi template disalin sebagai JSON.")).catch((error: unknown) => {
      console.error("Gagal menyalin konfigurasi template.", error);
      setNotice("Gagal menyalin. Coba lagi atau gunakan browser yang mendukung clipboard.");
    });
  }

  function importTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const parsed = JSON.parse(String(formData.get("config"))) as { version?: number; columns?: LogColumn[] };
      if (parsed.version !== 1 || !Array.isArray(parsed.columns) || parsed.columns.some((column) => !["number", "date", "activity", "output", "category"].includes(column.key) || typeof column.label !== "string" || typeof column.visible !== "boolean")) {
        throw new Error("Format konfigurasi tidak sesuai.");
      }
      setColumns(parsed.columns);
      setDialog(null);
      setNotice("Template berhasil diimpor.");
    } catch (error) {
      console.error("Konfigurasi template tidak valid.", error);
      setNotice("JSON template tidak valid.");
    }
  }

  function updateColumn(index: number, patch: Partial<LogColumn>) {
    setColumns((current) => current.map((column, i) => i === index ? { ...column, ...patch } : column));
  }

  return (
    <main className={`app-shell ${darkMode ? "dark-theme" : ""}`}>
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><BookOpen size={19} strokeWidth={1.5} /></div>
          <span>Log<span className="brand-light">KP</span></span>
          <button className="icon-button mobile-close" onClick={() => setMobileMenu(false)} aria-label="Tutup menu"><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE / 01</div>
        <button className="workspace-switch">
          <div className="workspace-avatar">{initials(profile.name)}</div>
          <span className="workspace-copy"><strong>{profile.name || "Workspace KP"}</strong><small>{authUser?.email ?? "Guest / local"}</small></span>
          <ChevronDown size={15} className="muted" />
        </button>
        <div className="nav-section">
          <div className="workspace-label">NAVIGATION</div>
          <button className="nav-link active"><ClipboardList size={17} /> Dashboard</button>
          <button className="nav-link" onClick={() => setDialog("template")}><SlidersHorizontal size={17} /> Pengaturan template</button>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-promo">
            <div className="promo-topline"><span className="status-dot" /> {syncLabel}</div>
            <strong>LOGBOOK<br />SYSTEM</strong>
            <p>{authUser ? "SUPABASE / ACTIVE SESSION" : "LOCAL STORAGE / ACTIVE SESSION"}</p>
            <span>BUILD 01.26 · {authUser ? "ACCOUNT MODE" : "GUEST MODE"}</span>
          </div>
          <button className="nav-link help-link"><CircleHelp size={17} /> Pusat bantuan</button>
          <button className="profile-link" onClick={() => setDialog("profile")}>
            <div className="profile-avatar">{initials(profile.name)}</div>
            <span><strong>{profile.name || "Lengkapi profil"}</strong><small>{profile.nim || "Profil Kerja Praktik"}</small></span>
            <MoreHorizontal size={17} className="muted" />
          </button>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMobileMenu(true)} aria-label="Buka menu"><Menu size={19} /></button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>Dashboard</strong></div>
          <div className="topbar-actions">
            <span className="local-indicator" title={cloudError || undefined}><span className="status-dot" /> {syncLabel}</span>
            {authUser
              ? <button className="button button-secondary auth-action" onClick={() => void logout()}>Logout</button>
              : <button className="button button-secondary auth-action" onClick={() => { setAuthMode("login"); setDialog("auth"); }}>Login</button>}
            <button className="theme-toggle icon-button" onClick={() => setDarkMode((current) => !current)} aria-label={darkMode ? "Aktifkan tema terang" : "Aktifkan tema gelap"} title={darkMode ? "Mode terang" : "Mode gelap"}>{darkMode ? <Sun size={16} /> : <Moon size={16} />}<span>{darkMode ? "LIGHT" : "DARK"}</span></button>
            <button className="top-avatar" onClick={() => setDialog("profile")} aria-label="Buka profil">{initials(profile.name)}</button>
          </div>
        </header>

        <div className="content">
          <span className="content-crosshair crosshair-top" aria-hidden="true">+</span>
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> FIELD OPERATIONS / LOGBOOK</div>
              <h1>Dashboard</h1>
              <p className="page-description">Catat progres hari ini, lihat sejauh mana kamu sudah melangkah.</p>
            </div>
            <div className="heading-actions">
              <button className="button button-secondary" onClick={exportExcel} aria-label="Ekspor Excel" title="Ekspor Excel"><ArrowDownToLine size={16} /> <span>Ekspor</span></button>
            </div>
          </div>

          {isCloudSynced && localDraft && <div className="local-draft-banner">
            <div>
              <span className="modal-eyebrow">// LOCAL_DRAFT · {localDraft.entries.length} CATATAN</span>
              <strong>Draft lokal tersedia untuk akun ini.</strong>
              <p>Unggah entri, revisi, profil, dan konfigurasi lokal yang tersimpan di perangkat.</p>
            </div>
            <button className="button button-primary" onClick={() => void uploadLocalDraft()} disabled={draftUploading}>
              <ArrowDownToLine size={15} /> {draftUploading ? "Mengunggah..." : "Upload draft lokal"}
            </button>
          </div>}

          <div className="stats-grid">
            <article className="stat-card">
              <div className="stat-top"><span className="stat-index">[01]</span><span className="stat-label">Total catatan</span></div>
              <div className="stat-value">{entries.length}<span className="stat-unit">entri</span></div>
              <div className="stat-foot">LOGBOOK // ALL RECORDS</div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-index">[02]</span><span className="stat-label">Minggu berjalan</span></div>
              <div className="stat-value">{String(weekCount).padStart(2, "0")}<span className="stat-unit">minggu</span></div>
              <div className="stat-foot">DARI LOG PERTAMA</div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-index">[03]</span><span className="stat-label">Hari aktif</span></div>
              <div className="stat-value">{String(activeDays).padStart(2, "0")}<span className="stat-unit">hari</span></div>
              <div className="stat-foot">TANGGAL DENGAN LOG</div>
            </article>
            <article className={`stat-card internship-card ${profile.company ? "" : "is-unconfigured"}`}>
              <div className="stat-top"><span className="stat-index">[04]</span><span className="stat-label">Tempat KP</span></div>
              <div className="company-value">{profile.company || "Belum diatur"}</div>
              <button className="inline-link" onClick={() => setDialog("profile")}>{profile.startDate && profile.endDate ? `${formatDate(profile.startDate, { month: "short", year: "numeric" })} – ${formatDate(profile.endDate, { month: "short", year: "numeric" })}` : "Lengkapi profil KP"} <ChevronRight size={13} /></button>
            </article>
          </div>

          <section className="logbook-section">
            <div className="section-heading">
              <div><h2>Logbook harian</h2><p>Semua aktivitasmu, tersusun berdasarkan minggu.</p></div>
              <div className="section-actions">
                <span className="panel-code">// LOG_ID : KP-001</span>
                <button className="button button-primary add-entry-button" onClick={() => setDialog("entry")} aria-label="Tambah catatan"><Plus size={15} /> <span>Tambah</span></button>
                <button className="button button-secondary print-button" onClick={() => window.print()} aria-label="Cetak logbook" title="Cetak logbook"><Printer size={15} /> <span>Print</span></button>
              </div>
            </div>
            <div className="hazard-divider" aria-hidden="true" />
            <div className="toolbar">
              <label className="search-field"><Search size={16} /><input aria-label="Cari entri logbook" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kegiatan atau output..." /></label>
              <label className="filter-field"><Filter size={15} /><select aria-label="Filter kategori" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option>Semua kategori</option>{categories.map((category) => <option key={category}>{category}</option>)}</select><ChevronDown size={14} /></label>
            </div>

            <div className="print-heading">
              <h2>Logbook Kerja Praktik</h2>
              <p>{profile.name} {profile.nim ? `· ${profile.nim}` : ""}{profile.company ? ` · ${profile.company}` : ""}</p>
            </div>

            {groupedEntries.length ? groupedEntries.map(([week, weekEntries]) => (
              <div className="week-group" key={week}>
                <div className="week-heading">
                  <div className="week-badge">WK-{String(week).padStart(2, "0")}</div>
                  <div className="week-title"><strong>Minggu {week}</strong><span>{formatDate(weekEntries[weekEntries.length - 1].date, { day: "numeric", month: "short" })} – {formatDate(weekEntries[0].date, { day: "numeric", month: "short", year: "numeric" })}</span></div>
                  <span className="entry-count">{weekEntries.length} catatan</span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr>{visibleColumns.map((column) => <th key={column.key}>{column.label}</th>)}<th className="action-column"></th></tr></thead>
                    <tbody>{weekEntries.map((entry, index) => <tr key={entry.id}>
                      {visibleColumns.map((column) => {
                        const content: Record<LogColumn["key"], React.ReactNode> = {
                          number: <span className="row-number">{entries.length - index}</span>,
                          date: <span className="date-cell">{formatDate(entry.date, { day: "numeric", month: "short" })}</span>,
                          activity: <div className="activity-cell"><span className="activity-title">{entry.activity}</span>{entry.obstacles && <span className="activity-note">Kendala: {entry.obstacles}</span>}</div>,
                          output: <span className="output-cell">{entry.output}</span>,
                          category: <span className={`category-pill category-${entry.category.toLowerCase()}`}>{entry.category}</span>,
                        };
                        return <td key={column.key}>{content[column.key]}</td>;
                      })}
                      <td className="row-actions">
                        <div className="entry-actions">
                          {(revisionCounts[entry.id] ?? 0) > 0 && <button className="revision-badge" onClick={() => { setRevisionEntryId(entry.id); setDialog("revisions"); }} aria-label={`Buka riwayat revisi ${revisionCounts[entry.id]}`}><History size={12} /> REV: {revisionCounts[entry.id]}</button>}
                          <button className="button button-secondary row-edit-button" onClick={() => { setEditingEntry(entry); setDialog("edit"); }} aria-label={`Edit catatan tanggal ${formatDate(entry.date)}`}><Pencil size={12} /><span>EDIT</span></button>
                          <button aria-label="Hapus catatan" className="icon-button delete-entry" onClick={() => { if (window.confirm("Hapus catatan ini?")) void deleteEntry(entry.id); }}><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </div>
            )) : (
              <div className="empty-state"><div className="empty-icon"><FileSpreadsheet size={22} /></div><h3>{entries.length ? "Tidak ada hasil" : "Mulai catat perjalananmu"}</h3><p>{entries.length ? "Coba ubah kata kunci atau filter kategori." : "Tambahkan catatan pertamamu untuk melihat progres Kerja Praktik di sini."}</p>{!entries.length && <button className="button button-primary" onClick={() => setDialog("entry")}><Plus size={16} /> Catatan pertama</button>}</div>
            )}

            <div className="signature-area">
              <div><p>{profile.company ? `${profile.company}, ` : ""}............................</p><span>Pembimbing Lapangan</span><strong>{profile.fieldSupervisor || "( ........................................ )"}</strong></div>
              <div><p>............................, 20....</p><span>Dosen Pembimbing</span><strong>{profile.academicSupervisor || "( ........................................ )"}</strong></div>
            </div>
            <div className="table-footer"><span>Menampilkan {filteredEntries.length} dari {entries.length} catatan</span><div><button className="pager-button" disabled><ChevronLeft size={15} /></button><button className="pager-current">1</button><button className="pager-button" disabled><ChevronRight size={15} /></button></div></div>
          </section>
          <footer className="page-footer"><span>© 2026 LOGKP / BUILD 01</span><span>END OF RECORD <span className="footer-crosshair" aria-hidden="true">+</span></span></footer>
        </div>
      </section>

      {dialog && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
        <section className={`modal ${dialog === "template" ? "template-modal" : ""} ${dialog === "revisions" ? "revision-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-header">
            <div>
              <span className="modal-eyebrow">{dialog === "revisions" ? "// REVISION_LOG" : dialog === "auth" ? "// ACCOUNT_ACCESS" : dialog === "entry" || dialog === "edit" ? "LOGBOOK HARIAN" : dialog === "profile" ? "KONTEKS KERJA PRAKTIK" : "PREFERENSI"}</span>
              <h2 id="modal-title">{dialog === "entry" ? "Catatan baru" : dialog === "edit" ? "Edit catatan" : dialog === "profile" ? "Profil KP" : dialog === "template" ? "Pengaturan template" : dialog === "auth" ? (authMode === "login" ? "Login akun" : "Daftar akun") : "Riwayat perubahan"}</h2>
            </div>
            <button className="icon-button" onClick={() => setDialog(null)} aria-label="Tutup"><X size={19} /></button>
          </div>
          {(dialog === "entry" || dialog === "edit") && <form onSubmit={dialog === "edit" ? editEntry : addEntry} className="modal-form">
            <label className="form-label">Tanggal <input name="date" type="date" defaultValue={dialog === "edit" ? editingEntry?.date : todayISO()} required /></label>
            <label className="form-label">Uraian kegiatan <textarea name="activity" defaultValue={dialog === "edit" ? editingEntry?.activity : ""} placeholder="Apa yang kamu kerjakan hari ini?" rows={3} required /></label>
            <label className="form-label">Hasil / output <textarea name="output" defaultValue={dialog === "edit" ? editingEntry?.output : ""} placeholder="Hasil yang berhasil dicapai..." rows={2} required /></label>
            <label className="form-label">Kendala / solusi <textarea name="obstacles" defaultValue={dialog === "edit" ? editingEntry?.obstacles : ""} placeholder="Opsional — ada tantangan yang kamu temui?" rows={2} /></label>
            <label className="form-label">Kategori <select name="category" defaultValue={dialog === "edit" ? editingEntry?.category : "Coding"}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
            <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => { setDialog(null); setEditingEntry(null); }}>Batal</button><button className="button button-primary" type="submit"><Check size={16} /> {dialog === "edit" ? "Simpan perubahan" : "Simpan catatan"}</button></div>
          </form>}
          {dialog === "profile" && <form onSubmit={saveProfile} className="modal-form">
            <div className="form-grid"><label className="form-label">Nama lengkap<input name="name" defaultValue={profile.name} placeholder="Nama kamu" /></label><label className="form-label">NIM<input name="nim" defaultValue={profile.nim} placeholder="Nomor induk mahasiswa" /></label></div>
            <label className="form-label">Program studi<input name="program" defaultValue={profile.program} placeholder="Contoh: Teknik Informatika" /></label>
            <label className="form-label">Instansi / perusahaan<input name="company" defaultValue={profile.company} placeholder="Nama tempat Kerja Praktik" /></label>
            <div className="form-grid"><label className="form-label">Pembimbing lapangan<input name="fieldSupervisor" defaultValue={profile.fieldSupervisor} placeholder="Nama pembimbing" /></label><label className="form-label">Dosen pembimbing<input name="academicSupervisor" defaultValue={profile.academicSupervisor} placeholder="Nama dosen" /></label></div>
            <div className="form-grid"><label className="form-label">Mulai KP<input name="startDate" type="date" defaultValue={profile.startDate} /></label><label className="form-label">Selesai KP<input name="endDate" type="date" defaultValue={profile.endDate} /></label></div>
            <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setDialog(null)}>Batal</button><button className="button button-primary" type="submit"><Check size={16} /> Simpan profil</button></div>
          </form>}
          {dialog === "auth" && <div className="auth-panel">
            <p className="template-intro">{supabaseClient ? "Masuk untuk menyimpan logbook di cloud dan menyinkronkannya antar perangkat." : "Mode online belum aktif. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local, lalu mulai ulang aplikasi."}</p>
            <form onSubmit={submitAuth} className="modal-form">
              <label className="form-label">Email<input name="email" type="email" autoComplete="email" required placeholder="nama@email.com" /></label>
              <label className="form-label">Password<input name="password" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={authMode === "register" ? 6 : undefined} required placeholder="Minimal 6 karakter" /></label>
              <div className="modal-actions">
                <button className="button button-secondary" type="button" onClick={() => setDialog(null)}>Batal</button>
                <button className="button button-primary" type="submit" disabled={authBusy || !supabaseClient}>{authBusy ? "Memproses..." : authMode === "login" ? "Login" : "Daftar"}</button>
              </div>
            </form>
            {supabaseClient && <button type="button" className="inline-link auth-mode-toggle" onClick={() => setAuthMode((mode) => mode === "login" ? "register" : "login")}>
              {authMode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Login"}
            </button>}
          </div>}
          {dialog === "template" && <div className="template-settings">
            <p className="template-intro">Pilih kolom yang ingin ditampilkan pada tabel dan file Excel. Konfigurasi tersimpan di perangkat ini.</p>
            <div className="column-list">{columns.map((column, index) => <div className="column-setting" key={column.key}><label className="toggle"><input type="checkbox" checked={column.visible} onChange={(event) => updateColumn(index, { visible: event.target.checked })} /><span /></label><input aria-label={`Label ${column.key}`} value={column.label} onChange={(event) => updateColumn(index, { label: event.target.value })} /><span className="column-key">{column.key}</span></div>)}</div>
            <div className="template-share"><div><strong>Bagikan format</strong><span>Salin konfigurasi JSON untuk teman seangkatan.</span></div><button className="button button-secondary" onClick={shareTemplate} aria-label="Salin konfigurasi template"><Copy size={15} /> Salin JSON</button></div>
            <form onSubmit={importTemplate}><label className="form-label">Impor konfigurasi JSON<textarea name="config" rows={4} placeholder='Tempel JSON template di sini, lalu pilih "Terapkan".' /></label><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setDialog(null)}>Selesai</button><button className="button button-primary" type="submit">Terapkan template</button></div></form>
          </div>}
          {dialog === "revisions" && revisionEntry && <div className="revision-history">
            <div className="revision-entry-summary">
              <span>{formatDate(revisionEntry.date)} · {revisionEntry.category}</span>
              <strong>{revisionEntry.activity}</strong>
            </div>
            {selectedRevisions.length ? <div className="revision-list">
              {selectedRevisions.map((revision) => <article className="revision-item" key={revision.id}>
                <div className="revision-meta">
                  <time className="revision-timestamp" dateTime={revision.changedAt}>{formatRevisionTimestamp(revision.changedAt)}</time>
                  <div className="revision-fields">{revision.changedFields.map((field) => <span className="revision-field" key={field}>{revisionFieldLabels[field]}</span>)}</div>
                </div>
                <div className="revision-diffs">
                  {revision.changedFields.map((field) => {
                    const change = revision.changes[field];
                    if (!change) return null;
                    return <div className="revision-change" key={field}>
                      <strong className="revision-change-label">{revisionFieldLabels[field]}</strong>
                      <div className="revision-values">
                        <div className="revision-value revision-from"><span>FROM:</span><p>{formatRevisionValue(field, change.from)}</p></div>
                        <div className="revision-value revision-to"><span>TO:</span><p>{formatRevisionValue(field, change.to)}</p></div>
                      </div>
                    </div>;
                  })}
                </div>
              </article>)}
            </div> : <div className="revision-empty">Belum ada riwayat perubahan untuk entri ini.</div>}
          </div>}
        </section>
      </div>}
      {notice && <div className="toast" role="status"><Check size={16} /> {notice}</div>}
      {!hydrated && <div className="loading-cover" aria-label="Memuat data" />}
    </main>
  );
}
