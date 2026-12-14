// Maps local relay identities to numbered player names. Hosted parties supply their own names.
import { Server, type Client } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { attachRuntimeRoomPolicy } from "@playdrop/server/internal/runtime-policy";
import { PLAYDROP_GAME_CLIENT_MESSAGE_MAX_BYTES } from "@playdrop/server/internal/runtime-limits";
import gameConfig from "../game.config.json";
import { Relay } from "./relay";
import { localIds } from "../src/net/protocol";
const seats: readonly string[] = localIds;
const launches = new Set<string>();
class LocalRelay extends Relay {
  private launch?: string;
  static async onAuth(_token: string, o: Record<string, unknown>) {
    if (!seats.includes(String(o.id))) throw Error("Unknown local seat");
    return { id: o.id };
  }
  override async onCreate(o: Record<string, unknown>) {
    if (o.id !== "host" || !/^local:\d{1,12}$/.test(String(o.key))) throw Error("Leader must create this launch");
    const key = String(o.key);
    if (launches.has(key)) throw Error("Launch already exists");
    launches.add(key);
    this.launch = key;
    await super.onCreate(o);
    this.roomId = this.key.replace(":", "-");
  }
  onDispose() {
    if (this.launch) launches.delete(this.launch);
  }
  protected override async verify(_c: Client, o: Record<string, unknown>) {
    const id = String(o.id);
    if (o.key !== this.key || !seats.includes(id) || (o.create === true) !== (id === "host")) throw Error("Wrong development seat");
    const seat = seats.indexOf(id) as 0 | 1 | 2 | 3;
    return { id, name: "Player " + (seat + 1), seat, leader: seat === 0 };
  }
}
export function localRelay(config = gameConfig) {
  const server = new Server({
    transport: new WebSocketTransport({ maxPayload: PLAYDROP_GAME_CLIENT_MESSAGE_MAX_BYTES }),
    greet: false,
    gracefullyShutdown: false,
  });
  const game = server.define("game", class extends LocalRelay { protected override gameConfig = config; }).filterBy(["key"]);
  server.onShutdown(attachRuntimeRoomPolicy({ game }));
  return server;
}
