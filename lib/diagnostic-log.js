"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DiagnosticLog = void 0;
class DiagnosticLog {
    constructor(maxEntries = 250, initialEntries = []) {
        this.maxEntries = maxEntries;
        this.sequence = 0;
        const entries = Array.isArray(initialEntries) ? initialEntries : [];
        this.entries = entries
            .filter((entry) => Boolean(entry
            && typeof entry === 'object'
            && typeof entry.at === 'string'
            && typeof entry.message === 'string'))
            .slice(-this.maxEntries);
    }
    add(level, message, details) {
        this.sequence += 1;
        const entry = {
            id: `${Date.now()}-${this.sequence}`,
            at: new Date().toISOString(),
            level,
            message: String(message),
        };
        if (details && Object.keys(details).length > 0)
            entry.details = details;
        this.entries.push(entry);
        this.entries = this.entries.slice(-this.maxEntries);
        return entry;
    }
    list() {
        return this.entries.map(entry => ({
            ...entry,
            details: entry.details ? { ...entry.details } : undefined,
        }));
    }
    clear() {
        this.entries = [];
    }
}
exports.DiagnosticLog = DiagnosticLog;
