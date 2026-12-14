import Link from "next/link";

export function BackButton({ href }: { href: string }) {
  return <div className="page-back screen-only">
    <Link href={href} className="page-back-button">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m12 19-7-7 7-7M5 12h14" />
      </svg>
      Quay lại
    </Link>
  </div>;
}
