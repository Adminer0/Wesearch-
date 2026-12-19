import { useEffect, useState } from "react";

const ASCII_SOURCE_PATH = "/assets/aistudio/ascii-art_ae47f326.txt";
const SKY_CHARS = new Set([" ", ".", ":", "-", "="]);

/**
 * Extracts only the mountain range silhouette (rows 28–52) from the attached ASCII art
 * by flood-filling sky characters from the top and upper side edges.
 */
function extractMountainsOnly(raw: string): string {
  const lines = raw.split(/\r?\n/);
  // Rows 28–52 (1-indexed) hold the mountain peaks and ridges without sky or lake reflection
  const slice = lines.slice(27, 52).map((line) => line.slice(3, 243));
  if (slice.length === 0) return "";

  const width = Math.max(...slice.map((l) => l.length));
  const height = slice.length;
  const grid = slice.map((l) => l.padEnd(width, " ").split(""));
  const visited = Array.from({ length: height }, () => new Array<boolean>(width).fill(false));
  const stack: Array<[number, number]> = [];

  const enqueue = (y: number, x: number) => {
    if (
      y >= 0 &&
      y < height &&
      x >= 0 &&
      x < width &&
      !visited[y][x] &&
      SKY_CHARS.has(grid[y][x])
    ) {
      visited[y][x] = true;
      stack.push([y, x]);
    }
  };

  for (let x = 0; x < width; x++) {
    enqueue(0, x);
  }
  for (let y = 0; y < Math.min(14, height); y++) {
    enqueue(y, 0);
    enqueue(y, width - 1);
  }

  while (stack.length > 0) {
    const [y, x] = stack.pop()!;
    grid[y][x] = " ";
    enqueue(y + 1, x);
    enqueue(y - 1, x);
    enqueue(y, x + 1);
    enqueue(y, x - 1);
  }

  return grid.map((row) => row.join("")).join("\n");
}

interface MountainBackdropProps {
  sidebarCollapsed: boolean;
  fullWidth?: boolean;
  positioning?: "fixed" | "absolute";
}

export function MountainBackdrop({
  sidebarCollapsed,
  fullWidth = false,
  positioning = "fixed",
}: MountainBackdropProps) {
  const [mountains, setMountains] = useState<string>("");

  useEffect(() => {
    let active = true;
    fetch(ASCII_SOURCE_PATH)
      .then((res) => (res.ok ? res.text() : ""))
      .then((text) => {
        if (!active || !text) return;
        setMountains(extractMountainsOnly(text));
      })
      .catch(() => {
        // Keep background gracefully empty if asset fails to load
      });
    return () => {
      active = false;
    };
  }, []);

  if (!mountains) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${positioning} bottom-0 left-0 right-0 z-0 overflow-hidden flex justify-center items-end transition-[left] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        fullWidth ? "md:left-0" : sidebarCollapsed ? "md:left-[64px]" : "md:left-[248px]"
      }`}
      style={{
        WebkitMaskImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.22) 90%, rgba(0,0,0,0) 100%)",
        maskImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.22) 90%, rgba(0,0,0,0) 100%)",
      }}
    >
      <pre
        className="font-mono text-[#17191D]/[0.13] md:text-[#17191D]/[0.20] whitespace-pre leading-[1.06] tracking-[0.015em] m-0 pb-2 text-left shrink-0"
        style={{
          fontSize: "clamp(7px, 0.98vw, 14px)",
        }}
      >
        {mountains}
      </pre>
    </div>
  );
}
