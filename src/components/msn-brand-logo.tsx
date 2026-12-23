export function MsnBrandLogo({
  className = "h-full w-full",
  rounded = "rounded-xl",
}: {
  className?: string;
  rounded?: string;
}) {
  return (
    <img
      src="/msn-logo.jpg"
      alt="MSN Communications — Meesava & Online Works"
      className={`object-contain select-none ${rounded} ${className}`}
      draggable={false}
    />
  );
}
