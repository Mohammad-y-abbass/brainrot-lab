export function TypingDots({ label }: { label: string }) {
  return (
    <span role="status" className="flex h-5 items-center gap-1">
      <span className="sr-only">{label}</span>
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-current opacity-70"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
