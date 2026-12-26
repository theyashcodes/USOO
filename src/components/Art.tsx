import { useId } from "react";

function Flower({
  x,
  y,
  s = 1,
  color = "#fff8ef",
}: {
  x: number;
  y: number;
  s?: number;
  color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M0 0 Q2 12 -2 19 M0 13q-8 0-9-6 8 0 9 6"
        stroke="#748b65"
        strokeWidth="2"
        fill="#a7bd83"
      />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cy="-4"
          rx="3.2"
          ry="4.4"
          transform={`rotate(${a})`}
          fill={color}
        />
      ))}
      <circle r="2.7" fill="#eeb361" />
    </g>
  );
}
function Bunny({ pink = false }: { pink?: boolean }) {
  const id = useId();
  const fill = pink ? "#ebb0b9" : "#fff0d4",
    edge = pink ? "#ae7781" : "#ad927d";
  return (
    <g stroke={edge} strokeWidth="1.8" strokeLinejoin="round">
      <defs>
        <radialGradient id={id} cx=".36" cy=".25" r=".85">
          <stop stopColor={pink ? "#ffdde0" : "#fffaf0"} />
          <stop offset=".72" stopColor={fill} />
          <stop offset="1" stopColor={pink ? "#d795a4" : "#dfc9af"} />
        </radialGradient>
      </defs>
      <ellipse cx="0" cy="48" rx="37" ry="34" fill={`url(#${id})`} />
      <ellipse cx="-23" cy="72" rx="18" ry="10" fill={fill} />
      <ellipse cx="24" cy="72" rx="18" ry="10" fill={fill} />
      <path
        d="M-42 0 Q-45-22-28-32 C-43-85-22-99-13-39 Q-4-42 5-39 C1-98 26-104 21-34 Q45-24 46 2 C50 46-40 48-42 0Z"
        fill={`url(#${id})`}
      />
      <path
        d="M-23-40q-14-41-6-41 7-1 11 40 M11-42q-1-39 7-42 4 7-2 42"
        stroke="none"
        fill="#eab0b1"
      />
      <g fill="#eb9da4" stroke="none" opacity=".72">
        <ellipse cx="-27" cy="9" rx="8" ry="4" />
        <ellipse cx="30" cy="8" rx="8" ry="4" />
      </g>
      <g fill="#493b43" stroke="none">
        <ellipse cx="-16" cy="1" rx="3.2" ry="4.4" />
        <ellipse cx="18" cy="0" rx="3.2" ry="4.4" />
        <path d="M-3 7q3-3 7 0l-4 4z" />
      </g>
      <path
        d="M0 10q-3 6-7 2m7-2q4 6 8 1"
        fill="none"
        stroke="#61444a"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M-22 36Q-2 45 25 33l-1 9Q0 53-23 44z"
        fill={pink ? "#bab4d7" : "#9db5a1"}
      />
      <path d="m14 45 6 18 10-4-9-17" fill={pink ? "#bab4d7" : "#9db5a1"} />
      <path d="M-31 42q-12 18-1 21 8 1 14-13 M30 43q11 13 4 17" fill={fill} />
    </g>
  );
}
export function Meadow() {
  const id = useId();
  return (
    <svg
      className="meadow"
      aria-hidden="true"
      viewBox="0 0 480 230"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#bfd5ae" />
          <stop offset="1" stopColor="#deceaa" />
        </linearGradient>
      </defs>
      <g fill="#fffaf1" opacity=".85">
        <path d="M215 41q0-9 12-10 3-17 17-9 12-8 17 8 14 0 15 11z" />
        <path d="M360 71q0-10 13-10 4-16 19-10 16-4 20 11 14 0 14 9z" />
      </g>
      <g fill="#ac91bb">
        <path d="m130 64 2-6 2 6 6 2-6 2-2 6-2-6-6-2zM371 32l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" />
      </g>
      <path
        d="M-15 220q85-70 170-58 85 18 159-14 87-40 181-29v124H-15"
        fill="#bfd1b4"
      />
      <path
        d="M-10 231q96-71 209-55t166-6q69-24 135-12v83H-10"
        fill={`url(#${id})`}
      />
      <g opacity=".25" fill="#7f8265">
        <ellipse cx="246" cy="211" rx="102" ry="9" />
      </g>
      <g transform="translate(211 132) rotate(-7)">
        <Bunny />
      </g>
      <g transform="translate(286 146) rotate(8) scale(.82)">
        <Bunny pink />
      </g>
      <path
        d="M259 71c-13-7-6-18 0-12 3-12 18-7 0 12"
        fill="#e78fa6"
        stroke="#b77b91"
      />
      {[
        [68, 200, 0.74],
        [106, 190, 0.52],
        [126, 219, 0.9],
        [326, 211, 0.7],
        [367, 184, 0.8],
        [410, 199, 0.9],
        [459, 167, 0.6],
        [30, 225, 0.6],
        [344, 166, 0.42],
      ].map(([x, y, s], i) => (
        <Flower
          key={x}
          x={x}
          y={y}
          s={s}
          color={i % 3 ? "#fff9e6" : "#f1afc0"}
        />
      ))}
      {[42, 91, 148, 338, 382, 441, 467].map((x, i) => (
        <path
          key={x}
          d={`M${x} ${194 + (i % 3) * 9}q-9-11-7-13 7 3 8 11 1-11 7-13 1 6-6 15`}
          fill="#92ac86"
        />
      ))}
    </svg>
  );
}
export function GardenArt() {
  return (
    <svg viewBox="0 0 190 110" className="gardenart" aria-hidden="true">
      <ellipse cx="105" cy="102" rx="72" ry="5" fill="#c1d0ae" />
      {[
        [62, 66, 0.72],
        [105, 51, 1],
        [147, 68, 0.7],
      ].map(([x, y, s], i) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path
            d="M0 9Q-4-8 0-25M-1-4q-21 1-22-15 17 0 22 15m2-6q18 1 21-15-18 0-21 15"
            fill="#86aa71"
            stroke="#68895f"
            strokeWidth="1.6"
          />
          <Flower
            x={0}
            y={-29}
            s={1.6}
            color={["#edbdd2", "#ffd985", "#d0b7e1"][i]}
          />
          <path
            d="M-19 13h38l-5 34q-15 7-28 0z"
            fill={["#dfa68b", "#e9b194", "#cca5b4"][i]}
            stroke="#ab8573"
            strokeWidth="1.5"
          />
          <rect
            x="-22"
            y="8"
            width="44"
            height="10"
            rx="3"
            fill="#e9bd9e"
            stroke="#ab8573"
            strokeWidth="1.5"
          />
        </g>
      ))}
    </svg>
  );
}

