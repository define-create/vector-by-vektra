import {
  blankDraft,
  clearScore,
  clearSlot,
  fillNext,
  isFinished,
  isFixed,
  nameQuestion,
  nextScoreTeam,
  nextPicks,
  nextSlot,
  resultLine,
  savedLine,
  scoreTeamFor,
  slotLabel,
  setScore,
  spotLabel,
  switchRecordingFor,
  targetSlot,
  fillSlot,
  teamNames,
  toBatchMatch,
  winner,
  type Draft,
  type DraftPlayer,
} from "./draft";

const p = (name: string): DraftPlayer => ({ kind: "player", id: `id-${name}`, name });
const fill = (draft: Draft, ...names: string[]) => names.reduce((d, n) => fillNext(d, p(n)), draft);

describe("blankDraft", () => {
  it("fixes the Recorder in the first slot with Me", () => {
    const d = blankDraft("me", "Sam");
    expect(d.slots).toEqual([{ kind: "me", name: "Sam" }, null, null, null]);
    expect(isFixed(d, 0)).toBe(true);
    expect(nextSlot(d)).toBe(1);
  });

  it("leaves all four slots empty with Others", () => {
    const d = blankDraft("others", "Sam");
    expect(d.slots).toEqual([null, null, null, null]);
    expect(isFixed(d, 0)).toBe(false);
    expect(nextSlot(d)).toBe(0);
  });
});

describe("fillNext", () => {
  it("fills partner, then both opponents, strictly in order", () => {
    const d = fill(blankDraft("me", "Sam"), "Jordan", "Riley", "Casey");
    expect(teamNames(d, 0)).toBe("Sam & Jordan");
    expect(teamNames(d, 1)).toBe("Riley & Casey");
    expect(nextSlot(d)).toBe(-1);
  });

  it("fills Team 1 before Team 2 with Others", () => {
    const d = fill(blankDraft("others", "Sam"), "A", "B", "C", "D");
    expect(teamNames(d, 0)).toBe("A & B");
    expect(teamNames(d, 1)).toBe("C & D");
  });

  it("fills a cleared slot next, not the one after the last filled", () => {
    let d = fill(blankDraft("me", "Sam"), "Jordan", "Riley");
    d = clearSlot(d, 1);
    d = fillNext(d, p("Casey"));
    expect(teamNames(d, 0)).toBe("Sam & Casey");
  });

  it("doesn't add someone already in the Match", () => {
    const d = fill(blankDraft("me", "Sam"), "Jordan", "Jordan");
    expect(nextSlot(d)).toBe(2);
  });

  it("doesn't add the same new name twice, ignoring case and spaces", () => {
    let d = fillNext(blankDraft("me", "Sam"), { kind: "new", name: "Zed Ray" });
    d = fillNext(d, { kind: "new", name: " zed  ray" });
    expect(nextSlot(d)).toBe(2);
  });
});

describe("clearSlot", () => {
  it("never clears the Recorder with Me", () => {
    const d = blankDraft("me", "Sam");
    expect(clearSlot(d, 0)).toBe(d);
  });
});

describe("switchRecordingFor", () => {
  it("to Others empties the Recorder's slot and keeps the rest", () => {
    const d = switchRecordingFor(fill(blankDraft("me", "Sam"), "Jordan"), "others", "Sam");
    expect(d.slots).toEqual([null, p("Jordan"), null, null]);
    expect(nextSlot(d)).toBe(0);
  });

  it("to Me puts the Recorder in the first slot, in place of whoever was there", () => {
    const d = switchRecordingFor(fill(blankDraft("others", "Sam"), "A", "B", "C"), "me", "Sam");
    expect(d.slots).toEqual([{ kind: "me", name: "Sam" }, p("B"), p("C"), null]);
  });
});

