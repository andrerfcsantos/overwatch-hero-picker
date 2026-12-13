import {
  ROLE_ICON_FILL,
  ROLE_ICON_OPACITY,
  ROLE_ICON_VIEWBOX,
  roleIconPath,
} from "@/lib/roleIcons";

interface RoleIconProps {
  roleKey: string;
  className?: string;
  alt: string;
}

/** A role's icon, drawn inline (see lib/roleIcons). */
export default function RoleIcon({ roleKey, className, alt }: RoleIconProps) {
  const path = roleIconPath(roleKey);
  if (!path) return null;

  return (
    <svg
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      // An empty alt marks the image as decoration, next to text that already
      // names it.
      aria-hidden={alt ? undefined : true}
      className={className}
      viewBox={ROLE_ICON_VIEWBOX}
      // Fills the box it is given, as the sprite slice it replaces did.
      preserveAspectRatio="none"
      focusable="false"
    >
      <path fill={ROLE_ICON_FILL} fillOpacity={ROLE_ICON_OPACITY} d={path} />
    </svg>
  );
}
