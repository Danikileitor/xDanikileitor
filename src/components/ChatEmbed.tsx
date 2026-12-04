import { TWITCH_CHANNEL } from '../lib/stream';
import { useTheme } from '../lib/theme';

/** Chat de Twitch en directo. Sigue el tema de la web (el modo oscuro de Twitch se pide con `darkpopout`). */
export function ChatEmbed() {
  const theme = useTheme();
  const dark = theme === 'dark' ? '&darkpopout' : '';
  const src = `https://www.twitch.tv/embed/${TWITCH_CHANNEL}/chat?parent=${encodeURIComponent(window.location.hostname)}${dark}`;
  return <iframe className="chat" title="Chat de Twitch" src={src} />;
}
