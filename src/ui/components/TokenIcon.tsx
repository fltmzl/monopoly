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
          <path d="M4.5 11c2.5 1.8 12.5 1.8 15 0" />
          <path d="M5.8 8.2c3 2.1 9 2.2 12.4 0" />
          <path d="M7.5 5.8c2.4 1.3 6.6 1.3 9 0" />
          <path d="M6.2 12l-1.5 7.5 3-1.2" />
          <path d="M7.5 12.5v2a4.5 4.5 0 0 0 9 0v-2" />
        </svg>
      )
    case 'mouse':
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
          <circle cx="7" cy="7.5" r="3.5" />
          <circle cx="17" cy="7.5" r="3.5" />
          <path d="M6.5 11.5c0 4.2 2.4 7.5 5.5 7.5s5.5-3.3 5.5-7.5a5.5 5.5 0 0 0-11 0Z" />
          <circle cx="12" cy="15.5" r="1" fill="currentColor" />
          <path d="M4 14.5h3M17 14.5h3M4.5 16.5l2.5-.5M19.5 16.5l-2.5-.5" />
        </svg>
      )
    case 'pig':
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
          <path d="M5.5 9.5L4 5.5l4 1.8" />
          <path d="M18.5 9.5L20 5.5l-4 1.8" />
          <circle cx="12" cy="13" r="7" />
          <ellipse cx="12" cy="14.5" rx="3.5" ry="2.4" />
          <circle cx="10.7" cy="14.5" r="0.6" fill="currentColor" />
          <circle cx="13.3" cy="14.5" r="0.6" fill="currentColor" />
          <circle cx="9.2" cy="10.8" r="0.7" fill="currentColor" />
          <circle cx="14.8" cy="10.8" r="0.7" fill="currentColor" />
        </svg>
      )
    case 'caping':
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
          <path d="M2.5 11.5L12 4.5l9.5 7z" />
          <path d="M7.5 11.5v2.5a4.5 4.5 0 0 0 9 0v-2.5" />
          <path d="M9.5 18l-2 2.5M14.5 18l2 2.5" />
        </svg>
      )
    case 'cowboy':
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
          <path d="M7.5 11L8.8 5.2Q12 6.6 15.2 5.2L16.5 11" />
          <path d="M7.8 9.2h8.4" />
          <path d="M3 9.6Q5.5 12.6 12 12.6Q18.5 12.6 21 9.6" />
          <path d="M8 12.3v1.6a4 4 0 0 0 8 0v-1.6" />
          <path d="M7.5 16.5L12 21l4.5-4.5z" />
        </svg>
      )
    case 'barbie':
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
          <circle cx="12" cy="7.5" r="3.2" />
          <path d="M15 6.5c2.2-.8 4.2.5 4.2 2.8 0 1.6-.9 2.7-1.6 3.5" />
          <path d="M9.5 11.5L12 13l2.5-1.5" />
          <path d="M9.5 12.5L7 20.5h10l-2.5-8" />
          <path d="M8.5 5l1.5 1M15.5 5L14 6" />
        </svg>
      )
    case 'lion':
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
          <circle cx="12" cy="12" r="5" />
          <path d="M12 3l1.8 2.4L16.5 4l.3 3 2.8 1.2-1.2 2.8 2 2.2-2.4 1.8.2 3-3 .2L13.5 21 12 19.2 10.5 21l-1.7-2.8-3-.2.2-3-2.4-1.8 2-2.2L4.4 8.2 7.2 7l.3-3 2.7 1.4z" />
          <path d="M10.5 13.5h3l-1.5 1.8z" />
        </svg>
      )
    case 'monkey':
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
          <circle cx="12" cy="12" r="6" />
          <circle cx="4.5" cy="11.5" r="2.2" />
          <circle cx="19.5" cy="11.5" r="2.2" />
          <path d="M8.5 9.5l2 1.2M15.5 9.5l-2 1.2" />
          <path d="M14.5 7.5l2 4" />
          <path d="M9 15.2c1.5 1.2 4.5 1.2 6 0" />
        </svg>
      )
    case 'supra':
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
          <circle cx="6.5" cy="17.5" r="3" />
          <circle cx="17.5" cy="17.5" r="3" />
          <path d="M6.5 17.5L10 12h4.5l3 5.5" />
          <path d="M14.5 12l1.8-4.5H19" />
          <circle cx="11.5" cy="7" r="2.2" />
        </svg>
      )
    case 'shinchan':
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
          {/* Shinchan iconic round chubby head, thick eyebrows & "O" mouth */}
          <circle cx="12" cy="12" r="7.2" />
          <path d="M7.8 9.2h3.1M13.1 9.2h3.1" strokeWidth={2.8} />
          <circle cx="9.4" cy="12.2" r="1.2" fill="currentColor" />
          <circle cx="14.6" cy="12.2" r="1.2" fill="currentColor" />
          <circle cx="12" cy="15.8" r="1.3" />
        </svg>
      )
    case 'elephant':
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
          {/* Cute chubby elephant head with big floppy ears & curled trunk */}
          <path d="M6.8 9.2C3.4 8.6 2.8 14.8 6.8 14.6" />
          <path d="M17.2 9.2C20.6 8.6 21.2 14.8 17.2 14.6" />
          <circle cx="12" cy="11.5" r="5.5" />
          <circle cx="10.2" cy="10.8" r="0.9" fill="currentColor" />
          <circle cx="13.8" cy="10.8" r="0.9" fill="currentColor" />
          <path d="M12 14.2v3.6c0 1.4 1.8 1.6 2.4 0.5" />
        </svg>
      )
  }
}
