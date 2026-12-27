// Honours and the Badges shown with Players' names (#90).
//
// An Admin of a Club gives a Member of that Club an Honour chosen from
// Vector's list, with an optional personal note. Admins can't make up their
// own: the list is added by migrations. It shows next to the Player's name in
// that Club only, until an Admin takes it back. A Player holds each Honour
// once in a Club, and a one-holder Honour (such as Club Champion) moves when
// it's given to someone new. A Badge given with no Club (the Founders Honour,
// #91) shows in every Club. Admins can't give Achievements: they're earned.
//
// A Player chooses which 2 of their Badges show beside their name (#111). In
// each Club the chosen ones that show there come first, and list order fills
// any slot left. A taken-back Badge no longer counts as chosen.

import type { BadgeKind, Prisma } from "@/app/generated/prisma/client";
import { isCurrentMember } from "@/lib/services/members";

type Db = Pick<Prisma.TransactionClient, "badge" | "givenBadge" | "clubMember" | "auditEvent">;
type GivenDb = Pick<Prisma.TransactionClient, "givenBadge">;

export const HONOUR_NOTE_MAX = 140;

/** At most this many Badges beside a name, so long names keep their room: also how many a Player can choose. */
export const BADGES_BESIDE_A_NAME = 2;

/** An Honour on Vector's list, that an Admin can give. */
export interface Honour {
  id: string;
  name: string;
  description: string | null;
  /** One Player holds it in a Club at a time. */
  oneHolder: boolean;
}

/** Vector's list of Honours that Admins can give, in the order Badges show. */
export async function honoursList(db: Pick<Prisma.TransactionClient, "badge">): Promise<Honour[]> {
  const badges = await db.badge.findMany({ where: { kind: "honour", adminsCanGive: true } });
  return badges
    .sort((a, b) => a.position - b.position)
    .map((b) => ({ id: b.id, name: b.name, description: b.description, oneHolder: b.oneHolder }));
}

export interface HonourGift {
  clubId: string;
  playerId: string;
  /** The Honour on the list. */
  badgeId: string;
  note: string | null;
  byUserId: string;
}

export type GiveHonourResult = "given" | "not_member" | "not_on_list" | "already_held";

/**
 * Gives the Honour. Refused for a Player who isn't a Member of the Club now,
 * a Badge that isn't on the list, or an Honour they already hold there. A
 * one-holder Honour is taken back from whoever held it in the Club.
 */
export async function giveHonour(db: Db, gift: HonourGift, now: Date): Promise<GiveHonourResult> {
  const { clubId, playerId, badgeId, note, byUserId } = gift;
  if (!(await isCurrentMember(db, clubId, playerId))) return "not_member";
  const badge = await db.badge.findFirst({ where: { id: badgeId, kind: "honour", adminsCanGive: true } });
  if (!badge) return "not_on_list";
  const held = await db.givenBadge.findFirst({ where: { playerId, badgeId, clubId, takenBackAt: null } });
  if (held) return "already_held";

  if (badge.oneHolder) {
    const holders = await db.givenBadge.findMany({ where: { badgeId, clubId, takenBackAt: null } });
    for (const h of holders) await takeBack(db, { ...h, badge }, byUserId, now);
  }
  await db.givenBadge.create({ data: { playerId, badgeId, clubId, note, givenByUserId: byUserId, givenAt: now } });
  await db.auditEvent.create({
    data: {
      entityType: "Player", entityId: playerId, actionType: "give_honour", adminUserId: byUserId, clubId,
      metadata: { name: badge.name },
    },
  });
  return "given";
}

/** Takes back a given badge, with an Audit Log entry. */
/**
 * Takes back a given badge, in the Audit Log as well. A merge takes back the
 * ones that would clash where they land: `byMerge`, logged in the Club they
 * landed in, by the Admin who merged, if any.
 */
