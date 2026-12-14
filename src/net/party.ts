import { seatName } from "./member-name";
// Admission, calibration and presence are ported from gameplay_walk_drive_city/src/net/party.ts.
import type { GameParty, PlaydropSDK } from "playdrop-sdk-types";
import type { GarageStore } from "../cars/garage-store";
import type { LobbyView } from "../seams/race";
import { encode, decode } from "./codec";
import { portRange, localPort, type PortRange } from "./local-ports";
import { NET_HZ, localIds, type Batch, type Member, type Membership, type RaceFrame, type ReceivedRaceFrame, type SeatId } from "./protocol";

interface Port {
  sessionId: string;
  send(type: string, value?: unknown): void;
  onMessage(type: string, callback: (value: any) => void): unknown;
  onLeave(callback: () => void): unknown;
  onDrop?(callback: () => void): unknown;
  onReconnect?(callback: () => void): unknown;
  leave(): Promise<unknown>;
}

interface Launch {
  key: string;
  leader: boolean;
  local?: string;
  port?: number;
}

const clock = () => performance.timeOrigin + performance.now();
const hidden = () => typeof document !== "undefined" && document.hidden;
function errorCode(e: unknown) {
  const detail = e as { code?: unknown; message?: unknown } | null;
  return String(detail?.code ?? "") + " " + String(detail?.message ?? e);
}

export class RaceParty {
  mode: "solo" | "online" = "solo";
  state: LobbyView["state"] = "idle";
  members: Member[] = [];
  available = true;
  error = "";
  seat: SeatId = 0;
  epoch = 0;
  round = 0;
  startAt = 0;
  /** The seats that race this round (the relay fixes them when it announces the round), or null before one. */
  racers: readonly SeatId[] | null = null;
  private authority: SeatId | null = null;
  private authorities = new Map<number, SeatId | null>();
  authorityAt(epoch: number) { return this.authorities.get(epoch); }
  get isAuthority() { return this.mode === "solo" || (this.state !== "joining" && this.authority === this.seat); }
  now = () => clock() + this.offset;
  frame?: () => RaceFrame | null;
  onFrame: (seat: SeatId, frame: ReceivedRaceFrame, fromAuthority: boolean) => void = () => {};
  onMembers: (membership: Membership) => void = () => {};
  // Fired once when the relay announces a round, including its future start time.
  onRound: (round: number, startAt: number) => void = () => {};

  private room?: Port;
  private launch?: Launch;
  private expected: string[] = [];
  private readonly lobby: LobbyView = { mode: "solo", state: "idle", members: [], ready: 0, need: 0,
    youReady: false, partyAvailable: false, localAvailable: false, error: "" };
  private roster?: Member[];
  private expectedRoster?: string[];
  private rosterSize = 0;
  private timer?: ReturnType<typeof setInterval>;
  private probeTimer?: ReturnType<typeof setTimeout>;
  private roundTimer?: ReturnType<typeof setTimeout>;
  private offset = 0;
  private calibrated = false;
  private contentLoaded = false;
  private disposed = false;
  private awaitingAuth = false;
  private offParty?: () => void;
  private offAuth?: () => void;
  private leftKey = "";
  private observedLeader?: number;

  constructor(private sdk: PlaydropSDK | null, query: URLSearchParams, private readonly seats?: number,
    private readonly garage?: GarageStore) {
    const id = query.get("localSeat");
    if (typeof location !== "undefined" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
        id && localIds.some(seat => seat === id)) {
      const seats = Number(query.get("seats"));
      if (Number.isInteger(seats) && seats > 0) this.expected = localIds.slice(0, seats);
      void this.connect({ key: query.get("launch") ?? "local:1", leader: id === "host",
        local: id, port: query.has("relayPort") ? Number(query.get("relayPort")) : undefined });
    } else if (sdk?.social?.onPartyChange) {
      try {
        this.offParty = sdk.social.onPartyChange(p => this.observe(p));
        this.offAuth = sdk.me?.onAuthChange?.(me => {
          if (me.isLoggedIn && this.awaitingAuth && this.launch)
            void this.connect({ ...this.launch, leader: me.userId === this.observedLeader });
        });
      } catch (e) {
        this.serviceError(e);
      }
    }
  }

  private leaveMarker() {
    return "race-party-left/" + (typeof location === "undefined" ? "" : location.pathname) + "/" + this.sdk?.me?.userId;
  }

  private observe(p: GameParty | null) {
    if (this.disposed) return;
    if (!p?.launch) {
      this.reset();
      this.expected = [];
      return;
    }
    const key = p.partyId + ":" + p.launch.revision;
    let left = this.leftKey;
    try { left ||= sessionStorage.getItem(this.leaveMarker()) ?? ""; } catch { /* Storage is optional. */ }
    if (left === key) return;
    this.observedLeader = p.leaderUserId;
    const leader = this.sdk?.me.userId === p.leaderUserId;
    const coming = p.participants?.filter(m => m.state === "joining" || m.state === "inGame") ?? p.members;
    const expected = coming.map(m => String(m.userId));
    const changed = expected.join() !== this.expected.join();
    this.expected = expected;
    if (this.launch?.key !== key) void this.connect({ key, leader });
    else if (leader && changed) this.room?.send("accepted", expected);
  }

