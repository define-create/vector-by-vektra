// Writes the demo's invented Club to lib/demo/demo-data.json (#74).
// Run it after changing lib/demo/generate.ts:  npx tsx scripts/demo/generate.ts
// It reads no database and no environment.

import { writeFileSync } from "fs";
import { join } from "path";
import { generateDemo } from "../../lib/demo/generate";

const demo = generateDemo();
const file = join(__dirname, "..", "..", "lib", "demo", "demo-data.json");
writeFileSync(file, JSON.stringify(demo) + "\n");
console.log(`Wrote ${demo.players.length} Players, ${demo.matches.length} Matches and ${demo.events.length} Events to ${file}`);
