import type { CSSProperties } from "react";
import type { Book, Location } from "../book/types.ts";
import { I18nProvider, useLocale, useT } from "../i18n/I18nProvider.tsx";
import { directionOf, type Locale } from "../i18n/locales.ts";
import { MESSAGES } from "../i18n/messages/all.ts";
import { registerMessages } from "../i18n/messages/index.ts";
import type { ReaderPlugin } from "../plugins/types.ts";
import { ProgressCard } from "../reader/LayoutProgress.tsx";
import { Reader } from "../reader/Reader.tsx";
import type { SavedSettings } from "../reader/settings.ts";
import { SettingsProvider } from "../reader/SettingsProvider.tsx";
import type { TopbarAction } from "../reader/topbar.ts";
import type { DownloadProxy } from "../remote/fetchBook.ts";
import { describeProgress } from "../remote/progress.ts";
import { OpeningFrame } from "../ui/OpeningScreen.tsx";
import { PasswordForm } from "../ui/PasswordForm.tsx";
import { useOpenBook, type BookSource, type Opening } from "./useOpenBook.ts";

export type ReaderAction = Exclude<TopbarAction, "share">;

export interface PageturnReaderProps extends BookSource {
  bookId?: string;
  title?: string;
  shadow?: boolean;
  initialLocation?: Location;
  plugins?: readonly ReaderPlugin[];
  locale?: Locale;
  settings?: Partial<SavedSettings>;
  hide?: readonly ReaderAction[];
  proxy?: DownloadProxy;
  className?: string;
  style?: CSSProperties;
  onOpen?(book: Book): void;
  onError?(error: Error): void;
  onProgress?(location: Location, fraction: number): void;
  onSettingsChange?(settings: SavedSettings): void;
  onBack?(): void;
}

registerMessages(MESSAGES);

const START: Location = { unit: 0, progress: 0 };
const bookKeys = new WeakMap<Book, number>();
let opened = 0;

function keyOf(book: Book) {
  const key = bookKeys.get(book) ?? ++opened;
  bookKeys.set(book, key);
  return key;
}

export function PageturnReader({ locale, settings, onSettingsChange, ...props }: PageturnReaderProps) {
  return (
    <I18nProvider locale={locale}>
      <SettingsProvider settings={settings} onChange={onSettingsChange}>
        <HostedReader {...props} />
      </SettingsProvider>
    </I18nProvider>
  );
}

function HostedReader({
  bookId,
  title,
  shadow,
  initialLocation = START,
  plugins,
  hide = [],
  className,
  style,
  onProgress,
  onBack,
  ...source
}: Omit<PageturnReaderProps, "locale" | "settings" | "onSettingsChange">) {
  const { locale } = useLocale();
  const opening = useOpenBook(source, source);
  return (
    <div
      className={`pageturn pt-host${className ? ` ${className}` : ""}`}
      style={style}
      lang={locale}
      dir={directionOf(locale)}
    >
      {opening.status === "ready" ? (
        <Reader
          key={keyOf(opening.book)}
          book={opening.book}
          bookId={bookId}
          title={title}
          shadow={shadow}
          onPageError={opening.onPageError}
          originalFile={opening.file}
          initial={initialLocation}
          plugins={plugins}
          hide={["share", ...hide]}
          contained
          onBack={onBack}
          onProgress={(location, fraction) => {
            onProgress?.(location, fraction);
          }}
        />
      ) : (
        <OpeningStatus opening={opening} />
      )}
    </div>
  );
}

function OpeningStatus({ opening }: { opening: Exclude<Opening, { status: "ready" }> }) {
  const t = useT();
  if (opening.status === "failed")
    return (
      <OpeningFrame contained>
        <p className="pt-error" role="alert">
          {opening.error.message}
        </p>
      </OpeningFrame>
    );
  if (opening.status === "locked")
    return (
      <OpeningFrame contained>
        <PasswordForm question={opening.question} takeFocus={false} />
      </OpeningFrame>
    );
  const downloading = opening.status === "downloading";
  return (
    <OpeningFrame contained>
      <ProgressCard
        text={downloading ? describeProgress(opening.loaded, opening.total) : `${t("app.openingBook")}…`}
        fraction={downloading && opening.total ? Math.min(1, opening.loaded / opening.total) : null}
      />
    </OpeningFrame>
  );
}
