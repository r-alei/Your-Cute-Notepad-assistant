import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createNote,
  createTag,
  deleteNote,
  listNotes,
  listTags,
  localDay,
  isAutoStartEnabled,
  setAutoStartEnabled,
  setDailyCompleted,
  updateNote,
} from "../lib/api";
import type { Note, NoteKind, PetId, Tag } from "../types";
import PetCharacter, { pets } from "./PetCharacter";

interface NotePanelProps {
  full?: boolean;
  pet: PetId;
  onPetChange: (pet: PetId) => void;
  onClose: () => void;
  onExpand: () => void;
}

const tagColors = ["#f49a91", "#f2b66d", "#8ebfa8", "#9da8df", "#c79bcf"];

function friendlyDate() {
  const value = new Intl.DateTimeFormat("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return value.charAt(0).toLocaleUpperCase("tr-TR") + value.slice(1);
}

function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : String(reason);
}

function PlusIcon() {
  return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
    <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}

function CloseIcon() {
  return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
    <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>;
}

function ExpandIcon() {
  return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
    <path d="M6 3h7v7M13 3 3 13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function SettingsIcon() {
  return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
    <path d="M6.9 2.2h2.2l.4 1.4c.3.1.6.3.9.5l1.4-.4 1.1 1.9-1 1c0 .3.1.6.1.9s0 .6-.1.9l1 1-1.1 1.9-1.4-.4c-.3.2-.6.4-.9.5l-.4 1.4H6.9l-.4-1.4c-.3-.1-.6-.3-.9-.5l-1.4.4-1.1-1.9 1-1C4 8.1 4 7.8 4 7.5s0-.6.1-.9l-1-1 1.1-1.9 1.4.4c.3-.2.6-.4.9-.5l.4-1.4Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="8" cy="7.5" r="1.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>;
}

function normalizeTypedTime(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const compact = trimmed.match(/^(\d{1,2}):?(\d{2})$/);
  if (!compact) return null;
  const hour = Number(compact[1]);
  const minute = Number(compact[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function TimePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return <div className="no-drag flex items-center gap-1.5 rounded-xl border border-[#eadbd3] bg-[#fffaf5] px-2 py-1 text-[11px] font-bold text-[#755853] shadow-sm">
    <span aria-hidden="true" className="text-xs">◷</span>
    <input
      type="text"
      inputMode="numeric"
      maxLength={5}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/[^\d:]/g, "").slice(0, 5))}
      onBlur={(event) => {
        const normalized = normalizeTypedTime(event.currentTarget.value);
        if (normalized !== null) onChange(normalized);
      }}
      aria-label="Saat, örneğin 09:30"
      placeholder="09:30"
      className="w-[48px] bg-transparent text-center tabular-nums outline-none placeholder:text-[#b99b94]"
    />
    {value && <button type="button" onClick={() => onChange("")} aria-label="Saati temizle" className="ml-0.5 text-xs font-bold text-[#b2867f] hover:text-[#855e59]">×</button>}
  </div>;
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" })
    .format(new Date(`${value}T12:00:00`));
}

