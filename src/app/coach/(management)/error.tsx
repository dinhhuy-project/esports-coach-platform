"use client";

export default function ManagementError({ reset }: { reset: () => void }) {
  return <section className="panel"><h1>Chưa thể tải dữ liệu</h1><button onClick={reset}>Thử lại</button></section>;
}
