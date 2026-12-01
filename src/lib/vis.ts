/*
 * The visibility table every page shows: for one real order or trade, at each moment (stage), which field each party can read.
 * Three viewpoints, always in this order: the trader, the party in the middle (counterparty, RPC provider, sequencer or venue,
 * named per product), and the public (anyone reading the chain or a public API).
 */

export type Seen = { shown: boolean; text: string };
export type VisRow = { field: string; cells: [Seen, Seen, Seen] };
export type VisStage = { key: string; label: string; when: string; rows: VisRow[] };
export type VisReport = { columns: [string, string, string]; stages: VisStage[]; source: string };

export const shown = (text: string): Seen => ({ shown: true, text });
export const hidden = (text = "Not visible"): Seen => ({ shown: false, text });

/** Count of fields the public can read at a stage. */
export const publicCount = (s: VisStage) => s.rows.filter((r) => r.cells[2].shown).length;