export function TimelineMascots() {
  return (
    <svg
      viewBox="0 0 180 120"
      className="timeline-mascots"
      aria-hidden="true"
    >
      <ellipse cx="90" cy="110" rx="68" ry="6" fill="#efe4d8" />
      <g transform="translate(64 60) scale(.52) rotate(-6)">
        <Bunny />
      </g>
      <g transform="translate(116 64) scale(.46) rotate(7)">
        <Bunny pink />
      </g>
      <g transform="translate(90 88) rotate(-4)">
        <rect
          x="-19"
          y="-17"
          width="38"
          height="42"
          rx="4"
          fill="#fffcf7"
          stroke="#d7c9c2"
          strokeWidth="1.5"
        />
        <rect x="-14" y="-12" width="28" height="24" rx="2" fill="#f5d4df" />
        <path
          d="M0 4c-5-3-3-8 0-5 2-5 7-2 0 5"
          fill="#e78fa6"
          stroke="#b77b91"
          strokeWidth="1"
        />
        <rect
          x="-9"
          y="-20"
          width="18"
          height="6"
          rx="1.5"
          fill="#d5e8f7"
          opacity=".9"
        />
      </g>
      <path
        d="m24 38 1.8-4.5 1.8 4.5 4.5 1.8-4.5 1.8-1.8 4.5-1.8-4.5-4.5-1.8z"
        fill="#e7ddf5"
      />
      <Flower x={156} y={96} s={0.72} color="#f5d4df" />
    </svg>
  );
}

