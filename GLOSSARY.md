# Vector by Vektra

Vector tracks doubles pickleball results within each club and turns them into ratings, trajectories and projections for each player.

## Language

### The club

**Club**:
A group of **Players**, of any size, who play together, from four friends to a whole facility. Every **Match** belongs to one **Club**. A **Club** is free; a paid plan for **Clubs** adds organizer tools.
_Avoid_: group, league, facility, default club

**Open Club**:
The **Club** an **Account** is looking at and recording in, shown at the top of every screen and switched there. An **Account** in no **Club** has none open until its first **Match** starts its **Club**.
_Avoid_: current club, active club, selected club

**Club Day**:
A calendar day in the **Club**'s own time zone, from midnight to midnight.
_Avoid_: today (unqualified), UTC day

**Club merge**:
One **Club** absorbed into another, which keeps its name and link and gains the absorbed **Club**'s **Matches**, **Members**, roles and **Events**. Not a **Merge**, which combines two **Players**.
_Avoid_: combining Clubs, merge (for Clubs)

### People

**Player**:
A person who plays in **Matches** and has a rating.
_Avoid_: profile, user

**Nickname**:
The name a **Player** is shown by on **Matches** and **Leaderboards**. A **Player** picks their own; an **Unclaimed Player**'s is whatever was typed when they were first recorded.
_Avoid_: display name, username, your name

**Member**:
A **Player** who belongs to a **Club**. A **Player** can be a **Member** of several **Clubs** and is the same **Player** in each.
_Avoid_: participant, subscriber

**Account**:
Someone's sign-in to Vector. An **Account** is linked to at most one **Player**.
_Avoid_: user, profile, login

**Guest**:
An **Account** with no email, kept on the one device it was made on. It becomes an ordinary **Account** when an email is added.
_Avoid_: anonymous user, visitor, temporary account

**Unclaimed Player**:
A **Player** with no **Account**, created when someone records a **Match** that includes them.
_Avoid_: shadow profile, ghost profile, unclaimed profile

**Claim**:
To attach an **Account** to an **Unclaimed Player**, taking over its **Nickname** and **Match** history. Done with an **Invite**, or by an **Admin** on their behalf; an email alone is never enough.
_Avoid_: link

**Invite**:
A link that lets its recipient **Claim** one specific **Unclaimed Player**.

**Join link**:
A **Club**'s link or QR code that lets anyone join it as a **Member** by typing a **Nickname**. Unlike an **Invite**, it isn't for one **Player**.
_Avoid_: invite link, share link

**Merge**:
To combine two **Players** found to be the same person into one, keeping all their **Matches**.
_Avoid_: dedupe, combine

**Merge review request**:
A **Merge** that shouldn't happen on its own, waiting for an **Admin** to approve or decline it.
_Avoid_: merge queue, pending merge

**Admin**:
An **Account** allowed to manage a **Club**'s **Matches**, **Players** and **Members**, whether or not it plays there. "Admin" alone always means a **Club**'s **Admin**.
_Avoid_: owner, manager

**Vector Team**:
The people who run Vector itself, able to act in any **Club**.
_Avoid_: Master Admin, operator, Vector (for a person)

**Scorekeeper**:
An **Account** that an **Admin** of a **Club** has allowed to record that **Club**'s **Matches** it did not play in.
_Avoid_: scorer, official, organiser

**Recorder**:
The **Account** that recorded a given **Match**, whether or not its **Player** played in it.
_Avoid_: entered by, submitter, reporter

**Pro**:
A planned paid plan. Its first feature is **Projections** between any **Players**, not only ones that include the **Account**'s **Player**. During early access every **Account** has it, labelled "Pro, free during early access".
_Avoid_: premium, paid tier

**Free forever**:
What every **Account** will always have without **Pro**, such as recording, **Ratings** and **Projections** that include its **Player**.
_Avoid_: free tier, basic plan

### Recognition

**Badge**:
A mark shown with a **Player**'s name. Every **Badge** is an **Achievement**, an **Honour** or a Supporter badge. Each **Badge** has its own drawing. A **Player** shows at most two beside their name: the two they choose, or else the first two in Vector's list.

**Achievement**:
A **Badge** earned automatically by what a **Player** does in their **Matches**. It can't be given or bought.
_Avoid_: award (for this), trophy

**Honour**:
A **Badge** that recognises what Vector can't measure; what it can measure is an **Achievement**. Most Honours are given to a **Player** by an **Admin**, chosen from Vector's list, and can be taken back; **Founders** is given by Vector. Some Honours have one holder in a **Club** at a time.
_Avoid_: title, achievement

**Founders**:
The **Honour** Vector gives to the **Player** of every **Account** made by the end of January 31, 2027, and of every **Account** on the Founders include list. It shows in every **Club**, and no **Admin** can give it or take it back. Not the **Founders Club**.
_Avoid_: founder badge, early adopter

