/**
 * Every timeout of the room protocol in one place (docs/concepts/07-online.md §7.1).
 * Milliseconds on the device's own clock; tests may pass smaller values.
 */
export const NET_TIMING = {
  /** Host heartbeat when no snapshot went out for this long. */
  hostHb: 15_000,
  /** A full snapshot at least this often. */
  snapEvery: 60_000,
  /** Changes are coalesced into one snapshot. */
  coalesce: 150,
  /** A change this long after the last snapshot does not wait for others: it goes out at once. */
  lead: 1_000,
  /** …and for this long while the game is quiet (GameRules.quiet: a night of picks). */
  quietCoalesce: 1_000,
  /**
   * A finger that never stops tapping: after this many snapshots (or actions of one device) in a row…
   * Relays shut out an address that writes more than about 80 events a minute.
   */
  burst: 16,
  /** …they go out one per so many milliseconds, with everything that has gathered. */
  pace: 2_000,
  /** After this many within `calmIn` the next ones go to one relay in rotation, not to every one. */
  calm: 6,
  calmIn: 20_000,
  /** Player heartbeat. */
  phb: 25_000,
  /** Player heartbeat on the room topic while the host is silent. */
  watchPhb: 8_000,
  /** Host silence before watch mode. */
  watchAfter: 35_000,
  /** Host silence before the first-ranked member claims. */
  takeover: 90_000,
  /** Extra wait per rank in the succession. */
  stagger: 10_000,
  /** A claim becomes a host after this long without a veto or a better claim. */
  claimWindow: 5_000,
  /** A member who heard the host this recently vetoes claims (PreVote stickiness). */
  stickiness: 60_000,
  /** A member is healthy if it heard another member this recently. */
  healthy: 20_000,
  /** Heard this recently = online (succession, acting admin). */
  online: 60_000,
  /** The admin unheard this long gets an acting admin. */
  actingAdmin: 120_000,
  /** No message from any relay for this long is a gap… */
  gap: 20_000,
  /** …after which (and after resume) a device only listens for this long. */
  listen: 5_000,
  /** Intent resend delays (the last repeats). */
  resend: [3_000, 5_000, 10_000] as readonly number[],
  /** Resend delays of private kinds (GameRules.privateKinds; the last repeats). */
  privateResend: [6_000, 10_000, 20_000] as readonly number[],
  /** Private kinds are not sent while the host has been silent this long (watch mode included). */
  privateQuiet: 20_000,
  /** At most one snapshot per member request in this window. */
  needMinGap: 2_000,
  /** A member that missed two host heartbeats asks for a snapshot this often. */
  needRetry: 10_000,
  /** A joiner repeats hello this often. */
  helloEvery: 3_000,
  /** A seen claim that produced no host is forgotten after this long. */
  claimForget: 15_000,
  /** A vetoed claimant waits this long before claiming again. */
  vetoBlock: 30_000,
  /** A closing page counts as unheard for all but this much of `online`: a reload is back before (§18.3). */
  byeGrace: 10_000,
  /** What a device sent before its goodbye may still arrive for this long. */
  byeLate: 2_000,
  /** …and a host that said goodbye for all but this much of `takeover`. */
  byeHost: 15_000,
  /** A member that has not answered a ping for this long… */
  pingWait: 8_000,
  /** …and has been unheard for this long (older apps never answer) is away (§18.2). */
  pingAge: 30_000,
  /** A device that waits at the door: the answer about the seat it means counts this long. */
  pingFor: 40_000,
  /** A guest who came back says its name to every new host for this long, and for as long as nobody hosts the room. */
  nameFor: 60_000,
  /** A joiner is told that the room is there but its host is silent, from this much silence on (§18.2). */
  hostAway: 20_000,
  /** A planned handover falls back to the next member after this long. */
  handoverTimeout: 10_000,
  /** The shelf (./shelf.ts): new files wait this long for one another, unless a screen needs one of them. */
  fileGather: 5_000,
  /** A file that a screen needs now has not come with its state: ask after this long… */
  fileGrace: 1_500,
  /** …and for one that nobody looks at yet after this long. */
  fileLazy: 10_000,
  /** Between two questions (the last repeats), and after an answer that brought something. */
  fileRetry: [3_000, 3_000, 5_000, 10_000, 20_000] as readonly number[],
  fileNext: 300,
  /** A file that went through the room this recently is still on its way to whoever asks for it. */
  fileAgain: 2_500,
  /** When everybody is asked, each leaves this long to the one before them in the list of members. */
  fileRank: 700,
  /** A file that the state does not name is kept this long. */
  fileLoose: 60_000,
  /** A vault game's host that heard nothing for this long resubscribes (the session asks the transport)… */
  deafResubscribe: 30_000,
  /** …and stops publishing after this long, so a key holder can take over (online Spy: never). */
  deafStepDown: 60_000,
};

export type Timing = typeof NET_TIMING;
