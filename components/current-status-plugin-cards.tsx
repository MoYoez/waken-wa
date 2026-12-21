import {
  Activity, BookOpen, Bot, Brain, Calendar, Camera, Clock, Cloud, Code, Coffee, Cpu, Flame, Gamepad2, Gift,
  Globe, Headphones, Heart, House, Laptop, Leaf, Lightbulb, Link, type LucideIcon, MapPin, MessageCircle, Mic,
  Monitor, Moon, Music, Palette, PenLine, Phone, Plane, Radio, Rocket, Smartphone, Sparkles, Star, Sun,
  Terminal, Timer, Trophy, Tv, Video, Zap,
} from 'lucide-react'

import type { PluginDisplayIcon, PublicPluginCard } from '@/types/plugin-cards'

const ICONS: Record<PluginDisplayIcon, LucideIcon> = {
  activity: Activity, bot: Bot, 'book-open': BookOpen, brain: Brain, calendar: Calendar, camera: Camera,
  clock: Clock, cloud: Cloud, code: Code, coffee: Coffee, cpu: Cpu, flame: Flame, 'gamepad-2': Gamepad2,
  gift: Gift, globe: Globe, headphones: Headphones, heart: Heart, house: House, laptop: Laptop, leaf: Leaf,
  lightbulb: Lightbulb, link: Link, 'map-pin': MapPin, 'message-circle': MessageCircle, mic: Mic,
  monitor: Monitor, moon: Moon, music: Music, palette: Palette, 'pen-line': PenLine, phone: Phone,
  plane: Plane, radio: Radio, rocket: Rocket, smartphone: Smartphone, sparkles: Sparkles, star: Star,
  sun: Sun, terminal: Terminal, timer: Timer, trophy: Trophy, tv: Tv, video: Video, zap: Zap,
}

/**
 * Registered plugin cards. Each card carries data-plugin-card / data-card and fixed class names
 * (plugin-card, plugin-card-row, plugin-card-icon, plugin-card-text, plugin-card-detail) for the
 * per-plugin CSS written in the admin.
 */
export function CurrentStatusPluginCards({ cards, deviceId }: { cards: PublicPluginCard[]; deviceId?: number | null }) {
  if (cards.length === 0) return null
  return (
    <div className="current-status-plugin-cards space-y-2 pt-3">
      {cards.map(({ pluginId, display }) => (
        <div
          key={pluginId}
          className="plugin-card space-y-1"
          data-plugin-card={pluginId}
          data-plugin-device={deviceId ?? undefined}
          data-card={display.card}
        >
          {display.rows.map((row, index) => {
            const Icon = row.icon ? ICONS[row.icon] : null
            const text = row.url ? (
              <a href={row.url} target="_blank" rel="noopener noreferrer" className="plugin-card-text text-xs font-medium text-foreground/80 underline-offset-2 hover:underline">
                {row.text}
              </a>
            ) : (
              <span className="plugin-card-text text-xs font-medium text-foreground/80">{row.text}</span>
            )
            return (
              <div key={index} className="plugin-card-row grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-start gap-2">
                <span className="plugin-card-icon mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center text-foreground/55" aria-hidden>
                  {Icon ? <Icon className="h-full w-full" /> : null}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate">{text}</p>
                  {row.detail ? <p className="plugin-card-detail text-xs text-muted-foreground">{row.detail}</p> : null}
                </div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
