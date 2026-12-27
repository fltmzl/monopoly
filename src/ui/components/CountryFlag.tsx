import { withAssetVersion } from '../../assetUrl'
import type { AsianCountryCode } from '../../engine'

export function CountryFlag({
  code,
  className = 'h-5 w-7',
}: {
  code: AsianCountryCode
  className?: string
}) {
  if (code.startsWith('jt_')) {
    return (
      <img
        src={withAssetVersion(`/logos/jateng/${code}.webp`)}
        alt={code.toUpperCase()}
        className={`shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${className}`}
      />
    )
  }

  return (
    <svg
      viewBox="0 0 30 20"
      className={`shrink-0 rounded-[4px] border border-white/30 shadow-sm ${className}`}
      aria-label={code.toUpperCase()}
    >
      {code === 'id' && (
        <>
          <rect width="30" height="10" fill="#ef4444" />
          <rect y="10" width="30" height="10" fill="#ffffff" />
        </>
      )}
      {code === 'jp' && (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          <circle cx="15" cy="10" r="5.5" fill="#dc2626" />
        </>
      )}
      {code === 'vn' && (
        <>
          <rect width="30" height="20" fill="#dc2626" />
          <polygon
            points="15,4 16.8,8.5 21.5,8.5 17.7,11.3 19.1,15.8 15,13 10.9,15.8 12.3,11.3 8.5,8.5 13.2,8.5"
            fill="#facc15"
          />
        </>
      )}
      {code === 'th' && (
        <>
          <rect width="30" height="20" fill="#ef4444" />
          <rect y="3.5" width="30" height="13" fill="#ffffff" />
          <rect y="6.8" width="30" height="6.4" fill="#1d4ed8" />
        </>
      )}
      {code === 'sg' && (
        <>
          <rect width="30" height="10" fill="#ef4444" />
          <rect y="10" width="30" height="10" fill="#ffffff" />
          <circle cx="7.5" cy="5" r="3" fill="#ffffff" />
          <circle cx="8.7" cy="5" r="2.5" fill="#ef4444" />
          <circle cx="11.5" cy="4" r="0.7" fill="#ffffff" />
          <circle cx="13" cy="5.5" r="0.7" fill="#ffffff" />
          <circle cx="11.5" cy="6.8" r="0.7" fill="#ffffff" />
        </>
      )}
      {code === 'my' && (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          {[0, 4, 8, 12, 16].map((y) => (
            <rect key={y} y={y} width="30" height="2" fill="#dc2626" />
          ))}
          <rect width="15" height="11" fill="#1e3a8a" />
          <circle cx="6.5" cy="5.5" r="3" fill="#facc15" />
          <circle cx="7.6" cy="5.5" r="2.4" fill="#1e3a8a" />
          <circle cx="10.8" cy="5.5" r="1.6" fill="#facc15" />
        </>
      )}
      {code === 'cn' && (
        <>
          <rect width="30" height="20" fill="#dc2626" />
          <polygon
            points="6.5,3 7.5,5.8 10.5,5.8 8.1,7.5 9,10.2 6.5,8.5 4,10.2 4.9,7.5 2.5,5.8 5.5,5.8"
            fill="#facc15"
          />
          <circle cx="12.5" cy="3.5" r="0.8" fill="#facc15" />
          <circle cx="14" cy="5.5" r="0.8" fill="#facc15" />
          <circle cx="13.5" cy="8" r="0.8" fill="#facc15" />
          <circle cx="11.5" cy="9.8" r="0.8" fill="#facc15" />
        </>
      )}
      {code === 'kr' && (
        <>
          <rect width="30" height="20" fill="#ffffff" />
          <path d="M11,10 A4,4 0 0,1 19,10 Z" fill="#ef4444" />
          <path d="M11,10 A4,4 0 0,0 19,10 Z" fill="#1d4ed8" />
          <rect x="4" y="4" width="4" height="1" fill="#0f172a" />
          <rect x="4" y="6" width="4" height="1" fill="#0f172a" />
          <rect x="22" y="4" width="4" height="1" fill="#0f172a" />
          <rect x="22" y="14" width="4" height="1" fill="#0f172a" />
          <rect x="4" y="14" width="4" height="1" fill="#0f172a" />
        </>
      )}
      {code === 'kh' && (
        <>
          <rect width="30" height="20" fill="#032ea1" />
          <rect y="5" width="30" height="10" fill="#e00025" />
          <polygon points="10,14 12,8 14,14" fill="#ffffff" />
          <polygon points="13,14 15,6 17,14" fill="#ffffff" />
          <polygon points="16,14 18,8 20,14" fill="#ffffff" />
          <rect x="9" y="13.5" width="12" height="1.5" fill="#ffffff" />
        </>
      )}
      {code === 'in' && (
        <>
          <rect width="30" height="6.7" fill="#ff9933" />
          <rect y="6.7" width="30" height="6.6" fill="#ffffff" />
          <rect y="13.3" width="30" height="6.7" fill="#138808" />
          <circle cx="15" cy="10" r="2.3" fill="none" stroke="#000080" strokeWidth="1" />
          <circle cx="15" cy="10" r="0.8" fill="#000080" />
        </>
      )}
      {code === 'ae' && (
        <>
          <rect width="8" height="20" fill="#ff0000" />
          <rect x="8" width="22" height="6.7" fill="#00732f" />
          <rect x="8" y="6.7" width="22" height="6.6" fill="#ffffff" />
          <rect x="8" y="13.3" width="22" height="6.7" fill="#000000" />
        </>
      )}
    </svg>
  )
}
