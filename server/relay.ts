// Room lifecycle and elections ported from gameplay_walk_drive_city/server/relay.ts.
import { Room, ServerError, type Client } from "colyseus";
import gameConfig from "../game.config.json";
import { CAR_CLASSES, MAX_PARTY } from "../src/seams/ids";
import { NET_BUDGET, NET_HZ, type Delivery, type Membership, type SeatId } from "../src/net/protocol";
import { seatName } from "../src/net/member-name";
import { CatchUp } from "./catch-up";
import { elect, FrameRate } from "./policy";

interface Identity {
  seat?: SeatId;
  id: string;
  name: string;
  avatar?: string;
  leader: boolean;
}

export class Relay extends Room {
  maxClients = MAX_PARTY;
  maxMessagesPerSecond = 30;
  protected key = "";
  private party: Membership = {
    members: [], started: false, round: 0, authority: null, epoch: 0, ignored: 0,
  };
  private expected: string[] = [];
  private firstStart = 0;
  protected gameConfig: { features: { garage?: boolean }; params: { carClass?: string; playerVehicle?: string } } = gameConfig;
  private pending: Delivery[] = [];
  private hidden = new Set<SeatId>();
  private last = new Map<SeatId, number>();
  private rates = new Map<string, FrameRate>();
  private inboxes = new Map<SeatId, CatchUp>();
  private dirty = true;

  protected async verify(_client: Client, _options: Record<string, unknown>): Promise<Identity> {
    throw Error("Verified party required");
  }

  private member(client: Client) {
    return this.party.members.find(m => m.session === client.sessionId);
  }

  async onCreate(options: Record<string, unknown>) {
    if (options.create !== true || typeof options.key !== "string" || !/^[^\s:]{1,128}:\d{1,12}$/.test(options.key))
      throw new ServerError(522, "room_not_found");
    this.key = options.key;
    // A game whose grid is smaller than a full party says so when its leader opens the room.
    const seats = Number(options.seats);
    if (Number.isInteger(seats) && seats >= 2 && seats < MAX_PARTY) this.maxClients = seats;
    await this.setPrivate(true);
    this.onMessage("clock", (c, time) => {
      if (Number.isSafeInteger(time)) c.send("clock", [time, Date.now()]);
    });
    if (this.gameConfig.features.garage === true) {
      const kind = CAR_CLASSES.find(kind => kind === this.gameConfig.params.carClass) ?? "kart";
      const { peerGarageChoice } = await import("../src/cars/garage-choice");
      this.onMessage("here", (client, payload) => {
        const member = this.member(client);
        if (member && !member.loaded && payload !== undefined) {
          const choice = peerGarageChoice(kind, payload, this.gameConfig.params.playerVehicle);
          if (choice) member.garage = [kind, choice];
          else delete member.garage;
        }
        this.dirty = true;
      });
    } else {
      this.onMessage("here", () => { this.dirty = true; });
    }
    this.onMessage("accepted", (c, ids) => {
      if (!this.member(c)?.leader || !Array.isArray(ids) || ids.length > MAX_PARTY ||
          !ids.every(id => typeof id === "string" && id.length <= 128)) return;
      this.expected = [...new Set<string>(ids)];
    });
    this.onMessage("ready", (c, ready) => {
      const m = this.member(c);
      if (m && typeof ready === "boolean" && Date.now() >= (this.party.startAt ?? 0)) {
        m.ready = ready;
        this.last.set(m.seat, Date.now());
        this.dirty = true;
      }
    });
    this.onMessage("loaded", c => {
      const m = this.member(c);
      if (m && !m.loaded) {
        m.loaded = true;
        this.dirty = true;
      }
    });
    this.onMessage("presence", (c, visible) => {
      const m = this.member(c);
      if (!m || typeof visible !== "boolean") return;
      if (visible) {
        this.hidden.delete(m.seat);
        this.last.set(m.seat, Date.now());
      } else this.hidden.add(m.seat);
      this.election();
    });
    this.onMessage("frame", (c, body) => {
      const m = this.member(c);
      const now = Date.now();
      if (!m || !this.firstStart || now < this.firstStart || typeof body !== "string") return;
      if (Buffer.byteLength(body) > NET_BUDGET.frameBytes || !this.rates.get(c.sessionId)?.accept(now)) {
        this.party.ignored++;
        this.dirty = true;
        return;
      }
      this.last.set(m.seat, now);
      this.election();
      this.pending.push([m.seat, this.party.epoch, m.seat === this.party.authority, body]);
    });
    this.clock.setInterval(() => this.flush(), 1000 / NET_HZ);
  }

