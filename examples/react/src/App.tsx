import { useState } from "react";
import {
  ACCEPTED_EXTENSIONS,
  BUILT_IN_PLUGINS,
  PageturnReader,
  type Location,
  type ReaderSettings,
} from "pageturn-reader";
import { highlighterPlugin } from "./highlighter.tsx";

const SAMPLE = "https://pageturn-ebook-reader.vercel.app/samples/alice-in-wonderland.azw3";
const PLUGINS = [...BUILT_IN_PLUGINS, highlighterPlugin];

export function App() {
  const [file, setFile] = useState<File>();
  const [settings, setSettings] = useState<Partial<ReaderSettings>>({ theme: "sepia" });
  const [place, setPlace] = useState<{ location: Location; fraction: number }>();

  return (
    <div className="page">
      <header>
        <h1>My bookshop</h1>
        <label>
          Open a book{" "}
          <input
            type="file"
            accept={ACCEPTED_EXTENSIONS.join()}
            onChange={(event) => setFile(event.target.files?.[0])}
          />
        </label>
        <output>{place && `${Math.round(place.fraction * 100)} % read`}</output>
      </header>
      <div className="reader">
        <PageturnReader
          file={file}
          url={file ? undefined : SAMPLE}
          locale="en"
          plugins={PLUGINS}
          settings={settings}
          onSettingsChange={setSettings}
          onProgress={(location, fraction) => setPlace({ location, fraction })}
        />
      </div>
      <p>The page goes on below the reader, and its keys stay with the page until you click into the book.</p>
    </div>
  );
}
