import { Car, Cat, Crown, Gem, Plane, Rocket, Ship, Sparkles } from 'lucide-react'
import type { TokenShape } from '../../engine'

export function TokenIcon({
  shape,
  className = 'h-4 w-4',
}: {
  shape: TokenShape
  className?: string
}) {
  switch (shape) {
    case 'crown':
      return <Crown className={className} />
    case 'rocket':
      return <Rocket className={className} />
    case 'car':
      return <Car className={className} />
    case 'hat':
      return <Sparkles className={className} />
    case 'ship':
      return <Ship className={className} />
    case 'plane':
      return <Plane className={className} />
    case 'gem':
      return <Gem className={className} />
    case 'cat':
      return <Cat className={className} />
    case 'turban':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M5 11a7 7 0 0 1 14 0" />
          <path d="M4.5 11.5c2.2 1.6 12.8 1.6 15 0" />
          <path d="M6 7.8c2.6 2.2 8.2 2.6 12 0" />
          <circle cx="12" cy="7.5" r="1.1" />
          <path d="M7 12.5v2a5 5 0 0 0 10 0v-2" />
          <path d="M8.5 17.5c1 2 2.2 3 3.5 3s2.5-1 3.5-3" />
        </svg>
      )
  }
}
