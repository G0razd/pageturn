import { describe, expect, it } from "vitest";
import { peopleInRecord, rightsProblems } from "../scripts/free-book-rights.mjs";

const RECORD = `
  <pgterms:ebook rdf:about="ebooks/22555">
    <dcterms:creator>
      <pgterms:agent rdf:about="2009/agents/971">
        <pgterms:name>Grimm, Jacob</pgterms:name>
        <pgterms:birthdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">1785</pgterms:birthdate>
        <pgterms:deathdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">1863</pgterms:deathdate>
      </pgterms:agent>
    </dcterms:creator>
    <marcrel:trl>
      <pgterms:agent rdf:about="2009/agents/36887">
        <pgterms:name>Jaroš, H.</pgterms:name>
      </pgterms:agent>
    </marcrel:trl>
    <marcrel:ill>
      <pgterms:agent rdf:about="2009/agents/25407">
        <pgterms:name>Midderigh, Jean Jacques</pgterms:name>
        <pgterms:deathdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">1970</pgterms:deathdate>
      </pgterms:agent>
    </marcrel:ill>
  </pgterms:ebook>`;

describe("peopleInRecord", () => {
  it("reads everyone in the record, whatever their role", () => {
    expect(peopleInRecord(RECORD)).toEqual([
      { name: "Grimm, Jacob", died: 1863 },
      { name: "Jaroš, H.", died: null },
      { name: "Midderigh, Jean Jacques", died: 1970 },
    ]);
  });

  it("reads a death year before our era", () => {
    const record = RECORD.replace(">1863<", ">-479<");
    expect(peopleInRecord(record)[0]).toEqual({ name: "Grimm, Jacob", died: -479 });
  });
});

describe("rightsProblems", () => {
  const died = (year: number | null) => [{ name: "A", died: year }];

  it("needs 70 full years after the year of death", () => {
    expect(rightsProblems(died(1955), undefined, 2026)).toEqual([]);
    expect(rightsProblems(died(1956), undefined, 2026)).toEqual([
      "A died in 1956, less than 70 full years ago",
    ]);
    expect(rightsProblems(died(1956), undefined, 2027)).toEqual([]);
  });

  it("refuses an unknown death year unless an exception gives an old enough one", () => {
    const missing = ["A has no death year and no written exception"];
    expect(rightsProblems(died(null), undefined, 2026)).toEqual(missing);
    expect(rightsProblems(died(null), { B: { diedBy: 1900, reason: "r" } }, 2026)).toEqual(missing);
    expect(rightsProblems(died(null), { A: { diedBy: 1900, reason: "r" } }, 2026)).toEqual([]);
    expect(rightsProblems(died(null), { A: { diedBy: 1978, reason: "r" } }, 2026)).toEqual([
      "A died in 1978, less than 70 full years ago",
    ]);
  });

  it("does not let an exception replace a year the record gives", () => {
    expect(rightsProblems(died(1960), { A: { diedBy: 1900, reason: "r" } }, 2026)).toEqual([
      "A died in 1960, less than 70 full years ago",
    ]);
  });

  it("checks everyone and refuses a record that names nobody", () => {
    expect(rightsProblems(peopleInRecord(RECORD), undefined, 2026)).toEqual([
      "Jaroš, H. has no death year and no written exception",
      "Midderigh, Jean Jacques died in 1970, less than 70 full years ago",
    ]);
    expect(rightsProblems([], undefined, 2026)).toEqual(["the record names nobody"]);
  });
});
