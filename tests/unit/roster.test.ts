import { expect, it } from "vitest";
import { memberInput, roleInput, rosterSize } from "@/modules/teams/contracts";

it("requires the primary role in a nonempty set of distinct canonical roles", () => {
  expect(roleInput.safeParse({ primaryRole: "MID", eligibleRoles: ["TOP", "MID"] }).success).toBe(true);
  for (const eligibleRoles of [[], ["TOP"], ["MID", "MID"], ["MID", "UNKNOWN"]]) {
    expect(roleInput.safeParse({ primaryRole: "MID", eligibleRoles }).success).toBe(false);
  }
});

it("accepts exactly one player source and rejects client-assigned roster slots", () => {
  const playerId = crypto.randomUUID();
  const roles = { primaryRole: "TOP", eligibleRoles: ["TOP"] };
  const player = { displayName: "A", gameName: "A", tagLine: "VN", platform: "vn2" };
  expect(memberInput.parse({ player, ...roles })).toMatchObject({ player: { platform: "VN2" } });
  expect(memberInput.safeParse({ playerId, ...roles }).success).toBe(true);
  expect(memberInput.safeParse({ player, playerId, ...roles }).success).toBe(false);
  expect(memberInput.safeParse({ playerId, ...roles, homeSlot: 1 }).success).toBe(false);
});

it("requires exactly six home members for the lineup size prerequisite", () => {
  for (const count of [0, 5, 7]) expect(rosterSize("HOME", count).meetsHomeSize).toBe(false);
  expect(rosterSize("HOME", 6).meetsHomeSize).toBe(true);
  expect(rosterSize("OPPONENT", 6).meetsHomeSize).toBe(false);
});
