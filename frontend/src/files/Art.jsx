import { useId } from "react";

const tones = [
  ["#e5f5ff", "#80c6ff", "#2586ff", "#1551e6", "#153fbc"],
  ["#f1eeff", "#c8b4ff", "#a182ff", "#7742f4", "#5421bc"],
  ["#fff0db", "#ffbb75", "#ff923c", "#ff601e", "#cf4415"],
  ["#dcfff4", "#60e6cb", "#16c9a0", "#00a48e", "#006b73"],
];

export function Mark() {
  return (
    <svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="logo-blue" x2=".9" y2=".8">
          <stop stopColor="#419cff" />
          <stop offset="1" stopColor="#1757ee" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#logo-blue)" />
      <path fill="#fff" d="M12 7h9l10 21h3v5h-7L17.1 12H12z" />
      <path fill="#fff" d="M6 33l9.5-19 3.2 7L13 33Z" />
    </svg>
  );
}

export function UploadArt() {
  return (
    <svg
      className="upload-art"
      viewBox="0 0 120 82"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2=".65" y2="1">
          <stop stopColor="#b3e2ff" />
          <stop offset=".48" stopColor="#6dadff" />
          <stop offset="1" stopColor="#2268fa" />
        </linearGradient>
        <linearGradient id="fold" x2=".7" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#bbdfff" />
        </linearGradient>
      </defs>
      <path
        d="M16 55l-2-23a5 5 0 015-6h14l7 7h31v24z"
        fill="#3989ff"
        transform="rotate(-13 16 55)"
      />
      <rect
        x="53"
        y="10"
        width="41"
        height="53"
        rx="6"
        transform="rotate(16 73 38)"
        fill="url(#fold)"
        stroke="#86bfff"
        strokeWidth="1.5"
      />
      <path
        d="M74 22l15 4m-18 3l10 3"
        stroke="#80b7ff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M34 69a18 18 0 01-2-36 26 26 0 0149-2 19 19 0 015 38z"
        fill="#1c5edc"
      />
      <path
        d="M34 66a18 18 0 01-2-36 26 26 0 0149-2 19 19 0 015 38z"
        fill="url(#sky)"
        stroke="#b8dfff"
      />
      <path
        d="M59 55V31m-10 10 10-10 10 10"
        stroke="white"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 13v9m-4-4h8m92-6v11m-5-6h10"
        stroke="#66adff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="111" cy="64" r="2.6" fill="#8dc2ff" />
    </svg>
  );
}

function Folder({ paint }) {
  return (
    <g>
      <path
        d="M26 97V47Q26 40 33 42L54 48 62 60 112 73 112 119Z"
        fill={paint("side")}
      />
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          transform={"translate(" + i * 7 + " " + i * 6 + ") skewY(15)"}
        >
          <rect
            x="35"
            y="19"
            width="69"
            height="63"
            rx="5"
            fill={i === 0 ? "#a8d2ff" : i === 1 ? "#e0f2ff" : "white"}
            stroke="#8cbfff"
            strokeWidth="1.2"
          />
          <path
            d="M45 29h25m-25 7h40m-40 7h30"
            stroke="#86baff"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path
        d="M26 98l17-35q2-5 8-3l65 17q6 1 4 7l-13 38-6 5-72-23z"
        fill={paint("side")}
      />
      <path
        d="M26 97l14-35q1-5 7-4l67 18q6 2 4 8l-14 37q-2 6-8 4l-66-21q-6-2-4-7"
        fill={paint("face")}
        stroke={paint("light")}
        strokeWidth="1.6"
      />
      <path
        d="M45 72l20 6"
        stroke="white"
        strokeWidth="4.5"
        strokeLinecap="round"
        opacity=".9"
      />
    </g>
  );
}

function Storage({ paint }) {
  return (
    <g>
      {[92, 69, 46].map((y, i) => (
        <g key={y} transform={"translate(0 " + y + ")"}>
          <path d="M39 0v17a41 15 0 0082 0V0Z" fill={paint("barrel")} />
          <ellipse
            cx="80"
            rx="41"
            ry="15"
            fill={paint("light")}
            stroke={i === 2 ? "#e6dcff" : "#ceb8ff"}
            strokeWidth="1.6"
          />
          {i === 2 && (
            <ellipse
              cx="80"
              cy="1"
              rx="32"
              ry="10.8"
              fill={paint("face")}
              stroke="#e4d2ff"
              strokeWidth="1.4"
            />
          )}
          <path
            d="M48 17q8 4 15 4.5"
            stroke="white"
            strokeWidth="3"
            opacity=".58"
            strokeLinecap="round"
          />
          {[101, 109].map((x) => (
            <ellipse
              key={x}
              cx={x}
              cy={x === 101 ? 19 : 17}
              rx="2"
              ry="2.6"
              fill="#f4efff"
            />
          ))}
        </g>
      ))}
    </g>
  );
}

