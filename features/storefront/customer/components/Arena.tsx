import { useId } from 'react'

/** Screen-printed court diagrams, shared by the fixture masthead and sport directory. */
export function Arena({ sport }: { sport: string }) {
  const id = useId().replace(/:/g, '')
  const ball = sport === 'basketball',
    pitch = sport === 'soccer',
    grid = sport === 'football',
    tennis = sport === 'tennis'
  return (
    <svg className="arena" viewBox="0 0 540 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <filter id={id + 'grain'}>
          <feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <radialGradient id={id + 'light'} cx="25%" cy="20%" r="85%">
          <stop stopColor="white" stopOpacity=".38" />
          <stop offset=".55" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#100e26" stopOpacity=".42" />
        </radialGradient>
      </defs>
      <g transform="rotate(-28 280 165)">
        <path fill={pitch ? '#199480' : ball ? '#a384f5' : grid ? '#3589cd' : '#ff6238'} d="M-100 -200h800v720h-800z" />
        <path fill="#151622" opacity=".17" d="M-100 0h800v74h-800zM-100 308h800v110h-800z" />
        <g stroke="#fff5de" strokeWidth="6" fill="none">
          <path d="M-90 73H700M-90 310H700M42 73v240M500 -200v720" />
          {tennis ? (
            <path d="M-100 191H325M325 73v236M-90 26H700M-90 355H700" />
          ) : grid ? (
            <path strokeDasharray="3 12" strokeWidth="18" d="M-90 106H700M-90 275H700" />
          ) : (
            <>
              <circle cx="255" cy="190" r="163" />
              <path d="M255 73v237" />
            </>
          )}
        </g>
        <path d="M302 112l430 390H420L166 235Z" fill="#130e26" opacity=".54" />
        <circle
          cx="238"
          cy="171"
          r="94"
          fill={tennis ? '#edff61' : ball ? '#ff743a' : grid ? '#803322' : '#fff6dc'}
          transform={grid ? 'scale(1 .68) translate(0 76)' : ''}
        />
        <g fill="none" stroke={ball ? '#171924' : '#fffcf0'} strokeWidth={ball ? 5 : 9}>
          {tennis ? (
            <path d="M148 145C224 143 257 113 247 78 M328 195C252 195 225 233 230 264" />
          ) : ball ? (
            <path d="M144 171H332M238 77V265M179 98Q260 171 179 244M297 98Q216 171 297 244" />
          ) : grid ? (
            <path d="M180 169H296M200 148v42m20-42v42m20-42v42m20-42v42m20-42v42" />
          ) : pitch ? (
            <path
              fill="#171924"
              stroke="#171924"
              strokeWidth="3"
              d="M238 124l43 31-16 51h-54l-16-51zM238 124V91l-26-10q26-8 52 0l-26 10M281 155l32-10 2-27q15 20 17 51l-19-24M265 206l19 28 26-3q-16 19-44 30l18-27M211 206l-19 28-26-3q16 19 44 30l-18-27M195 155l-32-10-2-27q-15 20-17 51l19-24"
            />
          ) : (
            <path stroke="#191821" d="M177 184h120m-104-30h120m-152 60h120" />
          )}
        </g>
        <circle
          cx="238"
          cy="171"
          r="94"
          fill={'url(#' + id + 'light)'}
          transform={grid ? 'scale(1 .68) translate(0 76)' : ''}
        />
      </g>
      <rect
        width="100%"
        height="100%"
        filter={'url(#' + id + 'grain)'}
        opacity=".36"
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  )
}

export function SportMark({ sport }: { sport: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      width="20"
      height="20"
    >
      {sport === 'football' ? (
        <path d="M3 21Q1 2 21 3Q22 22 3 21ZM8 16l8-8m-7 3 4 4m-2-6 4 4" />
      ) : (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path
            d={
              sport === 'tennis'
                ? 'M3 9Q10 10 10 3M14 21Q14 14 21 15'
                : sport === 'basketball'
                  ? 'M2 12H22M12 2V22M6 4Q15 12 6 20M18 4Q9 12 18 20'
                  : sport === 'soccer'
                    ? 'M12 7l5 4-2 5H9l-2-5zM12 7V2M7 11 3 9m14 2 4-2M9 16l-3 4m9-4 3 4'
                    : 'M6 12h12m-6-6v12'
            }
          />
        </>
      )}
    </svg>
  )
}
