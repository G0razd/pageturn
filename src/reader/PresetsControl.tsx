import { useRef, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import {
  addPreset,
  applyPreset,
  cleanName,
  deletePreset,
  MAX_NAME,
  overwritePreset,
  presetChanged,
  renamePreset,
  restorePreset,
  type Preset,
} from "./presets.ts";
import type { SavedSettings } from "./settings.ts";
import { usePresets } from "./usePresets.ts";

function NameForm({
  label,
  action,
  initial,
  onSave,
  onCancel,
}: {
  label: string;
  action: string;
  initial: string;
  onSave(name: string): void;
  onCancel?(): void;
}) {
  const t = useT();
  const [name, setName] = useState(initial);
  return (
    <form
      className="pt-preset-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!cleanName(name)) return;
        onSave(name);
        setName("");
      }}
    >
      <input
        value={name}
        maxLength={MAX_NAME}
        aria-label={label}
        placeholder={label}
        autoFocus={initial !== ""}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !onCancel) return;
          event.stopPropagation();
          onCancel();
        }}
      />
      <button type="submit" disabled={!cleanName(name)}>
        {action}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          {t("export.cancel")}
        </button>
      )}
    </form>
  );
}

export interface DeletedPreset {
  preset: Preset;
  index: number;
}

export function PresetsControl({
  saved,
  deleted,
  onDeleted,
  onChange,
}: {
  saved: SavedSettings;
  deleted: DeletedPreset | null;
  onDeleted(deleted: DeletedPreset | null): void;
  onChange(patch: Partial<SavedSettings>): void;
}) {
  const t = useT();
  const [presets, changePresets] = usePresets();
  const [renaming, setRenaming] = useState<string | null>(null);
  const focusNext = useRef<string | null>(null);

  const takeFocus = (id: string) => (button: HTMLButtonElement | null) => {
    if (!button || focusNext.current !== id) return;
    focusNext.current = null;
    button.focus();
  };

  const closeRename = (id: string) => {
    focusNext.current = id;
    setRenaming(null);
  };

  const add = (name: string) => {
    const id = crypto.randomUUID();
    focusNext.current = id;
    changePresets((current) => addPreset(current, id, name, saved));
    onChange({ preset: id });
  };

  return (
    <div className="pt-presets">
      {presets.length === 0 && !deleted && <p className="pt-presets-intro">{t("presets.intro")}</p>}
      {presets.length > 0 && (
        <ul>
          {presets.map((preset, index) => {
            const inUse = preset.id === saved.preset;
            const changed = inUse && presetChanged(preset, saved);
            if (renaming === preset.id)
              return (
                <li key={preset.id}>
                  <NameForm
                    label={t("presets.name")}
                    action={t("presets.rename")}
                    initial={preset.name}
                    onSave={(name) => {
                      changePresets((current) => renamePreset(current, preset.id, name));
                      closeRename(preset.id);
                    }}
                    onCancel={() => closeRename(preset.id)}
                  />
                </li>
              );
            return (
              <li key={preset.id} className={inUse ? "active" : ""}>
                <button
                  ref={takeFocus(preset.id)}
                  className="pt-preset"
                  aria-pressed={inUse}
                  onClick={() => onChange(applyPreset(preset))}
                >
                  <strong dir="auto">{preset.name}</strong>
                  {inUse && <span>{t(changed ? "presets.changed" : "presets.inUse")}</span>}
                </button>
                <button
                  className="pt-icon-button"
                  aria-label={`${t("presets.rename")}: ${preset.name}`}
                  title={t("presets.rename")}
                  onClick={() => setRenaming(preset.id)}
                >
                  <Icon name="edit" />
                </button>
                <button
                  className="pt-icon-button"
                  aria-label={`${t("presets.delete")}: ${preset.name}`}
                  title={t("presets.delete")}
                  onClick={() => {
                    changePresets((current) => deletePreset(current, preset.id));
                    onDeleted({ preset, index });
                  }}
                >
                  <Icon name="trash" />
                </button>
                {changed && (
                  <button
                    className="pt-preset-update"
                    onClick={() => {
                      focusNext.current = preset.id;
                      changePresets((current) => overwritePreset(current, preset.id, saved));
                    }}
                  >
                    {t("presets.update")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div role="status">
        {deleted && (
          <p className="pt-presets-deleted">
            <span>{t("presets.deleted", { name: deleted.preset.name })}</span>
            <button
              key={deleted.preset.id}
              autoFocus
              onClick={() => {
                focusNext.current = deleted.preset.id;
                changePresets((current) => restorePreset(current, deleted.preset, deleted.index));
                onDeleted(null);
              }}
            >
              {t("presets.undo")}
            </button>
          </p>
        )}
      </div>
      <NameForm label={t("presets.newName")} action={t("presets.save")} initial="" onSave={add} />
    </div>
  );
}
