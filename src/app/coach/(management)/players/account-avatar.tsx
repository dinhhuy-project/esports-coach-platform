"use client";
import Image from "next/image";
import { useState } from "react";

export function AccountAvatar({ iconId, level }: { iconId: number | null; level: number | null }) {
  const [failed, setFailed] = useState(false);
  return <div className="riot-account-avatar">
    {iconId !== null && !failed
      ? <Image unoptimized width={112} height={112} alt="Ảnh đại diện tài khoản Riot"
          src={`https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/${iconId}.png`}
          onError={() => setFailed(true)} />
      : <div className="riot-account-avatar-empty" role="img" aria-label="Chưa có ảnh đại diện Riot">?</div>}
    <span className="account-level" aria-label={level !== null ? "Cấp tài khoản " + level : "Chưa có cấp tài khoản"}>{level ?? "—"}</span>
  </div>;
}