describe("scores", () => {
  it("asks Team 1 first, then Team 2", () => {
    let d = blankDraft("me", "Sam");
    expect(nextScoreTeam(d)).toBe(0);
    d = setScore(d, 0, 11);
    expect(nextScoreTeam(d)).toBe(1);
    d = setScore(d, 1, 7);
    expect(nextScoreTeam(d)).toBeNull();
    expect(nextScoreTeam(clearScore(d, 0))).toBe(0);
  });

  it("names the winner, or a tie", () => {
    const d = fill(blankDraft("me", "Sam"), "Jordan", "Riley", "Casey");
    expect(winner(d)).toBeNull();
    expect(winner(setScore(setScore(d, 0, 11), 1, 7))).toBe(0);
    expect(winner(setScore(setScore(d, 0, 9), 1, 11))).toBe(1);
    expect(winner(setScore(setScore(d, 0, 10), 1, 10))).toBe("tie");
  });

  it("is finished with four Players and both scores", () => {
    const d = fill(blankDraft("me", "Sam"), "Jordan", "Riley", "Casey");
    expect(isFinished(d)).toBe(false);
    expect(isFinished(setScore(setScore(d, 0, 11), 1, 7))).toBe(true);
  });
});

describe("resultLine", () => {
  it("puts the winner first", () => {
    const d = setScore(setScore(fill(blankDraft("me", "Sam"), "Jordan", "Riley", "Casey"), 0, 7), 1, 11);
    expect(resultLine(d)).toBe("Riley & Casey beat Sam & Jordan 11–7");
  });
});

describe("nameQuestion", () => {
  it("asks for a partner, then two opponents, with Me", () => {
    let d = blankDraft("me", "Sam");
    expect(nameQuestion(d)).toEqual({ question: "Who's your partner?", hint: null });
    d = fill(d, "Jordan");
    expect(nameQuestion(d)).toEqual({ question: "Who did you play?", hint: "Pick two · first" });
    d = fill(d, "Riley");
    expect(nameQuestion(d)).toEqual({ question: "Who did you play?", hint: "Pick two · second" });
  });

  it("asks who played, then who they played, with Others", () => {
    let d = blankDraft("others", "Sam");
    expect(nameQuestion(d)).toEqual({ question: "Who played?", hint: "Pick two · first" });
    d = fill(d, "A", "B");
    expect(nameQuestion(d)).toEqual({ question: "Who did they play?", hint: "Pick two · first" });
  });
});

describe("toBatchMatch", () => {
  it("sends the Recorder as me, Players by id and a new name as confirmed", () => {
    let d = fill(blankDraft("me", "Sam"), "Jordan", "Riley");
    d = fillNext(d, { kind: "new", name: "Zed" });
    d = setScore(setScore(d, 0, 11), 1, 5);
    expect(toBatchMatch(d, false)).toEqual({
      team1: [{ me: true }, { playerId: "id-Jordan" }],
      team2: [{ playerId: "id-Riley" }, { name: "Zed", confirmed: true }],
      score: { team1: 11, team2: 5 },
      keep: false,
    });
  });
});

describe("scoreTeamFor (Tray)", () => {
  const full = fill(blankDraft("me", "Sam"), "Jordan", "Riley", "Casey");

  it("starts with Team 1 and moves to the other Team by itself", () => {
    expect(scoreTeamFor(full, null)).toBe(0);
    expect(scoreTeamFor(setScore(full, 0, 11), null)).toBe(1);
    expect(scoreTeamFor(setScore(full, 0, 11), 0)).toBe(1);
  });

  it("follows the score box tapped while it's empty", () => {
    expect(scoreTeamFor(full, 1)).toBe(1);
    expect(scoreTeamFor(setScore(full, 1, 7), 1)).toBe(0);
  });

  it("is null once both scores are in", () => {
    expect(scoreTeamFor(setScore(setScore(full, 0, 11), 1, 7), 1)).toBeNull();
  });
});

describe("slotLabel (Tray)", () => {
  it("says Partner and Opponent with Me, Player and Opponent with Others", () => {
    const me = blankDraft("me", "Sam");
    const others = blankDraft("others", "Sam");
    expect([1, 2, 3].map((s) => slotLabel(me, s))).toEqual(["Partner", "Opponent", "Opponent"]);
    expect([0, 1, 2, 3].map((s) => slotLabel(others, s))).toEqual(["Player", "Player", "Opponent", "Opponent"]);
  });
});

