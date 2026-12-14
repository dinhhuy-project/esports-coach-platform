import { CreationDialog } from "../creation-dialog";
import { TournamentForm } from "./forms";
export function CreateTournament() {
  return <CreationDialog title="Tạo giải đấu"><TournamentForm/></CreationDialog>;
}
