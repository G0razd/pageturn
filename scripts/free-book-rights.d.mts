export interface Person {
  name: string;
  died: number | null;
}
export type Exceptions = Record<string, { diedBy: number; reason: string }>;

export function peopleInRecord(rdf: string): Person[];
export function rightsProblems(
  people: readonly Person[],
  exceptions: Exceptions | undefined,
  year: number,
): string[];