async function takeBack(
  db: Pick<Db, "givenBadge" | "auditEvent">,
  given: { id: string; playerId: string; clubId: string | null; badge: { name: string } },
  byUserId: string | null,
  now: Date,
  byMerge = false,
) {
  await db.givenBadge.update({ where: { id: given.id }, data: { takenBackAt: now, takenBackByUserId: byUserId } });
  await db.auditEvent.create({
    data: {
      entityType: "Player", entityId: given.playerId, actionType: "take_back_honour", adminUserId: byUserId,
      clubId: given.clubId, metadata: byMerge ? { name: given.badge.name, byMerge } : { name: given.badge.name },
    },
  });
}

export interface HonourTakeBack {
  /** The given badge. */
  id: string;
  clubId: string;
  byUserId: string;
}

/** Takes back an Honour given in the Club. False when there's none to take back there. */
export async function takeBackHonour(db: Db, { id, clubId, byUserId }: HonourTakeBack, now: Date): Promise<boolean> {
  const given = await db.givenBadge.findFirst({
    where: { id, clubId, takenBackAt: null, badge: { kind: "honour", adminsCanGive: true } },
    include: { badge: true },
  });
  if (!given) return false;
  await takeBack(db, given, byUserId, now);
  return true;
}

/**
 * Before a merge moves given badges, takes back the ones that would clash
 * where they land: a second of the same Badge for one Player in one Club, or
 * a second holder of a one-holder Honour. What's already there stays.
 * `into` is the kept Player (a Player merge) or the kept Club (a Club merge).
 */
export async function takeBackClashes(
  db: Pick<Db, "givenBadge" | "auditEvent">,
  moving: Prisma.GivenBadgeWhereInput,
  into: { playerId: string } | { clubId: string },
  byUserId: string | null,
  now: Date,
): Promise<void> {
  const [movingRows, staying] = await Promise.all([
    db.givenBadge.findMany({ where: { ...moving, takenBackAt: null }, include: { badge: true } }),
    db.givenBadge.findMany({ where: { ...into, takenBackAt: null } }),
  ]);
  for (const m of movingRows) {
    const landed = { ...m, ...into };
    const clash = staying.some(
      (s) =>
        s.badgeId === m.badgeId && s.clubId === landed.clubId && (s.playerId === landed.playerId || m.badge.oneHolder),
    );
    if (clash) await takeBack(db, landed, byUserId, now, true);
  }
}

export interface GivenHonour {
  id: string;
  /** The Honour on the list, which picks its drawing. */
  badgeId: string;
  playerId: string;
  playerName: string;
  name: string;
  note: string | null;
  givenAt: string;
}

/** The Honours given in the Club and not taken back, newest first, for its Admins. */
export async function honoursIn(db: GivenDb, clubId: string): Promise<GivenHonour[]> {
  const given = await db.givenBadge.findMany({
    where: { clubId, takenBackAt: null, badge: { kind: "honour" } },
    include: { badge: true, player: true },
  });
  return given
    .sort((a, b) => b.givenAt.getTime() - a.givenAt.getTime())
    .map((g) => ({
      id: g.id,
      badgeId: g.badgeId,
      playerId: g.playerId,
      playerName: g.player.displayName,
      name: g.badge.name,
      note: g.note,
      givenAt: g.givenAt.toISOString(),
    }));
}

/** A Badge as it's shown beside a name: drawn by its id, in its kind's colour. */
export interface ShownBadge {
  id: string;
  kind: BadgeKind;
  name: string;
  description: string | null;
  /** The Club it was given in; null when it shows in every Club. */
  clubName: string | null;
}

/** Given badges in the list's order, then oldest first. */
function inListOrder<T extends { givenAt: Date; badge: { position: number } }>(given: T[]): T[] {
  return [...given].sort((a, b) => a.badge.position - b.badge.position || a.givenAt.getTime() - b.givenAt.getTime());
}

/** Given badges in the order Badges show: the chosen ones first, oldest choice first, then list order. */
function inShowingOrder<T extends { givenAt: Date; chosenAt: Date | null; badge: { position: number } }>(given: T[]): T[] {
  const chosen = given.filter((g) => g.chosenAt).sort((a, b) => a.chosenAt!.getTime() - b.chosenAt!.getTime());
  return [...chosen, ...inListOrder(given.filter((g) => !g.chosenAt))];
}