  async openParty() {
    try {
      // A local launch (a loopback page with localSeat) rejoins its own relay: no PlayDrop host is needed.
      if (this.launch?.local && this.state === "error" && !this.room) {
        this.error = "";
        void this.connect({ ...this.launch });
        return;
      }
      if (!this.sdk) {
        this.error = "Open this game in PlayDrop to invite friends.";
        return;
      }
      this.error = "";
      await this.sdk.social.openParty({ mode: "online" });
      if (this.state === "error" && !this.room && this.launch) void this.connect({ ...this.launch });
    } catch (e) { this.serviceError(e); }
  }

  private serviceError(e: unknown) {
    if (errorCode(e).includes("party_unavailable")) this.available = false;
    else if (!errorCode(e).includes("authentication_required")) this.error = "The party could not open. Try again.";
  }

  private roomOptions(launch: Launch) {
    return { key: launch.key, create: launch.leader, ...(this.seats && { seats: this.seats }) };
  }

  choiceFor(member: Member) {
    return this.garage?.peerChoice(member.garage);
  }

  private async joinLocal(launch: Launch): Promise<Port> {
    // The launcher serves this module in memory. Node tests use the same installed SDK.
    const path = typeof window === "undefined" ? "@colyseus/sdk" : "/local-client.js";
    const dev = await import(path) as typeof import("@colyseus/sdk") & { range?: PortRange; relayPort?: number };
    const port = localPort(launch.port ?? dev.relayPort ?? 26110, dev.range ?? portRange(typeof window === "undefined" ? process.env.RACE_PORT_RANGE : undefined));
    const client = new dev.Client("ws://" + location.hostname + ":" + port);
    const options = { ...this.roomOptions(launch), id: launch.local };
    const roomId = launch.key.replace(":", "-");
    if (launch.leader) {
      try { return await client.create("game", options); }
      catch (e) {
        if (!errorCode(e).includes("Launch already exists")) throw e;
        return await client.joinById(roomId, options);
      }
    }
    for (const until = Date.now() + 30000; this.launch === launch; ) {
      try { return await client.joinById(roomId, options); }
      catch (e) {
        if (Date.now() >= until || !/not found|not exist|room_not_found/i.test(errorCode(e))) throw e;
        await new Promise(done => setTimeout(done, 300));
      }
    }
    throw Error("Launch changed");
  }

  private async connect(launch: Launch) {
    this.reset();
    this.launch = launch;
    this.mode = "online";
    this.state = "joining";
    try {
      const room: Port = launch.local ? await this.joinLocal(launch)
        : await this.sdk!.multiplayer.join("game", this.roomOptions(launch));
      if (this.launch !== launch || this.disposed) {
        await room.leave();
        return;
      }
      this.room = room;
      room.onLeave(() => {
        if (this.room !== room) return;
        this.reset();
        this.launch = launch;
        this.mode = "online";
        this.state = "error";
        this.error = "You lost your connection. Open Party to rejoin.";
      });
      room.onDrop?.(() => { if (this.room === room) this.state = "joining"; });
      room.onReconnect?.(() => {
        if (this.room !== room) return;
        room.send("here");
        this.presence();
      });
      room.onMessage("batch", (body: Batch) => {
        if (this.room !== room) return;
        if (body.members) this.receiveMembers(room, body.members);
        for (const [seat, epoch, auth, bodyText] of body.frames) {
          if (!this.members.some(m => m.seat === seat && m.connected !== false)) continue;
          let frame: RaceFrame;
          try { frame = decode(bodyText); } catch { continue; }
          if (frame.round !== this.round) continue;
          this.onFrame(seat, { ...frame, room: this }, auth && frame.epoch === epoch && epoch === this.epoch && seat === this.authority);
        }
      });
      if (launch.leader) room.send("accepted", this.expected);
      if (this.garage?.choice) room.send("here", [this.garage.kind, this.garage.choice]);
      else room.send("here");
      this.calibrate(room);
      if (hidden()) this.presence();
      globalThis.document?.addEventListener("visibilitychange", this.presence);
      this.timer = setInterval(() => {
        if (hidden() || this.state === "joining" || !this.round || this.now() < this.startAt) return;
        const frame = this.frame?.();
        if (!frame) return;
        let body: string;
        try { body = encode(frame); } catch {
          this.error = "A race update could not be sent.";
          return;
        }
        room.send("frame", body);
      }, 1000 / NET_HZ);
    } catch (e) {
      if (this.launch !== launch) return;
      if (errorCode(e).includes("authentication_required")) {
        this.awaitingAuth = true;
        this.mode = "solo";
        this.state = "idle";
      } else {
        this.state = "error";
        this.error = "You could not join the race. Open Party to try again.";
      }
    }
  }

