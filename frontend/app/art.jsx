export function Spark() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" fill="currentColor">
      <path d="M13 4Q14 15 25 17Q14 18 13 30Q11 19 1 17Q11 15 13 4M25 1Q26 7 31 8Q26 9 25 15Q24 9 19 8Q24 7 25 1" />
    </svg>
  );
}
export function Reel() {
  return (
    <svg width="150" height="90" viewBox="0 0 180 106" aria-hidden="true">
      <defs>
        <linearGradient id="film" x2=".85" y2="1">
          <stop stopColor="#66bcff" />
          <stop offset="1" stopColor="#155afa" />
        </linearGradient>
        <linearGradient id="back" x2="1" y2="1">
          <stop stopColor="#aacaff" />
          <stop offset="1" stopColor="#548bff" />
        </linearGradient>
        <filter id="shadow" x="-60%" y="-60%" width="220%" height="240%">
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="5"
            floodColor="#236dff"
            floodOpacity=".25"
          />
        </filter>
      </defs>
      <ellipse cx="90" cy="94" rx="54" ry="5" fill="#daeaff" />
      <g transform="rotate(11 96 46)">
        <rect x="58" y="12" width="81" height="63" rx="11" fill="url(#back)" />
        <path
          d="M66 19H130"
          stroke="white"
          strokeOpacity=".6"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(-9 85 58)" filter="url(#shadow)">
        <rect
          x="40"
          y="24"
          width="89"
          height="64"
          rx="12"
          fill="url(#film)"
          stroke="white"
          strokeWidth="1.5"
        />
        <path
          d="M49 31H121M49 80H121"
          stroke="white"
          strokeOpacity=".78"
          strokeDasharray="6 5"
          strokeWidth="4"
        />
        <path
          d="M76 45Q76 41 80 43L99 54Q102 56 99 58L80 69Q76 71 76 67Z"
          fill="white"
        />
      </g>
      <path
        fill="#89b6ff"
        d="M27 24Q28 32 36 33Q28 34 27 42Q26 34 18 33Q26 32 27 24M151 53Q152 62 161 63Q152 64 151 73Q150 64 141 63Q150 62 151 53"
      />
      <circle cx="32" cy="77" r="3" fill="#b6d6ff" />
      <circle cx="155" cy="28" r="3" fill="#91c3ff" />
    </svg>
  );
}