/**
 * The Badges each Player shows in the Club: given there, or with no Club, and
 * not taken back. The ones they chose first, then the list's order, each once.
 */
export async function badgesShownIn(
  db: GivenDb,
  clubId: string,
  playerIds: string[],
): Promise<Map<string, ShownBadge[]>> {
  const shown = new Map<string, ShownBadge[]>();
  if (playerIds.length === 0) return shown;
  const given = await db.givenBadge.findMany({
    where: { playerId: { in: playerIds }, takenBackAt: null, OR: [{ clubId: null }, { clubId }] },
    include: { badge: true, club: true },
  });
  for (const g of inShowingOrder(given)) {
    const mine = shown.get(g.playerId) ?? [];
    if (!mine.some((b) => b.id === g.badge.id)) {
      mine.push({ id: g.badge.id, kind: g.badge.kind, name: g.badge.name, description: g.badge.description, clubName: g.club?.name ?? null });
    }
    shown.set(g.playerId, mine);
  }
  return shown;
}

/** A Badge a Player holds, as they see it on their Profile. */
export interface HeldBadge extends ShownBadge {
  /** The given badge's own id: this Player's holding of the Badge. */
  givenId: string;
  note: string | null;
  /** They chose to show it beside their name. */
  chosen: boolean;
}

/** The Badges a Player holds in every Club, with the notes that came with them, in the list's order. */
export async function badgesHeldBy(db: GivenDb, playerId: string): Promise<HeldBadge[]> {
  const given = await db.givenBadge.findMany({
    where: { playerId, takenBackAt: null },
    include: { badge: true, club: true },
  });
  return inListOrder(given).map((g) => ({
    givenId: g.id,
    id: g.badge.id,
    kind: g.badge.kind,
    name: g.badge.name,
    description: g.badge.description,
    clubName: g.club?.name ?? null,
    note: g.note,
    chosen: Boolean(g.chosenAt),
  }));
}

export interface BadgeChoice {
  /** The signed-in Player, who must hold the given badge. */
  playerId: string;
  givenId: string;
  /** Show it beside their name, or stop showing it. */
  show: boolean;
  /** The chosen given badge to stop showing in its place, when both places are taken. */
  swapOutGivenId: string | null;
}

export type ChooseBadgeResult = "chosen" | "stopped" | "not_found" | "swap_needed" | "swap_not_chosen";

type ChooseDb = GivenDb & Pick<Prisma.TransactionClient, "$queryRaw">;

/**
 * Chooses a Badge the Player holds to show beside their name, or stops
 * showing it. Not found for one they don't hold or that's taken back. With
 * both places taken, a choice needs one of the two to swap out, and the swap
 * is one step. Run it in a transaction: the Player's row is locked, so two
 * choices at once can't take three places.
 */
export async function chooseBadge(db: ChooseDb, choice: BadgeChoice, now: Date): Promise<ChooseBadgeResult> {
  const { playerId, givenId, show, swapOutGivenId } = choice;
  await db.$queryRaw`SELECT id FROM "Player" WHERE id = ${playerId} FOR UPDATE`;
  const given = await db.givenBadge.findFirst({ where: { id: givenId, playerId, takenBackAt: null } });
  if (!given) return "not_found";
  if (!show) {
    await db.givenBadge.update({ where: { id: givenId }, data: { chosenAt: null } });
    return "stopped";
  }
  if (given.chosenAt) return "chosen";

  const chosen = await db.givenBadge.findMany({ where: { playerId, takenBackAt: null, chosenAt: { not: null } } });
  if (swapOutGivenId !== null) {
    if (!chosen.some((c) => c.id === swapOutGivenId)) return "swap_not_chosen";
    await db.givenBadge.update({ where: { id: swapOutGivenId }, data: { chosenAt: null } });
  } else if (chosen.length >= BADGES_BESIDE_A_NAME) {
    return "swap_needed";
  }
  await db.givenBadge.update({ where: { id: givenId }, data: { chosenAt: now } });
  return "chosen";
}