  private receiveMembers(room: Port, s: Membership) {
    for (const member of s.members) member.name = seatName(member.seat, member.name);
    const self = s.members.find(m => m.session === room.sessionId);
    if (!self) return;
    const newRound = s.round !== this.round;
    for (const previous of this.members) {
      if (!s.members.some(m => m.id === previous.id)) this.expected = this.expected.filter(id => id !== previous.id);
    }
    this.members = s.members;
    this.seat = self.seat;
    this.epoch = s.epoch;
    this.authority = s.authority;
    if (newRound) this.authorities.clear();
    this.authorities.set(s.epoch, s.authority);
    this.round = s.round;
    this.racers = s.racers ?? null;
    this.startAt = s.startAt ?? 0;
    this.state = self.watching ? "watching" : this.round && this.now() >= this.startAt ? "racing" : "lobby";
    clearTimeout(this.roundTimer);
    if (this.round && this.state === "lobby") {
      this.roundTimer = setTimeout(() => {
        if (this.room === room && this.state === "lobby") this.state = "racing";
      }, Math.max(0, Math.ceil(this.startAt - this.now())));
    }
    this.onMembers(s);
    if (newRound) this.onRound(this.round, this.startAt);
  }

  private calibrate(room: Port) {
    let best = Infinity, replies = 0;
    const probe = () => room.send("clock", Math.round(clock()));
    room.onMessage("clock", ([sent, server]: [number, number]) => {
      if (this.room !== room || this.calibrated) return;
      const at = clock(), trip = at - sent;
      if (trip < best) {
        best = trip;
        this.offset = server - (sent + at) / 2;
      }
      if (++replies < 3) this.probeTimer = setTimeout(probe, 2000 / NET_HZ);
      else {
        this.calibrated = true;
        if (this.contentLoaded) room.send("loaded");
      }
    });
    probe();
  }

  /**
   * The page stopped waiting for a dropped connection (the host may keep trying for a minute): leave the room so
   * that Party opens a fresh one at once, and say so.
   */
  abandon() {
    const launch = this.launch;
    if (this.state !== "joining" || !this.room || !launch) return;
    this.reset();
    this.launch = launch;
    this.mode = "online";
    this.state = "error";
    this.error = "You lost your connection. Open Party to rejoin.";
  }

  private presence = () => this.room?.send("presence", !hidden());
  ready(on: boolean) { this.room?.send("ready", on); }
  loaded() {
    this.contentLoaded = true;
    if (this.calibrated) this.room?.send("loaded");
  }

  lobbyView(): LobbyView {
    const v = this.lobby;
    v.mode = this.mode;
    v.state = this.state;
    v.error = this.error;
    v.partyAvailable = this.available;
    v.ready = 0;
    v.youReady = false;
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      const row = v.members[i] ??= { seat: m.seat, name: "", ready: false, away: false, leader: false, you: false };
      row.seat = m.seat;
      row.name = m.name;
      row.avatar = m.avatar;
      row.ready = m.ready;
      row.away = !!m.away;
      row.leader = !!m.leader;
      row.you = this.seat === m.seat;
      if (m.ready) v.ready++;
      if (row.you) v.youReady = m.ready;
    }
    v.members.length = this.members.length;
    if (this.roster !== this.members || this.expectedRoster !== this.expected) {
      this.roster = this.members;
      this.expectedRoster = this.expected;
      const ids = new Set(this.expected);
      for (const m of this.members) ids.add(m.id);
      this.rosterSize = ids.size;
    }
    v.need = this.mode === "online" && !this.round ? this.rosterSize : this.members.length;
    return v;
  }

  private reset() {
    const room = this.room;
    this.room = this.launch = undefined;
    clearInterval(this.timer);
    clearTimeout(this.roundTimer);
    clearTimeout(this.probeTimer);
    globalThis.document?.removeEventListener("visibilitychange", this.presence);
    this.calibrated = this.awaitingAuth = false;
    this.mode = "solo";
    this.state = "idle";
    this.error = "";
    this.seat = 0;
    this.offset = this.epoch = this.round = this.startAt = 0;
    this.racers = null;
    this.members = [];
    this.authority = null;
    this.authorities.clear();
    void room?.leave().catch(() => {});
  }

  leave() {
    if (this.launch && !this.launch.local) {
      this.leftKey = this.launch.key;
      try { sessionStorage.setItem(this.leaveMarker(), this.leftKey); } catch { /* Storage is optional. */ }
    }
    this.expected = [];
    this.reset();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.offParty?.();
    this.offAuth?.();
    this.reset();
  }
}
