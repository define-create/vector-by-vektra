import { getCommandData, type CommandData } from "@/lib/services/command";
import { DriverTile } from "@/components/command/DriverTile";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { METRIC_INFO, pct, signedFixed, ciToFormState } from "./helpers";

export default async function DriversGrid({ userId }: { userId: string }) {
  const data = await getCommandData(userId);
  return <DriversGridView data={data} />;
}

/**
 * Key Drivers, one card with three columns and one ⓘ for the three (#139). For data from any
 * source: the Demo shows it too.
 */
export function DriversGridView({ data }: { data: CommandData }) {
  const formState = ciToFormState(data.compoundingIndex);

  return (
    <section aria-labelledby="key-drivers" className="px-5 pt-6">
      <div className="mb-2.5 flex items-center gap-1.5">
        <p id="key-drivers" className="text-label text-meta">Key Drivers</p>
        <MetricInfoSheet metric={METRIC_INFO.keyDrivers} />
      </div>
      <div className="card flex divide-x divide-hairline p-0">
        <DriverTile
          label="Win Rate"
          value={pct(data.winPct, 0)}
          delta={data.driverDeltas.winRateDelta !== null ? data.driverDeltas.winRateDelta * 100 : null}
          deltaUnit="%"
        />
        <DriverTile
          label="Form"
          value={formState.label}
          valueColor={formState.colorClass}
          delta={data.driverDeltas.ciDelta}
        />
        <DriverTile
          label="Stability"
          value={signedFixed(data.driftScore)}
          delta={data.driverDeltas.driftDelta}
        />
      </div>
    </section>
  );
}
