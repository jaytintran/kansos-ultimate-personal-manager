import type { CompassNorthStarKey } from "../../../types";

export type CompassSelection =
  | { kind: "meaning" }
  | { kind: "north-star"; key: CompassNorthStarKey }
  | { kind: "code-card"; id: string }
  | { kind: "feedback"; id: string }
  | { kind: "strategies" };
