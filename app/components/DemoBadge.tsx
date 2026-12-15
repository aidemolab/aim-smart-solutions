import type { DemoBadgeKind } from "@/lib/demos";
import type { JourneyStatus } from "@/lib/journey";

const CLASS: Record<DemoBadgeKind | JourneyStatus, string> = {
  Live: "is-live",
  "Illustrative data": "is-illustrative",
  // Journey pages ("See it working"): the same colours, plus grey for "In development".
  "Working demo": "is-live",
  "Concept with sample data": "is-illustrative",
  "In development": "is-dev",
};

// Every demo must show one of these badges (see CLAUDE.md).
export default function DemoBadge({ kind }: { kind: DemoBadgeKind | JourneyStatus }) {
  return <span className={`demo-badge ${CLASS[kind]}`}>{kind}</span>;
}
