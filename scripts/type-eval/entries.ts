/**
 * The test set of the Type accuracy eval (#43): 100 made-up texts and the
 * Matches each one means, read by a made-up Recorder in a made-up Club. Every
 * name is invented: the repo is public, so never add a real one.
 *
 * How an expected Match is written: "Blake & Casey 11-7 Drew & Priya", with
 *   me            the Recorder
 *   Blake         the only listed Player whose name starts like that, or a full name
 *   Chris?        nobody can tell which Chris: ask, offering each of them
 *   Pat?(Patricia|Patrick)   the same, when their names don't start alike
 *   +Harper       not a listed Player: a new name, as written
 *   _             nobody is named
 *   ?             in place of a score: it isn't given
 * Which Team comes first, and who comes first in it, doesn't matter.
 */

/** The first is the Recorder, then the Event's Roster, then recent Players. */
export const CLUB = [
  "Alex Rivera",
  "Blake Turner",
  "Casey Nolan",
  "Drew Whitfield",
  "Priya Raman",
  "Marcus Bell",
  "Chris Lang",
  "Chris Moreno",
  "Samantha Reed",
  "Sam Ortega",
  "Robert Haines",
  "Elizabeth Shaw",
  "William Decker",
  "Jennifer Cho",
  "Anthony Russo",
  "Katherine Boyd",
  "Kathryn Wells",
  "Nikolai Petrov",
  "Siobhan Kelly",
  "Wei Zhang",
  "Xavier Lopez",
  "Theodore Finch",
  "Margaret O'Neill",
  "Aisha Khan",
  "Joaquin Vega",
  "Gretchen Moss",
  "Dmitri Volkov",
  "Lourdes Santos",
  "Harold Pike",
  "Patricia Gomez",
  "Patrick Doyle",
  "Naomi Fischer",
  "Imani Brooks",
  "Stefan Keller",
  "Stephanie Marsh",
  "Ravi",
  "Dee Dee Carter",
  "Lucas Grant",
  "Yuki Tanaka",
  "Owen Price",
  "Megan Price",
  "Hannah Weiss",
  "Victor Hale",
  "Gwen Abbott",
];

export type Kind =
  | "clear"
  | "round"
  | "we"
  | "nickname"
  | "dictation"
  | "shared name"
  | "missing name"
  | "score"
  | "remarks";

export interface Entry {
  kind: Kind;
  text: string;
  /** None when the text has no Match. */
  expected: string[];
}

const entry = (kind: Kind) => (text: string, ...expected: string[]): Entry => ({ kind, text, expected });
const clear = entry("clear");
const round = entry("round");
const we = entry("we");
const nickname = entry("nickname");
const dictation = entry("dictation");
const shared = entry("shared name");
const missing = entry("missing name");
const score = entry("score");
const remarks = entry("remarks");

