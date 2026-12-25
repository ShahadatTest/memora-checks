// SPDX-License-Identifier: Apache-2.0
export type SourceId = string | number;
export type Kind = "worse" | "better" | "mixed" | "lower";
export interface Row {
  /** Sorted, without repeats. Null when the line names no expected sources. */
  expected: string[] | null;
  /** Best first. Null keeps the place of a result without an ID. */
  retrieved: (string | null)[];
  abstain: boolean;
  group: string | null;
}
export type Run = Map<string, Row>;
export interface Move {
  source: string;
  /** One-based rank in the whole list, or null when it was not returned. */
  before: number | null;
  after: number | null;
}
export interface Change {
  id: string;
  group: string | null;
  lost: Move[];
  found: Move[];
  lower: Move[];
  abstain?: true;
}
export interface RankedComparison extends Record<Kind, Change[]> {
  k: number;
  scored: number;
  abstentions: number;
  unlabeled: number;
  skipped: number;
  recall_before: number | null;
  recall_after: number | null;
  /** Questions without expected sources whose first k results changed. */
  changed: { id: string; group: string | null; gone: string[]; new: string[] }[];
  groups: Record<string, Record<Kind | "questions", number>>;
  /** Only with several runs of a version: how many of each, and the questions that differ without a clear loss. */
  runs?: [number, number];
  unstable?: string[];
  /** Only with --common or shared(): questions that one side does not hold. */
  new?: string[];
  gone?: string[];
}
/** Names in your own file. Dots reach inside. */
export interface Fields {
  rows?: string;
  id?: string;
  relevant?: string;
  retrieved?: string;
  hit?: string;
  group?: string;
  abstain?: string;
}
/** Ask your retriever every question, one at a time, and save the ranked IDs as JSON Lines. */
export function record(
  path: string | URL,
  cases: Map<string, Iterable<SourceId>> | Record<string, Iterable<SourceId>> | Iterable<string>,
  retrieve: (question: string) => Iterable<SourceId | null> | PromiseLike<Iterable<SourceId | null>>,
): Promise<void>;
export function parse(content: string, fields?: Fields): Run;
export function load(path: string | URL, fields?: Fields): Promise<Run>;
/** Compare the first k results of each run, question by question. */
export function compare(before: Run, after: Run, k: number): RankedComparison;
/** Keep the questions that every run holds, and say which ones are new or gone. */
export function shared(before: Run[], after: Run[]): [Run[], Run[], { new: string[]; gone: string[] }];
/** Compare several runs of each version. Lost means in every run before and in none after. */
export function compareRuns(before: Run[], after: Run[], k: number): RankedComparison;
/** The report the command prints. */
export function text(result: RankedComparison): string;