  private election() {
    // A resuming page consumes the buffered shared state before taking authority back.
    const away = new Set([...this.hidden, ...this.inboxes.keys()]);
    if (elect(this.party, this.last, away, Date.now(), this.firstStart)) this.dirty = true;
  }

  private flush() {
    const s = this.party;
    const now = Date.now();
    this.election();
    if (s.members.length && now >= (s.startAt ?? 0) &&
        // Everyone the leader's party expects is here, or the room is full (a party larger than the grid: the
        // rest could not come in and are not waited for).
        (s.started || s.members.length >= this.maxClients || this.expected.every(id => s.members.some(m => m.id === id))) &&
        s.members.every(m => m.ready && m.loaded && m.connected !== false)) {
      s.startAt = Math.ceil((now + 700) * 60 / 1000) * 1000 / 60;
      this.firstStart ||= s.startAt;
      s.started = true;
      s.round++;
      for (const m of s.members) {
        m.ready = false;
        m.watching = false;
      }
      s.racers = s.members.map(m => m.seat);
      this.dirty = true;
    }
    for (const m of s.members) {
      const c = this.clients.find(c => c.sessionId === m.session);
      const silence = now - Math.max(this.last.get(m.seat) ?? now, this.firstStart);
      const sleeping = !c || this.hidden.has(m.seat) ||
        (!!this.firstStart && !m.watching && silence >= 800);
      let frames = this.pending.filter(d => d[0] !== m.seat);
      let inbox = this.inboxes.get(m.seat);
      if (sleeping && frames.length && !inbox) {
        inbox = new CatchUp();
        this.inboxes.set(m.seat, inbox);
      }
      if (inbox) {
        inbox.add(frames);
        if (sleeping) {
          // A visible results screen may have no car to send until the next round is announced.
          if (c && this.dirty && !this.hidden.has(m.seat)) c.send("batch", { frames: [], members: s });
          continue;
        }
        frames = inbox.drain();
        if (inbox.empty) this.inboxes.delete(m.seat);
        this.dirty = true;
      }
      if (c && (frames.length || this.dirty))
        c.send("batch", { frames, ...(this.dirty ? { members: s } : {}) });
    }
    this.pending.length = 0;
    this.dirty = false;
  }

  async onJoin(c: Client, options: Record<string, unknown> = {}) {
    // A hosted reserved seat may arrive with empty options. verify() checks its signed identity and launch.
    if (options.key !== undefined && options.key !== this.key) throw Error("Wrong launch");
    const who = await this.verify(c, options);
    const s = this.party;
    if (s.members.some(m => m.id === who.id)) throw Error("Seat taken");
    if (!who.leader && !s.started && !s.members.some(m => m.seat === 0))
      throw new ServerError(522, "room_not_found");
    const seat = who.leader ? 0 : who.seat ?? ([1, 2, 3] as const).find(n => !s.members.some(m => m.seat === n));
    if (seat === undefined || s.members.some(m => m.seat === seat)) throw Error("Room full");
    s.members.push({ ...who, seat, name: seatName(seat, who.name), session: c.sessionId,
      // The grid is built by every page when a round is announced: anyone who joins after the first announcement
      // watches until the next round starts (which clears `watching` for all).
      ready: false, connected: true, watching: !!this.firstStart });
    this.rates.set(c.sessionId, new FrameRate());
    this.last.set(seat, Date.now());
    this.election();
    this.dirty = true;
  }

  onDrop(c: Client) {
    const m = this.member(c);
    if (!m) return;
    m.connected = false;
    this.hidden.add(m.seat);
    this.election();
    this.dirty = true;
    void this.allowReconnection(c, 10).catch(() => {});
  }

  onReconnect(c: Client) {
    const m = this.member(c);
    if (!m) return;
    m.connected = true;
    this.hidden.delete(m.seat);
    this.last.set(m.seat, Date.now());
    this.election();
    this.dirty = true;
  }

  onLeave(c: Client) {
    const m = this.member(c);
    if (!m) return;
    this.party.members = this.party.members.filter(other => other !== m);
    this.expected = this.expected.filter(id => id !== m.id);
    this.pending = this.pending.filter(delivery => delivery[0] !== m.seat);
    this.hidden.delete(m.seat);
    this.last.delete(m.seat);
    this.rates.delete(c.sessionId);
    this.inboxes.delete(m.seat);
    for (const inbox of this.inboxes.values()) inbox.forget(m.seat);
    this.election();
    this.dirty = true;
  }
}
