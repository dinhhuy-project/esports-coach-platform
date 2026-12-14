import {QueryForm} from "../../../query-form";
export function MatrixFilters({source,patch,prep,matrix}:{source:"RIOT"|"DEMO";patch:string|null;prep?:string;matrix:"solo"|"flex"}){
 return <QueryForm className="panel slots">
  {prep&&<input type="hidden" name="prep" value={prep}/>}
  <input type="hidden" name="matrix" value={matrix}/>
  <label>Nguồn dữ liệu<select name="source" defaultValue={source}><option value="RIOT">Riot</option><option value="DEMO">DEMO</option></select></label>
  <label>Patch<input name="patch" defaultValue={patch??""} placeholder="Tất cả" pattern="[0-9]{1,3}[.][0-9]{1,3}"/></label>
  <button>Áp dụng bộ lọc</button>
 </QueryForm>;
}
