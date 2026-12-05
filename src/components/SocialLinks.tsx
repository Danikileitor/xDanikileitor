import {
  siGithub,
  siInstagram,
  siLinktree,
  siTwitch,
  siX,
  siYoutube,
} from "simple-icons";

// Fuente: https://linktr.ee/Danikileitor (solo enlaces con URL pública verificada). Iconos: simple-icons (CC0).
const LINKS = [
  {
    label: "Twitch",
    href: "https://www.twitch.tv/xdanikileitor",
    icon: siTwitch,
  },
  {
    label: "YouTube",
    href: "https://youtube.com/@Danikileitor",
    icon: siYoutube,
  },
  { label: "X / Twitter", href: "https://x.com/Danikileitor", icon: siX },
  {
    label: "Instagram",
    href: "https://instagram.com/Danikileitor",
    icon: siInstagram,
  },
  { label: "GitHub", href: "https://github.com/Danikileitor", icon: siGithub },
  {
    label: "Todos mis enlaces",
    href: "https://linktr.ee/Danikileitor",
    icon: siLinktree,
  },
] as const;

export function SocialLinks() {
  return (
    <ul className="socials">
      {LINKS.map((l) => (
        <li key={l.href}>
          <a href={l.href} target="_blank" rel="noopener noreferrer">
            <svg
              className="socials__icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path d={l.icon.path} fill="currentColor" />
            </svg>
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
