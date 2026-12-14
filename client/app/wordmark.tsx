import Link from "next/link";

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label="Marcel home">
      <span className="marcel-mark" aria-hidden="true" />
      marcel
    </Link>
  );
}
