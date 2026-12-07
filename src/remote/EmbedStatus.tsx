import "./remote.css";

export function EmbedStatus({ busy, error }: { busy: string | null; error: string | null }) {
  return (
    <div className="pt-opening">
      <div className="pt-embed-status">
        {busy && (
          <p className="pt-status" role="status">
            <span className="pt-spinner" aria-hidden="true" /> {busy}
          </p>
        )}
        {error && (
          <p className="pt-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
