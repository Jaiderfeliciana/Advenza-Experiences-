import type { CSSProperties } from "react";

/** Red dot-grid glow. The Motion component makes it follow the pointer. */
export default function Dots({ x, y }: { x: string; y: string }) {
  return (
    <div className="dots" aria-hidden="true" style={{ "--dx": x, "--dy": y } as CSSProperties}>
      <i className="b" />
      <i className="a" />
    </div>
  );
}