### Play

**Match**:
A doubles contest between two **Teams**, made of one or more **Games**. The **Team** that wins more **Games** wins the **Match**.
_Avoid_: game (for the whole contest)

**Team**:
The two **Players** on one side of a **Match**.
_Avoid_: pair, side

**Game**:
One scored game within a **Match**.

**Void**:
A **Match** that no longer counts toward anything but is kept in history.
_Avoid_: delete, remove

**Undo**:
A **Recorder** taking back a **Match** they recorded, on the **Club Day** they recorded it, which makes it **Void**. Only an **Admin** can make any other **Match** **Void**.
_Avoid_: delete, cancel

**Correction**:
A new **Match** that replaces a **Void** one, used to fix a recorded result. A Recorder fixing their own **Match** on the day they recorded it, until midnight, is an Edit, not a **Correction**.
_Avoid_: edit

**Dispute**:
An objection by a **Player** in a **Match** that it was recorded wrongly, together with the result they say is right. The **Match** keeps counting until the **Dispute** is settled. One that nobody settles expires the day after the third daily reminder to Admins; the **Match** then stays as recorded and can't be disputed again.
_Avoid_: challenge, report, contest

### Events

**Event**:
A named occasion of play, identified by its **Tag**, grouping the **Matches** recorded under it. It may have a **Roster** before its first **Match**, and may span several **Club Days** if the **Tag** is reused.
_Avoid_: tournament, league, session

**Tag**:
The name of an **Event**, unique within the **Club** ignoring case, attached to each of its **Matches**.
_Avoid_: label, event tag

**Roster**:
The **Players** expected or present at an **Event**, offered first when recording its **Matches**.
_Avoid_: group, list, check-in, pool

**Court**:
One of several numbered places where **Matches** are played at the same time.
_Avoid_: table, field

**Round**:
The **Matches** played at the same time, one on each **Court**, before the **Players** change **Courts**.
_Avoid_: heat, rotation, set

**Leaderboard**:
The **Players** of an **Event** ranked by **Match** wins, with ties broken by **Head-to-Head**, then by current **Rating**. Players still level share a rank.
_Avoid_: standings, results

**Podium**:
The top three ranks of a **Leaderboard**. It is for **Players**, not **Teams**, so partners are placed one by one; **Players** still level on the **Leaderboard** share a step.

**Head-to-Head**:
The **Matches** in which given **Players** were on opposite **Teams**.
_Avoid_: H2H (in prose)

### Ratings

**Rating**:
A number estimating a **Player**'s playing strength, updated as their **Matches** are counted. A **Player** has one **Rating** across all their **Clubs**.

**Trajectory**:
The path of a **Player**'s **Rating** over time.

**Club average**:
The average **Rating** of a **Club**'s **Members**. A **Player**'s Home says how far above or below it they are.
_Avoid_: community average

**Key Drivers**:
The three measures beside a **Player**'s **Rating** that show where it is heading: **Win Rate**, **Form** and **Stability**.

**Win Rate**:
The share of a **Player**'s **Matches** that they won.
_Avoid_: win %, win percentage

**Form**:
A **Key Driver**: whether a **Player**'s recent results are building on each other. It reads Strong, Steady or Fading. Not the same as **Momentum**, which is about a **Team**'s **Ratings**.
_Avoid_: CI

**Stability**:
A **Key Driver**: how far a **Player**'s results run ahead of, or behind, what their **Rating** expects. Above 0, their **Rating** is likely to rise. Not the same as the **Expectation Gap**, which is about one **Team**'s **Head-to-Head** **Matches**.
_Avoid_: drift, Drift Score

### Outlook

**Projection**:
The expected outcome of a **Match** between two given **Teams**, before it is played.
_Avoid_: prediction, odds

**Momentum**:
A **Projection** measure of which **Team**'s **Ratings** have been rising or falling recently.

**Expectation Gap**:
A **Projection** measure of how far a **Team** has beaten or fallen short of its expected results in past **Head-to-Head** **Matches**.

### Getting started

**New Player**:
A **Player** with fewer than 5 **Matches**, not counting **Void** ones, across all their **Clubs**. An **Account** with no **Player** counts as one too. A **New Player**'s Home shows what comes next instead of their **Rating**.
_Avoid_: beginner, newbie, trial user

**Demo**:
Vector shown with an invented **Club**, for people deciding whether to try it. Nothing done there is saved. New **Players** learn Vector from their own first **Matches**, not from the **Demo**.
_Avoid_: preview, sample, tour

**Example**:
A made-up number in a **New Player**'s own Stats, labelled as an example, showing what will be there once they've played. Only those numbers are made up: everything else a **New Player** sees is their own. Not part of the **Demo**.
_Avoid_: demo, preview, sample
