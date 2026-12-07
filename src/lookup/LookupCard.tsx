import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LOOKUP_LANGUAGES, type LookupLanguage } from "./language.ts";
import type { LookupKind } from "./lookup.ts";
import { lookupStrings } from "./strings.ts";
import { useLookup } from "./useLookup.ts";
import "./lookup.css";

export function LookupCard({
  kind,
  text,
  language,
  onLanguage,
  onClose,
  style,
}: {
  kind: LookupKind;
  text: string;
  language: LookupLanguage;
  onLanguage(language: LookupLanguage): void;
  onClose(): void;
  style?: CSSProperties;
}) {
  const [attempt, setAttempt] = useState(0);
  const state = useLookup(kind, text, language, attempt);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => card.current?.focus({ preventScroll: true }), [kind, text]);

  return (
    <div
      className="pt-lookup-card"
      role="dialog"
      aria-label={lookupStrings.cardLabel(kind, text)}
      tabIndex={-1}
      ref={card}
      style={style}
      data-lookup-ui
    >
      <div className="pt-lookup-head">
        <select
          className="pt-lookup-language"
          value={language}
          aria-label={lookupStrings.languageLabel}
          onChange={(event) => onLanguage(event.target.value as LookupLanguage)}
        >
          {LOOKUP_LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {lookupStrings.languageNames[code]}
            </option>
          ))}
        </select>
        <button className="pt-lookup-close" onClick={onClose} aria-label={lookupStrings.close}>
          ×
        </button>
      </div>
      {state.status === "loading" && (
        <div className="pt-lookup-skeleton" role="status" aria-label={lookupStrings.loading}>
          <span />
          <span />
          <span />
        </div>
      )}
      {state.status === "offline" && (
        <div className="pt-lookup-note" role="status">
          <strong>{lookupStrings.offline}</strong>
          <p>{lookupStrings.offlineHint}</p>
        </div>
      )}
      {state.status === "error" && (
        <div className="pt-lookup-note" role="alert">
          <p>{lookupStrings.error}</p>
          <button className="pt-lookup-retry" onClick={() => setAttempt((count) => count + 1)}>
            {lookupStrings.retry}
          </button>
        </div>
      )}
      {state.status === "empty" && (
        <div className="pt-lookup-note" role="status">
          <p>{kind === "define" ? lookupStrings.noDefinition(text) : lookupStrings.noExplanation(text)}</p>
        </div>
      )}
      {state.status === "ready" && state.result.kind === "define" && (
        <div className="pt-lookup-body">
          <h2 className="pt-lookup-word" lang={language}>
            {state.result.entry.word}
          </h2>
          {state.result.entry.phonetic && <p className="pt-lookup-phonetic">{state.result.entry.phonetic}</p>}
          {state.result.entry.meanings.map((meaning, index) => (
            <section key={`${meaning.partOfSpeech}-${index}`}>
              <h3 className="pt-lookup-pos">{meaning.partOfSpeech}</h3>
              <ol className="pt-lookup-defs">
                {meaning.definitions.map((definition, position) => (
                  <li key={position}>
                    {definition.text}
                    {definition.example && <q className="pt-lookup-example">{definition.example}</q>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <p className="pt-lookup-source">
            {lookupStrings.sourceLabel}:{" "}
            <a href={state.result.entry.source.url} target="_blank" rel="noopener noreferrer">
              {state.result.entry.source.label}
            </a>
          </p>
        </div>
      )}
      {state.status === "ready" && state.result.kind === "explain" && (
        <div className="pt-lookup-body">
          <h2 className="pt-lookup-word" lang={state.result.summary.language}>
            {state.result.summary.title}
          </h2>
          <div className="pt-lookup-summary">
            {state.result.summary.thumbnail && (
              <img src={state.result.summary.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
            )}
            <p lang={state.result.summary.language}>{state.result.summary.extract}</p>
          </div>
          <p className="pt-lookup-source">
            <a href={state.result.summary.url} target="_blank" rel="noopener noreferrer">
              {lookupStrings.readOnWikipedia}
            </a>
            {" · Wikipedia, CC BY-SA"}
          </p>
        </div>
      )}
    </div>
  );
}
