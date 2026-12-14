// Verifies the hosted party launch and reads each member’s platform identity.
import { defineRoom, type Client } from "colyseus";
import { playdrop } from "@playdrop/server";
import { driverName } from "../src/net/member-name";
import { Relay } from "./relay";
export class HostedRelay extends Relay {
  constructor(private readonly partyFor: typeof playdrop.social.getParty = auth => playdrop.social.getParty(auth)) {
    super();
  }

  protected override async verify(client: Client, options: Record<string, unknown>) {
    const auth = client.auth;
    if (!auth || !Number.isSafeInteger(auth.userId) || auth.userId <= 0)
      throw new Error("Verified PlayDrop identity required");
    const party = await this.partyFor(auth);
    const member = party?.members.find((m) => m.userId === auth.userId);
    if (
      !party ||
      !member ||
      party.partyId !== this.key.split(":")[0] ||
      !party.launch ||
      this.key !== party.partyId + ":" + party.launch.revision
    )
      throw new Error("Party membership required for this launch");
    const leader = party.leaderUserId === auth.userId;
    // An already reserved seat can arrive without join options, including a returning leader.
    if (options.create !== undefined && (options.create === true) !== leader) throw new Error("Party leader must create the room");
    return {
      id: String(auth.userId),
      name: driverName(member.displayName) || driverName(member.username),
      avatar: auth.selectedProfileAssetRef ?? undefined,
      leader,
    };
  }
}
export const rooms = { game: defineRoom(HostedRelay).filterBy(["key"]) };
