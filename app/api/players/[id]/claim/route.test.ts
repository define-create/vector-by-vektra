/**
 * POST /api/players/[id]/claim no longer claims (#70): a Claim needs an
 * Invite or an Admin. A screen from before still gets a clear answer.
 */

import { POST } from "./route";

it("refuses, saying a Claim needs an Invite", async () => {
  const res = await POST();

  expect(res.status).toBe(410);
  expect((await res.json()).error).toBe(
    "Claiming a Player now needs an Invite. Ask someone you played with, or an Admin, for your Invite.",
  );
});
