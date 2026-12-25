/** Decorative: the product name or a heading always stands next to it. */
export function Logo({ className }: { className?: string }) {
  return <img src="/logo.svg" alt="" width={64} height={64} className={className} />;
}
