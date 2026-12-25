import { getCommandData, type CommandFilter, type CommandData } from "@/lib/services/command";
import { DriverTile } from "@/components/command/DriverTile";
import { ExampleTag } from "@/components/command/ExampleTag";
import { METRIC_INFO, pct, signedFixed, ciToFormState } from "./helpers";

export default async function DriversGrid({
  userId,
  filter,
  previewOverride,
}: {
  userId: string;
  filter?: CommandFilter;
  previewOverride?: CommandData;
}) {
  const data = previewOverride ?? (await getCommandData(userId, filter));
  return <DriversGridView data={data} example={previewOverride !== undefined} />;
}

/** The card itself, for data from any source: the demo shows it too (#74). */
export function DriversGridView({ data, example = false }: { data: CommandData; example?: boolean }) {
  const formState = ciToFormState(data.compoundingIndex);

  return (
    <div className="px-5 pb-3">
      <div className="flex items-center gap-2 mb-2">
        <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Key Drivers</p>
        {example && <ExampleTag />}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <DriverTile
          label="Win Rate"
          value={pct(data.winPct, 0)}
          delta={data.driverDeltas.winRateDelta !== null ? data.driverDeltas.winRateDelta * 100 : null}
          deltaUnit="%"
          history={data.driverHistory.winRateHistory}
          highlighted={data.dominantDriver === "winRate"}
          info={METRIC_INFO.winPct}
        />
        <DriverTile
          label="Form"
          value={formState.label}
          valueColor={formState.colorClass}
          secondaryValue={signedFixed(data.compoundingIndex)}
          delta={data.driverDeltas.ciDelta}
          history={data.driverHistory.ciHistory}
          highlighted={data.dominantDriver === "ci"}
          info={METRIC_INFO.ci}
        />
        <DriverTile
          label="Stability"
          value={signedFixed(data.driftScore)}
          delta={data.driverDeltas.driftDelta}
          history={data.driverHistory.driftHistory}
          highlighted={data.dominantDriver === "drift"}
          info={METRIC_INFO.drift}
        />
      </div>
    </div>
  );
}
