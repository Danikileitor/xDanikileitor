// Fuente: https://linktr.ee/Danikileitor (solo enlaces con URL pública verificada).
const LINKS = [
  { label: 'Twitch', href: 'https://www.twitch.tv/xdanikileitor' },
  { label: 'YouTube', href: 'https://youtube.com/@Danikileitor' },
  { label: 'X', href: 'https://x.com/Danikileitor' },
  { label: 'Instagram', href: 'https://instagram.com/Danikileitor' },
  { label: 'GitHub', href: 'https://github.com/Danikileitor' },
  { label: 'Todos mis enlaces', href: 'https://linktr.ee/Danikileitor' },
] as const;

export function SocialLinks() {
  return (
    <ul className="socials">
      {LINKS.map((l) => (
        <li key={l.href}>
          <a href={l.href} target="_blank" rel="noopener noreferrer">
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
