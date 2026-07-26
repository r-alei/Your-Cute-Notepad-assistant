import { invoke } from "@tauri-apps/api/core";
import type { Note, NoteKind, Tag } from "../types";

const isTauri = () => "__TAURI_INTERNALS__" in window;
const NOTES_KEY = "ralle-preview-notes";
const ITEMS_KEY = "ralle-preview-items-v2";
const COMPLETIONS_KEY = "ralle-preview-daily-completions";
const TAGS_KEY = "ralle-preview-tags";
const AUTOSTART_KEY = "ralle-preview-autostart";

const read = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
};
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export async function isAutoStartEnabled(): Promise<boolean> {
  if (isTauri()) {
    const { isEnabled } = await import("@tauri-apps/plugin-autostart");
    return isEnabled();
  }
  return read<boolean>(AUTOSTART_KEY, false);
}

export async function setAutoStartEnabled(enabled: boolean): Promise<void> {
  if (isTauri()) {
    const autostart = await import("@tauri-apps/plugin-autostart");
    if (enabled) await autostart.enable();
    else await autostart.disable();
    return;
  }
  write(AUTOSTART_KEY, enabled);
}

const defaultTags: Tag[] = [
  { id: 1, name: "Kişisel", color: "#f49a91" },
  { id: 2, name: "İş", color: "#8ebfa8" },
];

type LegacyNote = Omit<Note, "kind" | "scheduled_date" | "scheduled_time"> & { is_task?: boolean };
type CompletionMap = Record<string, string[]>;

function readPreviewItems(today: string): Note[] {
  const stored = localStorage.getItem(ITEMS_KEY);
  if (stored) {
    return read<Note[]>(ITEMS_KEY, []).map((note) => ({
      ...note,
      scheduled_date: note.scheduled_date ?? null,
    }));
  }

  const legacy = read<LegacyNote[]>(NOTES_KEY, []);
  const completions: CompletionMap = {};
  const migrated = legacy.map((note) => {
    const kind: NoteKind = note.is_task ? "daily" : "idea";
    if (kind === "daily" && note.completed) completions[String(note.id)] = [today];
    return { ...note, kind, scheduled_date: null, scheduled_time: null, completed: false } satisfies Note;
  });
  write(ITEMS_KEY, migrated);
  write(COMPLETIONS_KEY, completions);
  return migrated;
}

function withCompletion(note: Note, day: string, completions: CompletionMap): Note {
  return {
    ...note,
    completed: note.kind === "daily" && (completions[String(note.id)] ?? []).includes(day),
  };
}

export async function listNotes(day: string): Promise<Note[]> {
  if (isTauri()) return invoke("list_notes", { day });
  const completions = read<CompletionMap>(COMPLETIONS_KEY, {});
  return readPreviewItems(day).map((note) => withCompletion(note, day, completions));
}

export async function createNote(
  content: string,
  tagIds: number[],
  kind: NoteKind,
  scheduledTime: string | null,
  scheduledDate: string | null,
): Promise<Note> {
  if (isTauri()) return invoke("create_note", { content, tagIds, kind, scheduledTime, scheduledDate });
  const tags = read<Tag[]>(TAGS_KEY, defaultTags).filter((tag) => tagIds.includes(tag.id));
  const notes = readPreviewItems(localDay());
  const now = new Date().toISOString();
  const note: Note = {
    id: Date.now(),
    content,
    kind,
    scheduled_date: kind === "upcoming" ? scheduledDate : null,
    scheduled_time: kind === "daily" || kind === "upcoming" ? scheduledTime : null,
    completed: false,
    created_at: now,
    updated_at: now,
    tags,
  };
  write(ITEMS_KEY, [note, ...notes.map((item) => ({ ...item, completed: false }))]);
  return note;
}

export async function updateNote(note: Note): Promise<Note> {
  const tagIds = note.tags.map((tag) => tag.id);
  if (isTauri()) {
    return invoke("update_note", {
      id: note.id,
      content: note.content,
      tagIds,
      kind: note.kind,
      scheduledTime: note.kind === "daily" || note.kind === "upcoming" ? note.scheduled_time : null,
      scheduledDate: note.kind === "upcoming" ? note.scheduled_date : null,
      day: localDay(),
    });
  }
  const notes = readPreviewItems(localDay()).map((item) =>
    item.id === note.id
      ? {
          ...note,
          scheduled_date: note.kind === "upcoming" ? note.scheduled_date : null,
          scheduled_time: note.kind === "daily" || note.kind === "upcoming" ? note.scheduled_time : null,
          completed: false,
          updated_at: new Date().toISOString(),
        }
      : { ...item, completed: false },
  );
  write(ITEMS_KEY, notes);
  return withCompletion(notes.find((item) => item.id === note.id)!, localDay(), read<CompletionMap>(COMPLETIONS_KEY, {}));
}

export async function setDailyCompleted(note: Note, day: string, completed: boolean): Promise<Note> {
  if (isTauri()) return invoke("set_daily_completed", { id: note.id, day, completed });
  const completions = read<CompletionMap>(COMPLETIONS_KEY, {});
  const id = String(note.id);
  const days = new Set(completions[id] ?? []);
  if (completed) days.add(day); else days.delete(day);
  completions[id] = [...days];
  write(COMPLETIONS_KEY, completions);
  return { ...note, completed };
}

export async function deleteNote(id: number): Promise<void> {
  if (isTauri()) return invoke("delete_note", { id });
  write(ITEMS_KEY, readPreviewItems(localDay()).filter((note) => note.id !== id).map((note) => ({ ...note, completed: false })));
  const completions = read<CompletionMap>(COMPLETIONS_KEY, {});
  delete completions[String(id)];
  write(COMPLETIONS_KEY, completions);
}

export async function listTags(): Promise<Tag[]> {
  if (isTauri()) return invoke("list_tags");
  const tags = read<Tag[]>(TAGS_KEY, defaultTags);
  write(TAGS_KEY, tags);
  return tags;
}

export async function createTag(name: string, color: string): Promise<Tag> {
  if (isTauri()) return invoke("create_tag", { name, color });
  const tags = read<Tag[]>(TAGS_KEY, defaultTags);
  const tag = { id: Date.now(), name, color };
  write(TAGS_KEY, [...tags, tag]);
  return tag;
}

export async function setWindowMode(mode: "compact" | "card" | "notebook"): Promise<void> {
  if (isTauri()) await invoke("set_window_mode", { mode });
}

export function localDay(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
