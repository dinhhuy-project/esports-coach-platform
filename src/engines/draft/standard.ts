import { z } from "zod";
import { roles } from "@/config/player-analytics";

export const standardVersion = "standard-1.0.0";
export const sideSchema = z.enum(["BLUE", "RED"]);
export type DraftSide = z.infer<typeof sideSchema>;
export const sides = sideSchema.options;
export const otherSide = (side: DraftSide): DraftSide => (side === "BLUE" ? "RED" : "BLUE");
const championId = z.number().int().positive().max(2147483647);
export const actionSchema = z.strictObject({ kind: z.enum(["BAN", "PICK"]), side: sideSchema, championId });
export type DraftAction = z.infer<typeof actionSchema>;
export const catalogSchema = z
  .array(
    z.object({
      id: championId,
      name: z.string().min(1),
      slug: z.string().min(1),
      catalogVersion: z.string().min(1),
    }),
  )
  .min(20)
  .refine((rows) => new Set(rows.map((c) => c.id)).size === rows.length);
const roleMap = z.partialRecord(z.enum(roles), championId);
export const assignmentsSchema = z.strictObject({ BLUE: roleMap, RED: roleMap });
export type Assignments = z.infer<typeof assignmentsSchema>;
export type DraftState = { actions: DraftAction[]; assignments: Assignments };
export const initialDraft = (): DraftState => ({ actions: [], assignments: { BLUE: {}, RED: {} } });

function phase(kind: DraftAction["kind"], order: DraftSide[]) {
  return order.map((side) => ({ kind, side }));
}
export const standardTurns = [
  ...phase("BAN", ["BLUE", "RED", "BLUE", "RED", "BLUE", "RED"]),
  ...phase("PICK", ["BLUE", "RED", "RED", "BLUE", "BLUE", "RED"]),
  ...phase("BAN", ["RED", "BLUE", "RED", "BLUE"]),
  ...phase("PICK", ["RED", "BLUE", "BLUE", "RED"]),
] as const;
export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("PLAY"), action: actionSchema }),
  z.strictObject({
    type: z.literal("ASSIGN"),
    side: sideSchema,
    role: z.enum(roles),
    championId: championId.nullable(),
  }),
  z.strictObject({ type: z.literal("UNDO") }),
  z.strictObject({ type: z.literal("RESET") }),
  z.strictObject({ type: z.literal("CONFIRM") }),
  z.strictObject({ type: z.literal("CLONE") }),
]);
export type Command = z.infer<typeof commandSchema>;
export class DraftRuleError extends Error {}

function play(actions: DraftAction[], action: DraftAction, catalog: ReadonlySet<number>) {
  const turn = standardTurns[actions.length];
  if (!turn || turn.kind !== action.kind || turn.side !== action.side)
    throw new DraftRuleError("Sai lượt cấm/chọn hoặc bên thực hiện.");
  if (!catalog.has(action.championId)) throw new DraftRuleError("Tướng nằm ngoài danh mục của bản draft.");
  if (actions.some((a) => a.championId === action.championId))
    throw new DraftRuleError("Tướng đã bị cấm hoặc đã được chọn.");
  return [...actions, action];
}
export function picked(actions: DraftAction[], side: DraftSide) {
  return actions.filter((a) => a.kind === "PICK" && a.side === side).map((a) => a.championId);
}
export function restoreDraft(
  actions: DraftAction[],
  assignments: Assignments,
  catalog: ReadonlySet<number>,
): DraftState {
  const validated = actions.reduce<DraftAction[]>((prior, action) => play(prior, action, catalog), []);
  for (const side of sides) {
    const assigned = Object.values(assignments[side]),
      picks = picked(validated, side);
    if (new Set(assigned).size !== assigned.length || assigned.some((id) => !picks.includes(id)))
      throw new DraftRuleError("Phân vai không khớp những tướng đã chọn của bên này.");
  }
  return { actions: validated, assignments };
}
export function reduceDraft(
  state: DraftState,
  command: Command,
  ownSide: DraftSide,
  catalog: ReadonlySet<number>,
): DraftState {
  switch (command.type) {
    case "PLAY":
      return { ...state, actions: play(state.actions, command.action, catalog) };
    case "ASSIGN": {
      const { side, role, championId: id } = command;
      const map = { ...state.assignments[side] };
      if (id !== null && !picked(state.actions, side).includes(id))
        throw new DraftRuleError("Chỉ gán được tướng bên này đã chọn.");
      const previous = roles.find((r) => id !== null && map[r] === id);
      if (previous && previous !== role) {
        if (map[role] !== undefined) map[previous] = map[role];
        else delete map[previous];
      }
      if (id === null) delete map[role];
      else map[role] = id;
      return { ...state, assignments: { ...state.assignments, [side]: map } };
    }
    case "UNDO": {
      const last = state.actions.at(-1);
      if (!last) throw new DraftRuleError("Chưa có lượt để hoàn tác.");
      const map = { ...state.assignments[last.side] };
      for (const role of roles) if (map[role] === last.championId) delete map[role];
      return { actions: state.actions.slice(0, -1), assignments: { ...state.assignments, [last.side]: map } };
    }
    case "RESET":
      return initialDraft();
    case "CONFIRM":
      if (
        state.actions.length !== standardTurns.length ||
        roles.some((r) => state.assignments[ownSide][r] === undefined)
      )
        throw new DraftRuleError("Cần hoàn tất 20 lượt và gán đủ năm vai trò đội nhà.");
      return state;
    case "CLONE":
      return structuredClone(state);
  }
}
