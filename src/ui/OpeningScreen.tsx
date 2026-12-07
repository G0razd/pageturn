import { ProgressCard } from "../reader/LayoutProgress.tsx";

export function OpeningScreen({ text, fraction = null }: { text: string; fraction?: number | null }) {
  return (
    <main className="pt-opening">
      <ProgressCard text={text} fraction={fraction} />
    </main>
  );
}
