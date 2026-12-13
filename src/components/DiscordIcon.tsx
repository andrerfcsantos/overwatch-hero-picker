interface DiscordIconProps {
  className?: string;
  /** Empty when a visible label next to the icon already names it. */
  title: string;
}

/**
 * Discord's mark on its blurple disc, drawn inline: the 512px WebP it
 * replaces was 11 KB for a 24px icon, fetched on every page.
 */
export default function DiscordIcon({ className, title }: DiscordIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={24}
      height={24}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
    >
      <circle cx="12" cy="12" r="12" fill="#7289da" />
      <path
        transform="translate(5.4 5.4) scale(0.55)"
        fill="#fff"
        d="icon-discord"
      />
    </svg>
  );
}
