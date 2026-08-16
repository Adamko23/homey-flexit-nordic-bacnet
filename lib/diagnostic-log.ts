export type DiagnosticLevel = 'info' | 'warning' | 'error' | 'change';

export interface DiagnosticEntry {
  id: string;
  at: string;
  level: DiagnosticLevel;
  message: string;
  details?: Record<string, unknown>;
}

export class DiagnosticLog {
  private entries: DiagnosticEntry[];
  private sequence = 0;

  constructor(private readonly maxEntries = 250, initialEntries: unknown = []) {
    const entries = Array.isArray(initialEntries) ? initialEntries : [];
    this.entries = entries
      .filter((entry): entry is DiagnosticEntry => Boolean(
        entry
        && typeof entry === 'object'
        && typeof (entry as DiagnosticEntry).at === 'string'
        && typeof (entry as DiagnosticEntry).message === 'string',
      ))
      .slice(-this.maxEntries);
  }

  add(level: DiagnosticLevel, message: string, details?: Record<string, unknown>): DiagnosticEntry {
    this.sequence += 1;
    const entry: DiagnosticEntry = {
      id: `${Date.now()}-${this.sequence}`,
      at: new Date().toISOString(),
      level,
      message: String(message),
    };
    if (details && Object.keys(details).length > 0) entry.details = details;

    this.entries.push(entry);
    this.entries = this.entries.slice(-this.maxEntries);
    return entry;
  }

  list(): DiagnosticEntry[] {
    return this.entries.map(entry => ({
      ...entry,
      details: entry.details ? { ...entry.details } : undefined,
    }));
  }

  clear(): void {
    this.entries = [];
  }
}