describe("the Court's spots (#151)", () => {
  it("says Partner and Opponent with Me, and Player for all four with Others", () => {
    const me = blankDraft("me", "Sam");
    const others = blankDraft("others", "Sam");
    expect([1, 2, 3].map((s) => spotLabel(me, s))).toEqual(["Partner", "Opponent", "Opponent"]);
    expect([0, 1, 2, 3].map((s) => spotLabel(others, s))).toEqual(["Player", "Player", "Player", "Player"]);
  });

  it("fills the spot tapped while it's empty, otherwise the first empty spot", () => {
    const d = fill(blankDraft("me", "Sam"), "Jordan");
    expect(targetSlot(d, 3)).toBe(3);
    expect(targetSlot(d, 1)).toBe(2); // Jordan is in it
    expect(targetSlot(d, null)).toBe(2);
    expect(targetSlot(fill(d, "Riley", "Casey"), 3)).toBe(-1);
  });

  it("puts a Player in a chosen empty spot, once", () => {
    const d = fillSlot(blankDraft("me", "Sam"), 3, p("Casey"));
    expect(d.slots[3]).toEqual(p("Casey"));
    expect(nextSlot(d)).toBe(1);
    expect(fillSlot(d, 1, p("Casey"))).toBe(d); // already in the Match
    expect(fillSlot(d, 3, p("Riley"))).toBe(d); // the spot is taken
    expect(fillSlot(d, 0, p("Riley"))).toBe(d); // the Recorder's
  });

  it("asks the question of the spot being filled", () => {
    const d = blankDraft("me", "Sam");
    expect(nameQuestion(d, 3)?.question).toBe("Who did you play?");
    expect(nameQuestion(d, 1)?.question).toBe("Who's your partner?");
    expect(nameQuestion(blankDraft("others", "Sam"), 2)?.question).toBe("Who did they play?");
  });
});

describe("savedLine (#150)", () => {
  const four = fill(blankDraft("me", "Riley"), "Jo", "Lee", "Sam");

  it("reads from the Recorder's side with Me, their score first", () => {
    expect(savedLine(setScore(setScore(four, 0, 11), 1, 7))).toBe("beat Lee & Sam 11–7");
    expect(savedLine(setScore(setScore(four, 0, 9), 1, 11))).toBe("lost to Lee & Sam 9–11");
  });

  it("names both Teams, the winner first, with Others", () => {
    const others = setScore(setScore(fill(blankDraft("others", "Sam"), "Riley", "Jo", "Lee", "Sam"), 0, 7), 1, 11);
    expect(savedLine(others)).toBe("Lee & Sam beat Riley & Jo 11–7");
  });
});

describe("nextPicks (#150)", () => {
  const saved = setScore(setScore(fill(blankDraft("me", "Riley"), "Jo", "Lee", "Sam"), 0, 11), 1, 7);
  const line = (d: Draft) => `${teamNames(d, 0)} vs ${teamNames(d, 1)}`;

  it("offers the same four, then partners swapped both ways, with no score", () => {
    const picks = nextPicks(saved, []);
    expect(picks.map((x) => [x.name, line(x.draft)])).toEqual([
      ["Same four", "Riley & Jo vs Lee & Sam"],
      ["Swap partners", "Riley & Lee vs Jo & Sam"],
      ["Swap partners", "Riley & Sam vs Jo & Lee"],
    ]);
    for (const x of picks) {
      expect(x.draft.scores).toEqual([null, null]);
      expect(x.draft.recordingFor).toBe("me");
      expect(x.draft.slots[0]).toEqual({ kind: "me", name: "Riley" });
    }
  });

  it("keeps Recording for Others, with nobody fixed", () => {
    const others = setScore(setScore(fill(blankDraft("others", "Sam"), "Ash", "Bo", "Kit", "Max"), 0, 11), 1, 4);
    expect(nextPicks(others, []).map((x) => line(x.draft))).toEqual([
      "Ash & Bo vs Kit & Max",
      "Ash & Kit vs Bo & Max",
      "Ash & Max vs Bo & Kit",
    ]);
    expect(nextPicks(others, [])[1]!.draft.recordingFor).toBe("others");
  });

  it("brings back a new name as the Player the save made of it", () => {
    let d = fillNext(fill(blankDraft("me", "Riley"), "Jo", "Lee"), { kind: "new", name: "Sam Rivera" });
    d = setScore(setScore(d, 0, 11), 1, 7);
    const [same] = nextPicks(d, [{ id: "new-7", displayName: "Sam Rivera" }]);
    expect(same!.draft.slots[3]).toEqual({ kind: "player", id: "new-7", name: "Sam Rivera" });
  });
});