export function EmptyAlbumArt() {
  return (
    <svg
      viewBox="0 0 240 165"
      className="timeline-empty-art"
      aria-hidden="true"
    >
      <ellipse cx="120" cy="152" rx="90" ry="8" fill="#efe4d8" />
      <g transform="translate(72 80) scale(.62) rotate(-5)">
        <Bunny />
      </g>
      <g transform="translate(168 82) scale(.58) rotate(6)">
        <Bunny pink />
      </g>
      <g transform="translate(120 112)">
        <path
          d="M-48-22 Q-24-28 0-20 Q24-28 48-22 L52 24 Q24 18 0 26 Q-24 18-52 24 Z"
          fill="#fffcf7"
          stroke="#cbbab2"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <line
          x1="0"
          y1="-20"
          x2="0"
          y2="25"
          stroke="#e2d5cd"
          strokeWidth="1.6"
        />
        <rect
          x="-38"
          y="-13"
          width="28"
          height="24"
          rx="3"
          fill="#f8dec5"
          stroke="#e4c2a3"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
        <rect
          x="10"
          y="-13"
          width="28"
          height="24"
          rx="3"
          fill="#dce9d4"
          stroke="#b7cca9"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
        <path
          d="M-24-1c-4-2-2-6 0-4 2-4 6-2 0 4"
          fill="#e78fa6"
          opacity=".8"
        />
        <path
          d="m24-3 1.5-3.5 1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5z"
          fill="#8fa986"
        />
      </g>
      <path
        d="m32 34 2-5 2 5 5 2-5 2-2 5-2-5-5-2zM204 28l1.6-4 1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6z"
        fill="#d5e8f7"
      />
      <Flower x={36} y={136} s={0.78} color="#f5d4df" />
      <Flower x={206} y={138} s={0.72} color="#fff9e6" />
    </svg>
  );
}

export const CHAT_STICKERS = [
  { id: "hug", label: "Big Hug" },
  { id: "wave", label: "Hiii" },
  { id: "heart", label: "Love You" },
  { id: "tea", label: "Cozy Tea" },
  { id: "sleepy", label: "Sleepy" },
  { id: "star", label: "You Shine" },
] as const;

export type ChatStickerId = (typeof CHAT_STICKERS)[number]["id"];

export function ChatSticker({
  id,
  size = 84,
}: {
  id: string;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 120 110"
      width={size}
      height={Math.round((size * 110) / 120)}
      className="chat-sticker-svg"
      aria-label={
        CHAT_STICKERS.find((s) => s.id === id)?.label ?? "USOO sticker"
      }
    >
      {id === "hug" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#fdf1f5" />
          <g transform="translate(45 52) scale(.42) rotate(-8)">
            <Bunny />
          </g>
          <g transform="translate(75 54) scale(.40) rotate(8)">
            <Bunny pink />
          </g>
          <path
            d="M60 30c-9-5-4-14 0-9 3-9 13-4 0 9"
            fill="#e78fa6"
            stroke="#b77b91"
            strokeWidth="1.3"
          />
        </>
      )}
      {id === "wave" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#eef6fc" />
          <g transform="translate(60 56) scale(.52)">
            <Bunny />
          </g>
          <path
            d="M90 36q8-6 10 2-6 4-10-2"
            fill="#f5d4df"
            stroke="#ae7781"
            strokeWidth="1.4"
          />
        </>
      )}
      {id === "heart" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#fce8ef" />
          <g transform="translate(60 60) scale(.50)">
            <Bunny pink />
          </g>
          <path
            d="M60 28c-12-7-6-18 0-12 4-12 18-6 0 12"
            fill="#e57896"
            stroke="#a8556d"
            strokeWidth="1.5"
          />
        </>
      )}
      {id === "tea" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#eff6ec" />
          <g transform="translate(58 52) scale(.46)">
            <Bunny />
          </g>
          <rect
            x="44"
            y="68"
            width="32"
            height="22"
            rx="6"
            fill="#f8dec5"
            stroke="#ab8573"
            strokeWidth="1.6"
          />
          <path
            d="M76 74q8 0 8 6t-8 6"
            fill="none"
            stroke="#ab8573"
            strokeWidth="1.6"
          />
          <path
            d="M54 62q-2-6 2-10M64 62q-2-6 2-10"
            fill="none"
            stroke="#9fb598"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {id === "sleepy" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#efeaf8" />
          <g transform="translate(60 58) scale(.50)">
            <Bunny pink />
          </g>
          <path
            d="M84 26h10l-9 9h10M92 40h7l-6 6h7"
            fill="none"
            stroke="#7a5d9e"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {id === "star" && (
        <>
          <circle cx="60" cy="56" r="46" fill="#fff4e6" />
          <g transform="translate(60 58) scale(.48)">
            <Bunny />
          </g>
          <path
            d="m26 30 3-8 3 8 8 3-8 3-3 8-3-8-8-3zM90 34l2.2-6 2.2 6 6 2.2-6 2.2-2.2 6-2.2-6-6-2.2z"
            fill="#eeb361"
          />
        </>
      )}
    </svg>
  );
}
