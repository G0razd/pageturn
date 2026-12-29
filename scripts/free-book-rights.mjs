const FULL_YEARS = 70;

const text = (xml, tag) => new RegExp(`<pgterms:${tag}[^>]*>([^<]*)<`).exec(xml)?.[1].trim();

export function peopleInRecord(rdf) {
  return [...rdf.matchAll(/<pgterms:agent[ >][^]*?<[/]pgterms:agent>/g)].map(([agent]) => {
    const died = text(agent, "deathdate");
    return { name: text(agent, "name") ?? "unnamed", died: died ? Number(died) : null };
  });
}

export function rightsProblems(people, exceptions, year) {
  if (people.length === 0) return ["the record names nobody"];
  return people.flatMap(({ name, died }) => {
    const known = died ?? exceptions?.[name]?.diedBy;
    if (!Number.isInteger(known)) return [`${name} has no death year and no written exception`];
    return year - known > FULL_YEARS
      ? []
      : [`${name} died in ${known}, less than ${FULL_YEARS} full years ago`];
  });
}
