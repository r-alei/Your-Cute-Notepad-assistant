export type PetId = "roli" | "rufi" | "reli" | "rumi";

export interface Tag {
  id: number;
  name: string;
  color: string | null;
}

export type NoteKind = "daily" | "upcoming" | "idea";

export interface Note {
  id: number;
  content: string;
  kind: NoteKind;
  scheduled_date: string | null;
  scheduled_time: string | null;
  completed: boolean;
  created_at: string;
  updated_at: string;
  tags: Tag[];
}
