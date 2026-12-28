const STREET_TOP = 690

const BUILDINGS = [
  { x: 0, width: 90, height: 150 },
  { x: 96, width: 70, height: 230 },
  { x: 172, width: 110, height: 180 },
  { x: 288, width: 64, height: 290 },
  { x: 358, width: 96, height: 210 },
  { x: 460, width: 76, height: 330 },
  { x: 542, width: 104, height: 190 },
  { x: 652, width: 68, height: 270 },
  { x: 726, width: 88, height: 380 },
  { x: 820, width: 72, height: 240 },
  { x: 898, width: 100, height: 310 },
  { x: 1004, width: 80, height: 200 },
  { x: 1090, width: 66, height: 350 },
  { x: 1162, width: 108, height: 220 },
  { x: 1276, width: 74, height: 280 },
  { x: 1356, width: 92, height: 170 },
  { x: 1454, width: 146, height: 240 },
]

const CAR_LIGHTS = [
  { y: 728, color: 'red', delay: 0.9 },
  { y: 752, color: 'red', delay: 0.5 },
  { y: 812, color: 'white', delay: 0.6 },
  { y: 838, color: 'white', delay: 1 },
]

// Chooses which windows of a building have light.
function getWindows(width: number, height: number) {
  const windows = []
  for (let y = 22; y < height - 20; y += 26) {
    for (let x = 14; x < width - 12; x += 20) {
      const isLit = ((x * y) / 4 + width) % 7 < 3
      if (isLit) windows.push({ x, y })
    }
  }
  return windows
}

// Draws the city and the street of the intro.
export default function CityScene() {
  return (
    <svg className="intro-city" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="intro-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#08080a" />
          <stop offset="0.55" stopColor="#2a0a10" />
          <stop offset="0.77" stopColor="#a3121f" />
        </linearGradient>
        <linearGradient id="intro-red-light">
          <stop offset="0" stopColor="#ff2d3a" />
          <stop offset="1" stopColor="#ff2d3a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="intro-white-light">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#intro-sky)" />
      <path className="intro-mountains" d="M0 560 L170 430 L300 500 L520 330 L700 450 L860 360 L1060 490 L1270 340 L1430 450 L1600 390 V700 H0 Z" />

      {BUILDINGS.map((building, index) => (
        <g key={building.x} transform={`translate(${building.x} ${STREET_TOP - building.height})`}>
          <g className="intro-building" style={{ animationDelay: `${(index % 6) * 0.08}s` }}>
            <rect width={building.width} height={building.height} />
            {getWindows(building.width, building.height).map((light, lightIndex) => (
              <rect
                key={`${light.x}-${light.y}`}
                className="intro-window"
                x={light.x}
                y={light.y}
                width="7"
                height="10"
                style={{ animationDelay: `${0.7 + ((lightIndex * 5 + index) % 12) * 0.09}s` }}
              />
            ))}
          </g>
        </g>
      ))}

      <rect y={STREET_TOP} width="1600" height="210" fill="#0b0b0e" />
      <line className="intro-street-edge" x1="0" x2="1600" y1={STREET_TOP} y2={STREET_TOP} />
      <line className="intro-lane" x1="0" x2="1800" y1="782" y2="782" />

      {CAR_LIGHTS.map((light) => (
        <rect
          key={light.y}
          className={`intro-car-light intro-car-light-${light.color}`}
          y={light.y}
          width="460"
          height="5"
          rx="2.5"
          fill={`url(#intro-${light.color}-light)`}
          style={{ animationDelay: `${light.delay}s` }}
        />
      ))}
    </svg>
  )
}