function Compute({ paint }) {
  return (
    <g>
      <path
        d="M32 52L78 28Q82 26 87 28L128 45Q132 47 132 52V96Q132 101 127 104L82 126 32 99Z"
        fill={paint("side")}
      />
      <path
        d="M32 52L77 30Q82 27 87 29L128 46Q132 48 128 51L83 74Z"
        fill={paint("light")}
        stroke="#ffe2c3"
        strokeWidth="1.7"
      />
      <path
        d="M30 56q0-7 6-4l44 19q4 2 4 8v43q0 7-6 4l-44-21q-4-2-4-7Z"
        fill={paint("face")}
        stroke="#ffbc74"
        strokeWidth="1.4"
      />
      <g transform="matrix(.92 .42 0 1 38 58)">
        <path
          fill="white"
          d="M10 3h11l15 29h4v6h-8L17 9h-7Z M1 38l13-25 3.8 8L9 38Z"
        />
      </g>
      <path
        d="M93 106l28-14m-28 7 17-8"
        stroke="#ffb073"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M61 48l20-10 18 7-20 10Z" fill="white" opacity=".44" />
    </g>
  );
}

function Output({ paint, failed }) {
  return (
    <g>
      <path d="M55 27l42 11 18 24v58q0 6-7 8L47 108V31Z" fill={paint("side")} />
      <path
        d="M46 34q0-8 7-6l40 12 17 22v61q0 6-6 5l-52-16q-6-2-6-9Z"
        fill={paint("face")}
        stroke="#87f0d2"
        strokeWidth="1.6"
      />
      <path d="M93 40v14q0 5 5 6l12 2Z" fill="#c5fff0" />
      <path
        d="M58 51l21 6M58 63l36 10M58 75l18 5"
        stroke="white"
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity=".9"
      />
      <circle cx="103" cy="103" r="23.5" fill="#008671" opacity=".5" />
      <circle
        cx="103"
        cy="100"
        r="23"
        fill="white"
        stroke="#b1f7e8"
        strokeWidth="2"
      />
      <path
        d={failed ? "M94 91l18 18m0-18-18 18" : "M92 100l8 8 14-16"}
        fill="none"
        stroke={failed ? "#ed5345" : "#0ab994"}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function ModuleArt({ index, failed }) {
  const id = useId();
  const [ice, pale, main, dark, deep] = tones[index];
  const paint = (name) => "url(#" + id + name + ")";
  const ObjectArt = [Folder, Storage, Compute, Output][index];
  const palette = {
    face: [pale, main, dark],
    side: [main, dark, deep],
    light: ["white", ice, pale],
    barrel: [main, pale, main, dark, deep],
    edge: [pale, main, dark, pale],
  };
  const plate =
    "M12 99L72 72Q80 68 88 72L148 99Q158 104 148 109L88 137Q80 141 72 137L12 109Q2 104 12 99Z";
  return (
    <svg viewBox="0 0 160 158" className="module-art" aria-hidden="true">
      <defs>
        {Object.entries(palette).map(([key, colors]) => (
          <linearGradient
            key={key}
            id={id + key}
            x1="0"
            x2={key === "face" ? 0.55 : 1}
            y1="0"
            y2={key === "barrel" || key === "edge" ? 0 : 1}
          >
            {colors.map((c, i) => (
              <stop key={i} offset={i / (colors.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        ))}
      </defs>
      <path d={plate} fill={pale} opacity=".36" transform="translate(0 15)" />
      <path d={plate} fill={paint("edge")} transform="translate(0 10)" />
      <path
        d={plate}
        fill={ice}
        stroke="white"
        strokeWidth="1.6"
        transform="translate(0 6)"
      />
      <path d={plate} fill={paint("edge")} transform="translate(0 4)" />
      <path d={plate} fill={paint("light")} stroke="white" strokeWidth="1.7" />
      <path
        d={plate}
        fill={pale}
        opacity=".48"
        transform="translate(16 10) scale(.8 .87)"
      />
      <g className="module-object">
        <ObjectArt paint={paint} failed={failed} />
      </g>
    </svg>
  );
}
