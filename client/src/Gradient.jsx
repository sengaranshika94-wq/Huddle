import * as React from "react";
import { mount } from "./fabricui/mount.js";
import { GradientEngine } from "./fabricui/gradient-engine.js";
import "./gradient.css";

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export const GRADIENT_COLORS = {
  blue: ["#0b2a5e", "#2f74d6", "#bfe0ff"],
  violet: ["#2a0b5e", "#7b45e6", "#e2ccff"],
  rose: ["#4a0626", "#e0457b", "#ffd0e2"],
  ember: ["#4a1205", "#e2581f", "#ffd6ad"],
  mint: ["#03302b", "#18b89f", "#c6fff1"],
  mono: ["#1c1c1c", "#8a8a8a", "#f4f4f4"],
};

export function Gradient({
  variant = "glass",
  prism = false,
  speed = 1,
  dither = 0.3,
  interactive = true,
  paused = false,
  colors,
  className,
  children,
  ...props
}) {
  const root = React.useRef(null);
  const engine = React.useRef(null);
  const colorKey = colors?.join(",");

  useIsoLayoutEffect(() => {
    const mounted = mount(() => new GradientEngine(root.current, {
      variant, prism, speed, dither, interactive, paused, colors,
    }));
    engine.current = mounted.instance;
    return () => {
      engine.current = null;
      mounted.dispose();
    };
  }, []);

  useIsoLayoutEffect(() => {
    engine.current?.set({ variant, prism, speed, dither, interactive, paused, colors });
  }, [variant, prism, speed, dither, interactive, paused, colorKey]);

  return (
    <div
      ref={root}
      className={["fui fui-gradient grad", className].filter(Boolean).join(" ")}
      data-variant={variant}
      {...props}
    >
      <canvas className="grad__canvas" aria-hidden="true" />
      {children}
    </div>
  );
}

export default Gradient;
