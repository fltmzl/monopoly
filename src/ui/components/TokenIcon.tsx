import { Car, Crown, Rocket, Sparkles } from 'lucide-react'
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
  }
}