export default function NotePanel({
  full = false,
  pet,
  onPetChange,
  onClose,
  onExpand,
}: NotePanelProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [view, setView] = useState<NoteKind>("daily");
  const [content, setContent] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [today, setToday] = useState(localDay);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const [newTag, setNewTag] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);

  useEffect(() => {
    void isAutoStartEnabled()
      .then(setAutostartEnabled)
      .catch((reason) => setError(errorMessage(reason)));
  }, []);

  async function toggleAutostart() {
    const next = !autostartEnabled;
    try {
      setAutostartBusy(true);
      setError("");
      await setAutoStartEnabled(next);
      setAutostartEnabled(next);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setAutostartBusy(false);
    }
  }

  const refresh = useCallback(async () => {
    try {
      setError("");
      const [nextNotes, nextTags] = await Promise.all([listNotes(today), listTags()]);
      setNotes(nextNotes);
      setTags(nextTags);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, [today]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDay()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const dailyNotes = useMemo(
    () => notes
      .filter((note) => note.kind === "daily")
      .sort((left, right) => {
        if (left.scheduled_time && right.scheduled_time) return left.scheduled_time.localeCompare(right.scheduled_time);
        if (left.scheduled_time) return -1;
        if (right.scheduled_time) return 1;
        return left.created_at.localeCompare(right.created_at);
      }),
    [notes],
  );
  const ideaNotes = useMemo(
    () => notes
      .filter((note) => note.kind === "idea")
      .sort((left, right) => right.updated_at.localeCompare(left.updated_at)),
    [notes],
  );
  const upcomingNotes = useMemo(
    () => notes
      .filter((note) => note.kind === "upcoming")
      .sort((left, right) =>
        `${left.scheduled_date ?? "9999-12-31"}T${left.scheduled_time ?? "23:59"}`
          .localeCompare(`${right.scheduled_date ?? "9999-12-31"}T${right.scheduled_time ?? "23:59"}`)),
    [notes],
  );
  const currentNotes = view === "daily" ? dailyNotes : view === "upcoming" ? upcomingNotes : ideaNotes;
  const visible = full ? currentNotes : currentNotes.slice(0, 5);
  const completedCount = dailyNotes.filter((note) => note.completed).length;
  const progress = dailyNotes.length === 0 ? 0 : Math.round((completedCount / dailyNotes.length) * 100);

  function changeView(next: NoteKind) {
    setView(next);
    setContent("");
    setScheduledTime("");
    setScheduledDate(next === "upcoming" ? localDay() : "");
    setSelectedTags([]);
    setComposerOpen(false);
    setTagsOpen(false);
    setError("");
  }

  async function submit() {
    const value = content.trim();
    if (!value || saving) return;
    const normalizedTime = normalizeTypedTime(scheduledTime);
    if (scheduledTime && normalizedTime === null) {
      setError("Saati 09:30 biçiminde yaz.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const created = await createNote(
        value,
        selectedTags,
        view,
        view !== "idea" && normalizedTime ? normalizedTime : null,
        view === "upcoming" ? scheduledDate || localDay() : null,
      );
      setNotes((current) => [...current, created]);
      setContent("");
      setScheduledTime("");
      setScheduledDate("");
      setSelectedTags([]);
      setComposerOpen(false);
      setTagsOpen(false);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(note: Note) {
    try {
      setError("");
      const updated = await setDailyCompleted(note, today, !note.completed);
      setNotes((current) => current.map((item) => item.id === note.id ? updated : item));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function saveEdit() {
    if (!editing?.content.trim() || saving) return;
    const normalizedTime = normalizeTypedTime(editing.scheduled_time ?? "");
    if (editing.scheduled_time && normalizedTime === null) {
      setError("Saati 09:30 biçiminde yaz.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const updated = await updateNote({ ...editing, scheduled_time: normalizedTime || null });
      setNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
      setEditing(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    try {
      setError("");
      await deleteNote(id);
      setNotes((current) => current.filter((note) => note.id !== id));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function addTag() {
    const name = newTag.trim();
    if (!name) return;
    try {
      setError("");
      const tag = await createTag(name, tagColors[tags.length % tagColors.length]);
      setTags((current) => [...current, tag]);
      setSelectedTags((current) => [...current, tag.id]);
      setNewTag("");
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return <section className={`panel-in paper-noise notebook-shell theme-${pet} relative flex h-full min-h-0 flex-col overflow-hidden border border-white/80 bg-[#fffaf1]/96 shadow-[0_22px_70px_rgba(104,69,70,.25)] backdrop-blur-xl ${full ? "rounded-[30px]" : "rounded-[26px]"}`}>
    <header className="drag-region flex shrink-0 items-center gap-3 px-4 pb-2 pt-3">
      <div className="notebook-surface grid h-[66px] w-[66px] shrink-0 place-items-center overflow-hidden rounded-[20px] border border-white/90 bg-white/65 shadow-sm">
        <PetCharacter
          key={pet}
          pet={pet}
          size="avatar"
          onClick={onClose}
          ariaLabel="Görünümü küçült"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-base">✿</span>
          <h1 className="text-base font-extrabold tracking-tight text-[#65484e]">Ralle</h1>
        </div>
        <div className="no-drag mt-1.5 flex items-center gap-1.5" aria-label="Tema seçenekleri">
          {pets.map((item) => <button
            key={item.id}
            type="button"
            onClick={() => onPetChange(item.id)}
            title={item.name}
            aria-label={`${item.name} temasını seç`}
            className={`h-5 w-5 rounded-full border-2 transition hover:scale-110 ${pet === item.id ? "theme-choice-active border-white" : "border-transparent opacity-65"}`}
            style={{ background: item.color }}
          />)}
        </div>
      </div>
      <div className="no-drag flex gap-1.5">
        <button
          onClick={() => setSettingsOpen((current) => !current)}
          title="Ayarlar"
          aria-label="Ayarları aç"
          aria-expanded={settingsOpen}
          className="circle-icon h-8 w-8 rounded-full bg-white/80 text-[#9c7774] transition hover:bg-[#f6dfd5]"
        ><SettingsIcon /></button>
        {!full && <button onClick={onExpand} title="Defteri aç" aria-label="Defteri aç" className="circle-icon h-8 w-8 rounded-full bg-[#f6dfd5] text-[#79565b] transition hover:bg-[#f0cfc2]"><ExpandIcon /></button>}
        <button onClick={onClose} title="Kapat" aria-label="Kapat" className="circle-icon h-8 w-8 rounded-full bg-white/80 text-[#9c7774] transition hover:bg-[#f6dfd5]"><CloseIcon /></button>
      </div>
    </header>

    {settingsOpen && <div className="notebook-popover no-drag absolute right-4 top-[82px] z-30 w-[260px] rounded-[18px] border border-[#ead7ce] bg-[#fffaf3] p-3 shadow-xl">
      <p className="text-xs font-extrabold text-[#65484e]">Ayarlar</p>
      <button
        type="button"
        role="switch"
        aria-checked={autostartEnabled}
        disabled={autostartBusy}
        onClick={() => void toggleAutostart()}
        className="mt-2 flex w-full items-center justify-between gap-3 rounded-[14px] px-2 py-2 text-left transition hover:bg-white/70 disabled:opacity-60"
      >
        <span>
          <span className="block text-xs font-bold text-[#72565a]">Windows ile birlikte aç</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-[#a17d79]">Bilgisayar açıldığında Ralle otomatik başlar.</span>
        </span>
        <span className={`relative h-6 w-10 shrink-0 rounded-full transition ${autostartEnabled ? "bg-[#84b99d]" : "bg-[#d8c7c1]"}`}>
          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition ${autostartEnabled ? "left-5" : "left-1"}`} />
        </span>
      </button>
    </div>}

    <nav className="notebook-tabs mx-4 mt-1 grid shrink-0 grid-cols-3 rounded-2xl bg-[#f4e9df] p-1" aria-label="Defter bölümleri">
      <button onClick={() => changeView("daily")} className={`rounded-xl px-2 py-2 text-xs font-bold transition ${view === "daily" ? "notebook-tab-active bg-white text-[#6f5055] shadow-sm" : "text-[#a17d79] hover:text-[#76575b]"}`}>
        ☀ Bugün
      </button>
      <button onClick={() => changeView("upcoming")} className={`rounded-xl px-2 py-2 text-xs font-bold transition ${view === "upcoming" ? "notebook-tab-active bg-white text-[#6f5055] shadow-sm" : "text-[#a17d79] hover:text-[#76575b]"}`}>
        ◷ Yakında
      </button>
      <button onClick={() => changeView("idea")} className={`rounded-xl px-2 py-2 text-xs font-bold transition ${view === "idea" ? "notebook-tab-active bg-white text-[#6f5055] shadow-sm" : "text-[#a17d79] hover:text-[#76575b]"}`}>
        ✦ Fikirler
      </button>
    </nav>

    <div className="mx-4 mt-3 shrink-0">
      {!composerOpen ? <button
        type="button"
        onClick={() => setComposerOpen(true)}
        className="notebook-surface flex w-full items-center justify-center gap-2 rounded-[18px] border border-[#efdcd2] bg-white/85 px-4 py-3 text-xs font-extrabold text-[#76555a] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <span className={`circle-icon h-6 w-6 rounded-full text-white ${view === "daily" ? "bg-[#84b99d]" : view === "upcoming" ? "bg-[#9da8df]" : "bg-[#ed8f83]"}`}><PlusIcon /></span>
        Yeni not ekle
      </button> : <div className="notebook-surface rounded-[20px] border border-[#efdcd2] bg-white/90 p-3 shadow-sm">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <p className="pt-1 text-xs font-extrabold text-[#6b4e53]">
              {view === "daily" ? "Güne bir adım ekle" : view === "upcoming" ? "Yakına bir plan ekle" : "Aklındakini yakala"}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {view === "upcoming" && <label className="no-drag flex items-center gap-1 rounded-xl border border-[#e1dff0] bg-[#faf9ff] px-2 py-1 text-[11px] font-bold text-[#665f84] shadow-sm">
              <span aria-hidden="true">▣</span>
              <input
                type="date"
                min={today}
                value={scheduledDate || today}
                onChange={(event) => setScheduledDate(event.target.value)}
                aria-label="Plan tarihi"
                className="w-[104px] bg-transparent text-[11px] outline-none"
              />
            </label>}
            {view !== "idea" && <TimePicker value={scheduledTime} onChange={setScheduledTime} />}
            <button
              type="button"
              onClick={() => { setComposerOpen(false); setTagsOpen(false); }}
              aria-label="Not alanını kapat"
              className="circle-icon h-7 w-7 rounded-full text-[#a17c79] hover:bg-[#f7eee6]"
            ><CloseIcon /></button>
          </div>
        </div>
        <textarea
          autoFocus
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") void submit(); }}
          placeholder={view === "daily" ? "Örn. Bir bardak su iç" : view === "upcoming" ? "Örn. Cuma günü taslağı gönder" : "Aklına gelen her şeyi yazabilirsin…"}
          rows={view === "idea" && full ? 3 : 2}
          className="block w-full resize-none bg-transparent text-sm leading-5 text-[#5d4449] outline-none placeholder:text-[#bda09b]"
        />

        <div className="relative mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#f3e6df] pt-2">
          <button
            type="button"
            onClick={() => setTagsOpen((current) => !current)}
            aria-expanded={tagsOpen}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${tagsOpen || selectedTags.length > 0 ? "border-[#dca59b] bg-[#fff5ef] text-[#76555a]" : "border-[#e3cec5] text-[#86645f]"}`}
          >
            🏷 Etiket{selectedTags.length > 0 ? ` · ${selectedTags.length}` : ""}
          </button>
          {selectedTags.map((id) => {
            const tag = tags.find((item) => item.id === id);
            return tag ? <span key={tag.id} className="rounded-full px-2 py-1 text-[10px] font-bold text-white" style={{ background: tag.color ?? "#c5a49d" }}>{tag.name}</span> : null;
          })}
          <button onClick={() => void submit()} disabled={!content.trim() || saving} className={`ml-auto rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition disabled:opacity-40 ${view === "daily" ? "bg-[#84b99d] hover:bg-[#72aa8c]" : view === "upcoming" ? "bg-[#9da8df] hover:bg-[#8995d0]" : "bg-[#ed8f83] hover:bg-[#df7c71]"}`}>Kaydet</button>

          {tagsOpen && <div className="notebook-popover absolute left-0 top-[calc(100%+6px)] z-20 w-full rounded-[16px] border border-[#ead7ce] bg-[#fffaf3] p-2.5 shadow-lg">
            <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.1em] text-[#8d6965]">Etiket seç</p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => <button
                key={tag.id}
                type="button"
                onClick={() => setSelectedTags((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id])}
                className="rounded-full border px-2.5 py-1 text-[11px] font-bold transition"
                style={{ borderColor: tag.color ?? "#d8bbb4", background: selectedTags.includes(tag.id) ? tag.color ?? "#d8bbb4" : "transparent", color: selectedTags.includes(tag.id) ? "white" : "#8b6a68" }}
              >{tag.name}</button>)}
            </div>
            {full && <div className="mt-2 flex items-center gap-2 border-t border-[#f0e1da] pt-2">
              <input value={newTag} onChange={(event) => setNewTag(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void addTag(); }} placeholder="Yeni etiket" className="min-w-0 flex-1 rounded-xl border border-[#ead7ce] bg-white px-3 py-2 text-xs outline-none focus:border-[#d89b91]" />
              <button onClick={() => void addTag()} className="rounded-xl bg-[#f2dfd5] px-3 py-2 text-xs font-bold text-[#76555a]">Ekle</button>
            </div>}
          </div>}
        </div>
      </div>}
    </div>

    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
      {view === "daily" && !busy && dailyNotes.length > 0 && <div className="mb-3 rounded-[16px] border border-[#dfece2] bg-[#f5fbf6]/90 px-3 py-2.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.1em] text-[#6f947e]">{friendlyDate()}</p>
            <p className="mt-0.5 text-xs font-semibold text-[#61766a]">{completedCount} / {dailyNotes.length} adım tamamlandı</p>
          </div>
          <span className="text-sm font-black text-[#74a78a]">%{progress}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#dce9df]">
          <div className="h-full rounded-full bg-gradient-to-r from-[#8fc7a8] to-[#efb18f] transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      </div>}

      {error && <p className="mb-2 rounded-xl bg-[#ffe2de] px-3 py-2 text-xs text-[#a34f4c]">{error}</p>}
      {busy ? <div className="grid h-28 place-items-center text-sm text-[#a98783]">Ralle defterini açıyor…</div> : visible.length === 0 ?
        <div className="grid h-28 place-items-center text-center">
          <div>
            <div className="text-3xl">{view === "daily" ? "🌤️" : view === "upcoming" ? "🗓️" : "💡"}</div>
            <p className="mt-2 text-sm font-semibold text-[#997873]">
              {view === "daily" ? "Bugünün listesi hazır seni bekliyor." : view === "upcoming" ? "Yaklaşan bir planın yok." : "Henüz minik bir fikir yok."}
            </p>
            <p className="text-xs text-[#b69892]">
              {view === "daily" ? "İlk sakin adımını ekle." : view === "upcoming" ? "İleride yapacağın bir şeyi buraya bırak." : "Aklına düşen ilk şeyi bırak."}
            </p>
          </div>
        </div> :
        <ul className={`grid gap-2 ${full && view === "idea" ? "grid-cols-2" : "grid-cols-1"}`}>
          {visible.map((note) => <li key={note.id} className={`notebook-note group rounded-[18px] border bg-white/75 p-3 transition hover:-translate-y-0.5 hover:shadow-md ${note.completed ? "opacity-65" : ""}`}>
            <div className="flex items-start gap-2.5">
              {note.kind === "daily" ? <button onClick={() => void toggle(note)} aria-label={`${note.content} tamamlandı durumunu değiştir`} className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] font-black transition ${note.completed ? "border-[#79ad90] bg-[#8ebfa8] text-white" : "border-[#d9b7ad] bg-white text-transparent hover:border-[#a97975]"}`}>✓</button> : note.kind === "upcoming" ? <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#eeedf8] text-xs text-[#7773a1]">◷</span> : <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-[#f0b66f] shadow-[0_0_0_3px_#fff3df]" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {note.scheduled_date && <time className="rounded-lg bg-[#eeedf8] px-1.5 py-0.5 text-[10px] font-extrabold text-[#6f6a96]">{shortDate(note.scheduled_date)}</time>}
                  {note.scheduled_time && <time className="rounded-lg bg-[#eaf4ed] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#5c826c]">{note.scheduled_time}</time>}
                  <p className={`whitespace-pre-wrap break-words text-[13px] font-medium leading-[1.35rem] text-[#60484d] ${note.completed ? "line-through" : ""}`}>{note.content}</p>
                </div>
                {note.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{note.tags.map((tag) => <span key={tag.id} className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: tag.color ?? "#c5a49d" }}>{tag.name}</span>)}</div>}
              </div>
              <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <button onClick={() => setEditing({ ...note })} className="grid h-6 w-6 place-items-center rounded-lg bg-[#f6eae4] text-[11px]" title="Düzenle">✎</button>
                <button onClick={() => void remove(note.id)} className="grid h-6 w-6 place-items-center rounded-lg bg-[#fbe6e2] text-[11px] text-[#b55d58]" title="Sil">×</button>
              </div>
            </div>
          </li>)}
        </ul>}
      {!full && currentNotes.length > 5 && <button onClick={onExpand} className="mt-3 w-full rounded-xl py-2 text-xs font-bold text-[#9a716e] hover:bg-white/60">Tümünü gör · {currentNotes.length}</button>}
    </div>

    {editing && <div className="absolute inset-0 z-20 grid place-items-center bg-[#6c4d52]/20 p-5 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-[22px] border border-white bg-[#fffaf3] p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-[#684c51]">{editing.kind === "daily" ? "Günlük adımı düzenle" : editing.kind === "upcoming" ? "Yaklaşan planı düzenle" : "Fikri düzenle"}</p>
            {editing.kind === "daily" && <p className="text-[11px] text-[#96736f]">Bu değişiklik sonraki günlerde de görünür.</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-1.5">
            {editing.kind === "upcoming" && <input type="date" min={today} aria-label="Düzenlenen tarih" value={editing.scheduled_date ?? today} onChange={(event) => setEditing({ ...editing, scheduled_date: event.target.value })} className="rounded-xl border border-[#e1dff0] bg-[#faf9ff] px-2 py-1.5 text-[11px] font-bold text-[#665f84] outline-none" />}
            {editing.kind !== "idea" && <TimePicker value={editing.scheduled_time ?? ""} onChange={(value) => setEditing({ ...editing, scheduled_time: value || null })} />}
          </div>
        </div>
        <textarea autoFocus value={editing.content} onChange={(event) => setEditing({ ...editing, content: event.target.value })} rows={5} className="w-full resize-none rounded-xl border border-[#ead6cc] bg-white p-3 text-sm outline-none focus:border-[#d7968c]" />
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={() => setEditing(null)} className="rounded-xl px-3 py-2 text-xs font-bold text-[#96736f]">Vazgeç</button>
          <button onClick={() => void saveEdit()} disabled={saving || !editing.content.trim()} className="rounded-xl bg-[#ed8f83] px-4 py-2 text-xs font-bold text-white disabled:opacity-40">Kaydet</button>
        </div>
      </div>
    </div>}
  </section>;
}
