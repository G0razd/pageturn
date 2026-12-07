import type { PointerEvent } from "react";

const SAMPLE_COVER = "/samples/alice-in-wonderland-cover.jpg";

const MAX_TILT = 14;

function tilt(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  event.currentTarget.style.setProperty("--tilt-x", `${(x * MAX_TILT * 2).toFixed(1)}deg`);
  event.currentTarget.style.setProperty("--tilt-y", `${(-y * MAX_TILT).toFixed(1)}deg`);
}

function untilt(event: PointerEvent<HTMLButtonElement>) {
  event.currentTarget.style.removeProperty("--tilt-x");
  event.currentTarget.style.removeProperty("--tilt-y");
}

export function HeroBook({ label, onOpen }: { label: string; onOpen(): void }) {
  return (
    <div className="pt-hero-art">
      <button
        className="pt-hero-book"
        onClick={onOpen}
        onPointerMove={tilt}
        onPointerLeave={untilt}
        aria-label={label}
        title={label}
      >
        <span className="pt-hero-book-float">
          <span className="pt-hero-book-body">
            <span className="pt-hero-book-back" />
            <span className="pt-hero-book-spine" />
            <span className="pt-hero-book-pages" />
            <span className="pt-hero-book-cover">
              <img src={SAMPLE_COVER} alt="" width={280} height={400} />
            </span>
          </span>
        </span>
        <span className="pt-hero-book-shadow" aria-hidden="true" />
      </button>
    </div>
  );
}