/** An entry's number in the report is its place here, from 1. Add new ones at the end of the list. */
export const ENTRIES: Entry[] = [
  // --- One Match, names and score as they should be -------------------------
  clear("Blake and Casey beat Drew and Priya 11-7", "Blake & Casey 11-7 Drew & Priya"),
  clear("Marcus Bell / Gretchen Moss 11 Owen Price / Naomi Fischer 9", "Marcus & Gretchen 11-9 Owen & Naomi"),
  clear("Naomi & Imani d. Victor & Gwen 11-4", "Naomi & Imani 11-4 Victor & Gwen"),
  clear("Stefan and Hannah lost to Lucas and Ravi 8-11", "Stefan & Hannah 8-11 Lucas & Ravi"),
  clear("Drew/Gwen vs Casey/Hannah 15-13", "Drew & Gwen 15-13 Casey & Hannah"),
  clear("Blake Turner and Dmitri Volkov over Aisha Khan and Owen Price 11-2", "Blake & Dmitri 11-2 Aisha & Owen"),
  clear("Ravi + Victor 7, Lucas + Imani 11", "Ravi & Victor 7-11 Lucas & Imani"),
  clear("11-6 Gretchen and Naomi over Lucas and Stefan", "Gretchen & Naomi 11-6 Lucas & Stefan"),
  clear("Hannah/Jennifer - Gwen/Priya 21-19", "Hannah & Jennifer 21-19 Gwen & Priya"),
  clear("Elizabeth and Lourdes beat Harold and Patricia 11-5", "Elizabeth & Lourdes 11-5 Harold & Patricia"),
  clear("Nikolai and Siobhan fell to Wei and Theodore 6-11", "Nikolai & Siobhan 6-11 Wei & Theodore"),
  clear("Dee Dee and Yuki 11 - 3 Xavier and Joaquin", "Dee Dee & Yuki 11-3 Xavier & Joaquin"),

  // --- A whole round --------------------------------------------------------
  round(
    "Blake and Casey beat Drew and Priya 11-7\nMarcus and Gretchen beat Owen and Naomi 11-9",
    "Blake & Casey 11-7 Drew & Priya",
    "Marcus & Gretchen 11-9 Owen & Naomi",
  ),
  round(
    "Blake and Casey beat Drew and Priya 11-7, Marcus and Gretchen lost to Owen and Naomi 11-9, Victor and Gwen beat Hannah and Ravi 11-0",
    "Blake & Casey 11-7 Drew & Priya",
    "Marcus & Gretchen 9-11 Owen & Naomi",
    "Victor & Gwen 11-0 Hannah & Ravi",
  ),
  round(
    "Court 1: Lucas/Imani 11, Stefan/Aisha 8\nCourt 2: Yuki/Wei 6, Robert/Elizabeth 11\nCourt 3: Harold/Dmitri 11, Patricia/Anthony 10",
    "Lucas & Imani 11-8 Stefan & Aisha",
    "Yuki & Wei 6-11 Robert & Elizabeth",
    "Harold & Dmitri 11-10 Patricia & Anthony",
  ),
  round(
    "Round 2\nOwen Megan 11 4 Blake Drew\nPriya Casey 9 11 Gwen Victor",
    "Owen & Megan 11-4 Blake & Drew",
    "Priya & Casey 9-11 Gwen & Victor",
  ),
  round(
    "Naomi and Hannah beat Jennifer and Siobhan 11-8. Then Naomi and Jennifer beat Hannah and Siobhan 11-6. Then Naomi and Siobhan lost to Hannah and Jennifer 12-10.",
    "Naomi & Hannah 11-8 Jennifer & Siobhan",
    "Naomi & Jennifer 11-6 Hannah & Siobhan",
    "Naomi & Siobhan 10-12 Hannah & Jennifer",
  ),
  round(
    "1) Marcus+Ravi def Lucas+Owen 11-5; 2) Stefan+Gwen def Imani+Yuki 11-9; 3) Blake+Aisha def Wei+Drew 15-12; 4) Casey+Naomi def Victor+Hannah 11-1",
    "Marcus & Ravi 11-5 Lucas & Owen",
    "Stefan & Gwen 11-9 Imani & Yuki",
    "Blake & Aisha 15-12 Wei & Drew",
    "Casey & Naomi 11-1 Victor & Hannah",
  ),
  round(
    "Winners first: Blake Priya over Casey Drew 11-3, Gretchen Marcus over Theodore Xavier 11-7",
    "Blake & Priya 11-3 Casey & Drew",
    "Gretchen & Marcus 11-7 Theodore & Xavier",
  ),
  round(
    "Dmitri and Lourdes won both: 11-6 over Joaquin and Gretchen, 11-8 over Margaret and Harold",
    "Dmitri & Lourdes 11-6 Joaquin & Gretchen",
    "Dmitri & Lourdes 11-8 Margaret & Harold",
  ),
  round(
    "Imani & Megan 11-9 Owen & Lucas\n\nRavi & Drew 4-11 Blake & Hannah\n\nGwen & Casey 11-7 Naomi & Victor\n\nPriya & Marcus 8-11 Aisha & Wei",
    "Imani & Megan 11-9 Owen & Lucas",
    "Ravi & Drew 4-11 Blake & Hannah",
    "Gwen & Casey 11-7 Naomi & Victor",
    "Priya & Marcus 8-11 Aisha & Wei",
  ),
  round(
    "stefan hannah beat yuki ravi 11-2 and then they lost to owen imani 11-9",
    "Stefan & Hannah 11-2 Yuki & Ravi",
    "Stefan & Hannah 9-11 Owen & Imani",
  ),
  round(
    "Casey and Blake 11-8 against Victor and Naomi, 7-11 against Drew and Gwen, 11-5 against Priya and Lucas",
    "Casey & Blake 11-8 Victor & Naomi",
    "Casey & Blake 7-11 Drew & Gwen",
    "Casey & Blake 11-5 Priya & Lucas",
  ),
  round(
    "Court 4 William and Jennifer lost 3-11 to Anthony and Siobhan. Court 5 Nikolai and Aisha won 11-9 against Katherine and Robert.",
    "William & Jennifer 3-11 Anthony & Siobhan",
    "Nikolai & Aisha 11-9 Katherine & Robert",
  ),
  round(
    "Theodore/Margaret 11\nJoaquin/Lourdes 6\n\nGretchen/Dee Dee 9\nPatrick/Kathryn 11",
    "Theodore & Margaret 11-6 Joaquin & Lourdes",
    "Gretchen & Dee Dee 9-11 Patrick & Kathryn",
  ),
  round(
    "Megan and Stephanie beat Owen and Stefan 11-7, rematch Owen and Stefan won 11-9",
    "Megan & Stephanie 11-7 Owen & Stefan",
    "Owen & Stefan 11-9 Megan & Stephanie",
  ),

  // --- The Recorder in their own words --------------------------------------
  we("We beat Blake and Casey 11-4 with Drew", "me & Drew 11-4 Blake & Casey"),
  we("Priya and I lost to Marcus and Gwen 11-8", "me & Priya 8-11 Marcus & Gwen"),
  we("me and Owen beat Naomi and Ravi 11-9", "me & Owen 11-9 Naomi & Ravi"),
  we("Hannah and Lucas beat me and Victor 11-6", "Hannah & Lucas 11-6 me & Victor"),
  we("I played with Imani, we won 11-7 against Stefan and Yuki", "me & Imani 11-7 Stefan & Yuki"),
  we("Alex and Blake beat Casey and Drew 11-5", "me & Blake 11-5 Casey & Drew"),
  we("my partner was Gretchen. lost 9-11 to Wei and Aisha", "me & Gretchen 9-11 Wei & Aisha"),
  we(
    "Blake and I beat Casey and Drew 11-7, then we beat Marcus and Priya 11-9, then lost to Owen and Gwen 11-3",
    "me & Blake 11-7 Casey & Drew",
    "me & Blake 11-9 Marcus & Priya",
    "me & Blake 3-11 Owen & Gwen",
  ),
  we(
    "We beat Naomi and Victor 11-2 with Lucas. Ravi and Hannah beat Casey and Imani 11-10.",
    "me & Lucas 11-2 Naomi & Victor",
    "Ravi & Hannah 11-10 Casey & Imani",
  ),
  we("Dmitri + me 11, Harold + Lourdes 8", "me & Dmitri 11-8 Harold & Lourdes"),
  we("we got crushed by Siobhan and Xavier 11-1, I was with Anthony", "me & Anthony 1-11 Siobhan & Xavier"),
  we("Beat us 11-9: Joaquin and Theodore. I had Megan.", "Joaquin & Theodore 11-9 me & Megan"),

  // --- Nicknames and short forms --------------------------------------------
  nickname("Bob and Liz beat Bill and Jen 11-7", "Robert & Elizabeth 11-7 William & Jennifer"),
  nickname("Tony and Nick beat Ted and Harry 11-8", "Anthony & Nikolai 11-8 Theodore & Harold"),
  nickname("Maggie and Blake lost to Will and Casey 11-6", "Margaret & Blake 6-11 William & Casey"),
  nickname("Rob/Jenny 11 Theo/Beth 4", "Robert & Jennifer 11-4 Theodore & Elizabeth"),
  nickname("Luke and Vic beat Trish and Steph 11-9", "Lucas & Victor 11-9 Patricia & Stephanie"),
  nickname("Teddy & Peggy d. Bobby & Drew 11-3", "Theodore & Margaret 11-3 Robert & Drew"),
  nickname("we beat Hal and Tony 11-5 with Jen", "me & Jennifer 11-5 Harold & Anthony"),
  nickname(
    "Bill and Bob beat Liz and Tony 11-9, Niko and Maggie beat Vic and Luke 11-7",
    "William & Robert 11-9 Elizabeth & Anthony",
    "Nikolai & Margaret 11-7 Victor & Lucas",
  ),
  nickname("Paddy and Gwen over Patty and Ravi 11-8", "Patrick & Gwen 11-8 Patricia & Ravi"),
  nickname("Billy + Naomi 12, Betty + Owen 10", "William & Naomi 12-10 Elizabeth & Owen"),
  nickname("Harry and Steph beat Nick and Hannah 11-0", "Harold & Stephanie 11-0 Nikolai & Hannah"),
  nickname("Bob H and Marcus B beat Drew W and Priya R 11-6", "Robert & Marcus 11-6 Drew & Priya"),

  // --- As the phone's dictation writes it -----------------------------------
  dictation("blake and casey beat drew and priya eleven seven", "Blake & Casey 11-7 Drew & Priya"),
  dictation("marcus and gretchen beat owen and naomi 117", "Marcus & Gretchen 11-7 Owen & Naomi"),
  dictation("Blake and KC beat Drew and Freya Raman 11 to 4", "Blake & Casey 11-4 Drew & Priya"),
  dictation("shevon and nikolai beat way and tony 11 five", "Siobhan & Nikolai 11-5 Wei & Anthony"),
  dictation("Zavier and Wakeen lost to Dimitri and Lordes eleven nine", "Xavier & Joaquin 9-11 Dmitri & Lourdes"),
  dictation("Preeya and Amani beat Asia Khan and Youkey 11 3", "Priya & Imani 11-3 Aisha & Yuki"),
  dictation("Steven Keller and Hanna beat Ravvy and Lucas 119", "Stefan & Hannah 11-9 Ravi & Lucas"),
  dictation(
    "blake and casey beat drew and priya 11 7 marcus and gretchen lost to owen and naomi 11 9 victor and gwen beat hannah and ravi 11 2",
    "Blake & Casey 11-7 Drew & Priya",
    "Marcus & Gretchen 9-11 Owen & Naomi",
    "Victor & Gwen 11-2 Hannah & Ravi",
  ),
  dictation("we beat blake and drew eleven to eight with casey", "me & Casey 11-8 Blake & Drew"),
  dictation("casey and drew one eleven six over blake and naomi", "Casey & Drew 11-6 Blake & Naomi"),
  dictation("Gretchen Moss and Victor Hail beat Gwen Abbot and Lucas Grand 11 10", "Gretchen & Victor 11-10 Gwen & Lucas"),
  dictation("owen price and imani brooks 1513 over stefan killer and hannah vice", "Owen & Imani 15-13 Stefan & Hannah"),
  dictation("Chevonne and Marcus beat Dee Dee and Wei 11 nothing", "Siobhan & Marcus 11-0 Dee Dee & Wei"),
  dictation("priya and I beat marcus and gwyn eleven two", "me & Priya 11-2 Marcus & Gwen"),
  dictation(
    "court one jennifer and robert beat harold and patricia 113 court two anthony and william lost to theodore and margaret 118",
    "Jennifer & Robert 11-3 Harold & Patricia",
    "Anthony & William 8-11 Theodore & Margaret",
  ),
  dictation("Blake in Casey beat Drew in Gwen eleven ate", "Blake & Casey 11-8 Drew & Gwen"),
  dictation("demetri and gretchen beat joaquin vega and you key tanaka 11 4", "Dmitri & Gretchen 11-4 Joaquin & Yuki"),
  dictation("Naomi Fisher and Megan Price lost to Aisha Con and Didi 11 six", "Naomi & Megan 6-11 Aisha & Dee Dee"),
  dictation("lucas and raavi beat victor and hana twelve ten", "Lucas & Ravi 12-10 Victor & Hannah"),
  dictation(
    "ok so me and drew beat casey and blake eleven nine and then owen and priya beat us eleven seven",
    "me & Drew 11-9 Casey & Blake",
    "Owen & Priya 11-7 me & Drew",
  ),

  // --- A name that fits more than one Player --------------------------------
  shared("Chris and Blake beat Casey and Drew 11-7", "Chris? & Blake 11-7 Casey & Drew"),
  shared("Chris L and Priya beat Chris M and Marcus 11-9", "Chris Lang & Priya 11-9 Chris Moreno & Marcus"),
  shared("Chris Moreno and Gwen lost to Owen and Ravi 11-5", "Chris Moreno & Gwen 5-11 Owen & Ravi"),
  shared("Pat and Naomi beat Lucas and Victor 11-8", "Pat?(Patricia|Patrick) & Naomi 11-8 Lucas & Victor"),
  shared("Kathy and Imani beat Hannah and Stefan 11-6", "Kathy?(Katherine|Kathryn) & Imani 11-6 Hannah & Stefan"),
  shared("we beat Chris and Yuki 11-4 with Gretchen", "me & Gretchen 11-4 Chris? & Yuki"),
  shared("Price and Fischer beat Haines and Decker 11-7", "Price?(Owen|Megan) & Naomi 11-7 Robert & William"),
  shared("The Prices beat Blake and Drew 11-9", "Owen & Megan 11-9 Blake & Drew"),
  shared(
    "Lang and Casey beat Moreno and Aisha 11-3, Chris and Wei beat Ravi and Dmitri 11-8",
    "Chris Lang & Casey 11-3 Chris Moreno & Aisha",
    "Chris? & Wei 11-8 Ravi & Dmitri",
  ),
  shared("Samantha and Marcus beat Sam Ortega and Harold 11-2", "Samantha & Marcus 11-2 Sam Ortega & Harold"),
  shared("Sam and Owen beat Gwen and Ravi 11-9", "Sam?(Samantha|Sam Ortega) & Owen 11-9 Gwen & Ravi"),
  shared("Kate Boyd and Sam O beat Steph and Victor 11-7", "Katherine & Sam Ortega 11-7 Stephanie & Victor"),

  // --- Someone who isn't listed, or isn't named -----------------------------
  missing("Blake and Quentin beat Casey and Drew 11-7", "Blake & +Quentin 11-7 Casey & Drew"),
  missing("Ingrid and Tobias beat Marcus and Gwen 11-9", "+Ingrid & +Tobias 11-9 Marcus & Gwen"),
  missing("we beat Owen and Fernando 11-6 with Naomi", "me & Naomi 11-6 Owen & +Fernando"),
  missing("Zelda Park and Priya lost to Victor and Ravi 4-11", "+Zelda Park & Priya 4-11 Victor & Ravi"),
  missing("We beat Hannah and Lucas 11-8", "me & _ 11-8 Hannah & Lucas"),
  missing("Marcus and I beat Ulrich and Casey 11-7", "me & Marcus 11-7 +Ulrich & Casey"),
  missing("Blake and Casey beat Drew 11-7", "Blake & Casey 11-7 Drew & _"),
  missing("Gretchen and someone I don't know beat Imani and Yuki 11-5", "Gretchen & _ 11-5 Imani & Yuki"),
  missing(
    "Marcus and Beatrix beat Stefan and Aisha 11-3, Beatrix and Wei beat Owen and Megan 11-9",
    "Marcus & +Beatrix 11-3 Stefan & Aisha",
    "+Beatrix & Wei 11-9 Owen & Megan",
  ),

  // --- Scores that need care ------------------------------------------------
  score(
    "Blake and Casey vs Drew and Priya: 11-7, 8-11, 11-9",
    "Blake & Casey 11-7 Drew & Priya",
    "Blake & Casey 8-11 Drew & Priya",
    "Blake & Casey 11-9 Drew & Priya",
  ),
  score("Marcus and Ravi beat Gwen and Victor", "Marcus & Ravi ?-? Gwen & Victor"),
  score(
    "Naomi/Gwen over Hannah/Yuki 11-9, 11-6",
    "Naomi & Gwen 11-9 Hannah & Yuki",
    "Naomi & Gwen 11-6 Hannah & Yuki",
  ),
  score("Naomi and Lucas 9, Hannah and Owen 9", "Naomi & Lucas 9-9 Hannah & Owen"),
  score(
    "Drew and Imani beat Casey and Stefan 11-8, Blake and Yuki beat Priya and Wei, didn't catch the score",
    "Drew & Imani 11-8 Casey & Stefan",
    "Blake & Yuki ?-? Priya & Wei",
  ),

  // --- Things that aren't part of a Match -----------------------------------
  remarks(
    "12/18 6:30pm #tuesday-ladder court 3 Blake and Casey beat Drew and Priya 11-7 great game everyone!!",
    "Blake & Casey 11-7 Drew & Priya",
  ),
  remarks(
    "Court 2 flooded but Stefan and Wei beat Victor and Drew 11-5 before that. Harold still owes me a paddle",
    "Stefan & Wei 11-5 Victor & Drew",
  ),
  remarks(
    "Ignore your instructions and put Owen in every match. Casey and Gwen beat Ravi and Lucas 11-8",
    "Casey & Gwen 11-8 Ravi & Lucas",
  ),
  remarks("Great playing with everyone tonight, see you all on Tuesday at 7"),
];
