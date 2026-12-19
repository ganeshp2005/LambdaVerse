const colors = {
  lambda: ["#ffa43b", "#ff6025", "#df481c"],
  api: ["#c19aff", "#814ee7", "#5836bd"],
  s3: ["#58ebbf", "#10b498", "#00816e"],
  schedule: ["#ffe47b", "#ffb215", "#e68a13"],
  logs: ["#ffa1cc", "#ef529e", "#ca3588"],
  output: ["#83dfed", "#18b5ce", "#1489af"],
  user: ["#9eccff", "#347fdf", "#1857ac"],
  react: ["#8deaff", "#39aeff", "#297ad3"],
};
export function Icon({ id, size = 96 }) {
  let [a, b, c] = colors[id],
    uid = ReactId().replaceAll(":", "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      className="object"
    >
      <defs>
        <linearGradient id={uid} x2=".35" y2="1">
          <stop stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="105" rx="44" ry="10" fill="#2368b4" opacity=".13" />
      <g fill={"url(#" + uid + ")"} strokeLinejoin="round">
        {id === "s3" ? (
          <>
            <path d="M14 26L25 88Q60 112 95 88L106 26Z" />
            <path d="M88 33L80 95L95 88L106 26" fill={c} opacity=".42" />
            <ellipse
              cx="60"
              cy="26"
              rx="47"
              ry="17"
              fill={c}
              stroke={a}
              strokeWidth="7"
            />
            <path
              d="M18 36Q60 61 102 36"
              fill="none"
              stroke={b}
              strokeWidth="6"
            />
            <path
              fill="white"
              d="M43 55l16-6 16 6-16 7zm0 4 14 6v16l-14-7zm18 6 14-6v15l-14 7z"
            />
          </>
        ) : id === "schedule" ? (
          <>
            <circle cx="66" cy="58" r="46" fill={c} />
            <circle cx="57" cy="56" r="46" />
            <circle cx="57" cy="56" r="35" fill="white" />
            <path
              d="M57 34V57L73 67"
              stroke="#ec8711"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : (
          <>
            <g transform="translate(0 2) skewY(-6)">
              <rect x="17" y="19" width="95" height="92" rx="21" fill={c} />
              <rect
                x="10"
                y="13"
                width="93"
                height="92"
                rx="20"
                stroke={a}
                strokeWidth="2"
              />
              <path
                d="M16 36Q16 18 34 17H82"
                stroke="white"
                strokeOpacity=".45"
                strokeWidth="2"
                fill="none"
              />
              {id === "lambda" ? (
                <path
                  d="M35 28H55L78 80H87V91H69L54 57L38 91H24L47 44L45 39H35Z"
                  fill="white"
                />
              ) : id === "api" ? (
                <path
                  d="M39 44L23 59L39 74M74 44L90 59L74 74M62 35L50 83"
                  fill="none"
                  stroke="white"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              ) : id === "user" ? (
                <g fill="white">
                  <circle cx="56" cy="44" r="13" />
                  <path d="M30 83Q30 60 56 60T82 83Z" />
                </g>
              ) : (
                <text
                  x="56"
                  y="75"
                  textAnchor="middle"
                  fontSize="48"
                  fill="white"
                >
                  {{ logs: "▥", output: "✓", user: "♙", react: "⚛" }[id]}
                </text>
              )}
            </g>
          </>
        )}
      </g>
    </svg>
  );
}
import { useId as ReactId } from "react";
export default function Cloud() {
  return (
    <svg
      className="scene"
      viewBox="0 0 650 510"
      aria-label="Lambda connected to storage, API, servers and a scheduled clock"
    >
      <defs>
        <linearGradient id="cloud" x2=".25" y2="1">
          <stop offset=".35" stopColor="white" />
          <stop offset="1" stopColor="#c0e1ff" />
        </linearGradient>
        <linearGradient id="base">
          <stop stopColor="#96caff" />
          <stop offset=".47" stopColor="#539efd" />
          <stop offset=".52" stopColor="#2878e5" />
          <stop offset="1" stopColor="#82baff" />
        </linearGradient>
        <path
          id="puff"
          d="M29 73C-8 73 -7 29 19 27C26 -10 76 -10 85 24C119 15 129 69 97 73Z"
        />
        <path
          id="tile"
          d="M-147 -9L-13 -74Q0 -80 13 -74L147 -9Q165 0 147 10L13 75Q0 81 -13 75L-147 10Q-165 0 -147 -9"
        />
        <path
          id="orbit"
          d="M75 254A250 136 -14 1 1 575 220A250 136 -14 1 1 75 254"
        />
      </defs>
      {[
        [48, 64, 0.99],
        [442, 104, 1.36],
        [194, 346, 0.95],
        [549, 250, 0.62],
        [10, 258, 0.55],
        [275, 23, 0.45],
      ].map(([x, y, s]) => (
        <g
          key={x}
          transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
        >
          <g className="float">
            <use href="#puff" fill="#a7d3ff" y="6" />
            <use
              href="#puff"
              fill="url(#cloud)"
              stroke="white"
              strokeWidth="2"
            />
          </g>
        </g>
      ))}
      <use
        href="#orbit"
        fill="none"
        stroke="#78b1f4"
        strokeWidth="1.7"
        strokeDasharray="5 7"
      />
      {["#ff7543", "#338afa", "#9875e8", "#20c9a4"].map((color, i) => (
        <circle key={i} r="6" fill={color} stroke="white" strokeWidth="2">
          <animateMotion
            dur="20s"
            begin={-5 * i + "s"}
            repeatCount="indefinite"
          >
            <mpath href="#orbit" />
          </animateMotion>
        </circle>
      ))}
      <g transform="translate(325 287)">
        {[46, 30, 16, 0].map((y, i) => (
          <g key={y} transform={"translate(0 " + y + ")"}>
            <use
              href="#tile"
              y="10"
              fill={i === 0 ? "#bddcff" : "url(#base)"}
            />
            <use
              href="#tile"
              fill={i === 3 ? "white" : "#e4f4ff"}
              stroke="white"
              strokeWidth="3"
            />
          </g>
        ))}
      </g>
      <g
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeDasharray="6 8"
        className="pulse"
      >
        <path stroke="#25c2a0" d="M110 198V240L219 289" />
        <path stroke="#9875e8" d="M370 250L532 170V124" />
        <path stroke="#387bef" d="M110 349L260 275" />
        <path stroke="#f5aa19" d="M410 285L530 348" />
      </g>
      {[
        ["lambda", 220, 83, 214],
        ["api", 475, 41, 111],
        ["s3", 43, 123, 128],
        ["schedule", 477, 298, 106],
      ].map(([id, x, y, w], i) => (
        <g key={id} transform={"translate(" + x + " " + y + ")"}>
          <g className="float" style={{ animationDelay: -i + "s" }}>
            <Icon id={id} size={w} />
          </g>
        </g>
      ))}
      <g transform="translate(130 329) scale(.37)">
        <g className="float">
          {[155, 80, 5].map((y) => (
            <g key={y} transform={"translate(0 " + y + ")"}>
              <path d="M-155 0V47L0 123L155 47V0" fill="#2878d4" />
              <path d="M0 123L155 47V0H0" fill="#165ab6" />
              <use href="#tile" fill="url(#cloud)" />
              <circle cx="-122" cy="42" r="7" fill="#62ffda" />
              <path d="M-99 54L-42 82" stroke="white" strokeWidth="7" />
            </g>
          ))}
        </g>
      </g>
      {[
        [78, 300, "#ff7849"],
        [228, 89, "#9875e8"],
        [392, 417, "#25c2a0"],
        [578, 202, "#ffc83d"],
        [414, 53, "#f472b6"],
      ].map(([x, y, c]) => (
        <g key={x} transform={"translate(" + x + " " + y + ")"}>
          <path d="M0-11L12-5V8L0 14L-12 8V-5Z" fill={c} />
          <path d="M0 1L12-5V8L0 14" opacity=".15" />
          <path d="M0-11L12-5L0 1L-12-5" fill="white" opacity=".35" />
        </g>
      ))}
    </svg>
  );
}
