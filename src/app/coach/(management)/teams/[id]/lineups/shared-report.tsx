import type {Metric,SharedMatchReport} from "@/engines/lineup/shared-report";
import type {FlexContext} from "@/engines/lineup/flex-types";
import {formatDateTime} from "@/lib/datetime";
import {fmt} from "./matrix";
const confidence={INSUFFICIENT:"Mẫu rất nhỏ",LOW:"Mẫu nhỏ",MEDIUM:"Mẫu vừa",HIGH:"Mẫu lớn"};
function Value({metric,total,percent=false}:{metric:Metric;total:number;percent?:boolean}){
 return <><strong>{fmt(metric.value)}{metric.value!==null&&percent?"%":""}</strong><small>{metric.games}/{total} trận có dữ liệu</small></>;
}
export function SharedReport({report:r,members}:{report:SharedMatchReport;members:FlexContext["members"]}){
 const name=(id:string)=>members.find(m=>m.id===id)?.name??id;
 return <section className="panel stack shared-report" aria-label="Phân tích trận chung Flex">
  <div className="row"><h2>Trận chung của {r.players.length} cầu thủ</h2><span className="position-badge">{r.games} trận · {confidence[r.confidence]}</span></div>
  <p>{r.players.map(p=>name(p.id)).join(" · ")}</p>
  <p className="muted">{r.exactRoles?"Đúng các lane đã chọn":"Cùng đội, mọi lane thực tế"} · {r.source} · Patch {r.patch??"tất cả"} · {formatDateTime(r.asOf)}</p>
  {!r.games?<p>Chưa có trận Linh hoạt chứa đủ các cầu thủ đã chọn ở cùng một bên trong cửa sổ dữ liệu. Đồng bộ Linh hoạt cho từng người hoặc kiểm tra bộ lọc; hệ thống không ghép các trận riêng thành trận chung.</p>:<>
   <div className="slots">
    <div className="flex-metric"><span>Kết quả trận chung</span><strong>{r.wins} thắng · {r.losses} thua</strong><small>{r.unknownResults} trận chưa rõ kết quả</small></div>
    <div className="flex-metric"><span>Tỷ lệ thắng thực tế</span><Value metric={r.winRate} total={r.games} percent/></div>
    <div className="flex-metric"><span>Thời lượng trung bình</span><strong>{r.duration.value===null?"Thiếu dữ liệu":Math.floor(Math.round(r.duration.value)/60)+" phút "+(Math.round(r.duration.value)%60)+" giây"}</strong></div>
    <div className="flex-metric"><span>Sát thương/phút của nhóm</span><Value metric={r.groupDpm} total={r.games}/></div>
    <div className="flex-metric"><span>Vàng/phút của nhóm</span><Value metric={r.groupGpm} total={r.games}/></div>
   </div>
   <div className="lineup-scroll shared-stats" role="region" aria-label="Chỉ số cầu thủ trong trận chung" tabIndex={0}>
    <table><caption>Chỉ số chỉ từ {r.games} trận chung</caption><thead><tr><th>Cầu thủ</th><th>K / D / A trung bình</th><th>KDA gộp</th><th>Tham gia hạ gục</th><th>Sát thương/phút</th><th>Vàng/phút</th><th>Lính/phút</th><th>Tầm nhìn/phút</th><th>Sát thương / đội</th></tr></thead>
    <tbody>{r.players.map(p=><tr key={p.id}><th>{name(p.id)}<small>Lane chọn: {p.role}</small></th>
     <td>{fmt(p.kills.value)} / {fmt(p.deaths.value)} / {fmt(p.assists.value)}<small>Mẫu K/D/A: {p.kills.games}/{p.deaths.games}/{p.assists.games}</small></td>
     <td><Value metric={p.kda} total={r.games}/></td><td><Value metric={p.kp} total={r.games} percent/></td>
     <td><Value metric={p.dpm} total={r.games}/></td><td><Value metric={p.gpm} total={r.games}/></td>
     <td><Value metric={p.cspm} total={r.games}/></td><td><Value metric={p.vspm} total={r.games}/></td>
     <td><Value metric={p.damageShare} total={r.games} percent/></td>
    </tr>)}</tbody></table>
   </div>
   <h3>Cùng tham gia trong timeline</h3>
   <p className="muted">Có timeline hợp lệ ở {r.timelineGames}/{r.games} trận. Chỉ tính sự kiện có credit người hạ gục và hỗ trợ rõ ràng.</p>
   <div className="slots">{(["kills","objectives"] as const).map(kind=>{
    const t=r[kind];return <div className="flex-metric" key={kind}><span>{kind==="kills"?"Mạng hạ gục":"Mục tiêu"}</span>
     {t.games===0?<strong>Thiếu timeline</strong>:<><strong>{t.shared} sự kiện có ít nhất 2 người</strong><small>{t.all} có đủ {r.players.length} người · {t.any} có thành viên nhóm · {t.total} sự kiện toàn đội</small></>}
    </div>;
   })}</div>
   <details><summary>Danh sách trận làm bằng chứng ({r.games})</summary>
    <div className="lineup-scroll"><table><thead><tr><th>Trận / thời gian</th><th>Kết quả</th><th>Thời lượng</th><th>Lane và K/D/A thực tế</th></tr></thead><tbody>
     {r.matches.map(g=><tr key={g.id}><td>{g.id}<small>{formatDateTime(g.at)}</small></td><td>{g.result===null?"Chưa rõ":g.result?"Thắng":"Thua"}</td>
      <td>{Math.floor(g.duration/60)} phút {Math.floor(g.duration%60)} giây</td>
      <td>{g.roles.map(p=><small key={p.id}>{name(p.id)} · {p.role??"Chưa rõ lane"} · {fmt(p.stats?.kills??null)}/{fmt(p.stats?.deaths??null)}/{fmt(p.stats?.assists??null)}</small>)}</td></tr>)}
    </tbody></table></div>
   </details>
  </>}
  <details><summary>Cách tính và phạm vi dữ liệu</summary>
   <p>{r.version} · Chỉ các trận đã kết thúc có đủ tất cả người được chọn cùng bên, giao cửa sổ tối đa20 trận/người, tối đa20 trận chung. Không khẳng định họ đã vào hàng chờ cùng party.</p>
   <p>KDA = tổng(K+A)/max(1,tổngD) trên các trận đủ K/D/A; chỉ số/phút = tổng chỉ số chia tổng phút của các trận có chỉ số đó. Lính gồm lính đường và quái rừng. Tham gia hạ gục = (K+A)/mạng toàn đội; tỷ trọng sát thương/vàng cần dữ liệu đủ5 người cùng đội, sau đó lấy trung bình tỷ lệ từng trận. Thiếu mẫu hoặc mẫu số0 hiển thị thiếu dữ liệu.</p>
   <p>Credit timeline chỉ ghi nhận người có tên ở sự kiện, không chứng minh toàn bộ diễn biến phối hợp. Thống kê mô tả lịch sử, không dự đoán xác suất thắng hoặc tự chốt đội hình.</p>
  </details>
 </section>;
}
