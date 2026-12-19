import {
  ReactFlow,
  Controls,
  Background,
  Handle,
  Position,
  BaseEdge,
  getBezierPath,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useState, useEffect, useRef } from "react";
import { Icon } from "../illustrations/Cloud";
function PacketEdge(props) {
  const [path] = getBezierPath(props);
  const motion = useRef(null);
  useEffect(() => {
    if (props.animated) motion.current?.beginElement();
  }, [props.animated]);
  return (
    <>
      <BaseEdge path={path} style={props.style} />
      {props.animated &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches && (
          <circle
            r="10"
            fill={props.style.stroke}
            stroke="white"
            strokeWidth="2"
          >
            <animateMotion
              ref={motion}
              begin="indefinite"
              dur=".88s"
              fill="freeze"
              path={path}
            />
          </circle>
        )}
    </>
  );
}
const edgeTypes = { packet: PacketEdge };
const info = {
  user: [0, 155, "User", "Starts a request or selects a file."],
  react: [172, 155, "React", "Sends a request through the management API."],
  s3: [
    380,
    0,
    "Amazon S3",
    "ObjectCreated notifications deliver object metadata.",
  ],
  api: [
    380,
    155,
    "API Gateway",
    "Forwards the authenticated request to the manager.",
  ],
  schedule: [
    380,
    310,
    "EventBridge",
    "Invokes the function on a rate schedule.",
  ],
  lambda: [610, 155, "AWS Lambda", "Runs the deployed Python handler."],
  logs: [845, 55, "CloudWatch", "Collects logs and performance metrics."],
  output: [
    845,
    255,
    "Output",
    "Returns the response or records an asynchronous result.",
  ],
};
const types = {
  service: ({ id, data }) => (
    <div className={"node " + (data.lit ? "lit" : "")}>
      <Handle position={Position.Left} type="target" />
      <Icon id={id} size={90} />
      {info[id][2]}
      <Handle position={Position.Right} type="source" />
    </div>
  ),
};
export default function MapView({ event, configure }) {
  const diagram = useRef(null);
  const [selected, setSelected] = useState("lambda"),
    [step, setStep] = useState(-1);
  const s = event?.source === "manual" ? "api" : event?.source;
  const path =
    s === "schedule" ? ["schedule", "lambda"] : ["user", "react", s, "lambda"];
  useEffect(() => {
    setStep(-1);
    if (!event || event.pending) return;
    let timer;
    let position = 0;
    const visible = new IntersectionObserver(
      ([entry]) => {
        clearInterval(timer);
        if (entry.intersectionRatio < 0.55 || position >= path.length) return;
        setStep(position);
        timer = setInterval(() => {
          setStep(++position);
          if (position >= path.length) clearInterval(timer);
        }, 900);
      },
      { threshold: 0.55, rootMargin: "-78px 0px 0px 0px" },
    );
    visible.observe(diagram.current);
    return () => {
      clearInterval(timer);
      visible.disconnect();
    };
  }, [event, path.length]);
  const color = event?.pending ? "#2878d4" : event?.ok ? "#0aae83" : "#fd6440";
  const nodes = Object.entries(info).map(([id, [x, y]]) => ({
    id,
    type: "service",
    position: { x, y },
    data: {
      lit:
        event &&
        (event.pending
          ? id === s
          : path[step] === id ||
            (step === path.length && ["logs", "output"].includes(id))),
    },
  }));
  const edges = [
    "user react",
    "react s3",
    "react api",
    "react schedule",
    "s3 lambda",
    "api lambda",
    "schedule lambda",
    "lambda logs",
    "lambda output",
  ].map((str) => {
    const [source, target] = str.split(" "),
      i = path.indexOf(source),
      hit =
        event &&
        i >= 0 &&
        (source === "lambda"
          ? !event.pending
          : path[i + 1] === target &&
            !(event.pending && target === "lambda")) &&
        i <= step;
    return {
      source,
      target,
      id: str,
      type: "packet",
      animated: !!hit && step === i,
      style: { stroke: hit ? color : "#adcae6", strokeWidth: hit ? 4 : 2 },
    };
  });
  return (
    <div className="diagram">
      <div className="map" ref={diagram}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={types}
          edgeTypes={edgeTypes}
          onNodeClick={(_, n) => setSelected(n.id)}
          fitView
          minZoom={0.17}
          nodesDraggable={false}
          nodesConnectable={false}
          zoomOnScroll={false}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {event && !event.pending && step >= 0 && (
        <div className="trace" aria-label="Execution path">
          {[...path, "output"].map((id, i) => (
            <span
              key={id}
              className={step === i ? "current" : step > i ? "passed" : ""}
            >
              {info[id][2]}
            </span>
          ))}
        </div>
      )}
      <div className="heading">
        <p>
          <b>{info[selected][2]}</b> · {info[selected][3]}
        </p>
        <button className="secondary" onClick={() => configure(selected)}>
          {["s3", "api", "schedule"].includes(selected)
            ? "Configure trigger"
            : ["logs", "output"].includes(selected)
              ? "Open monitoring"
              : "Open workspace"}
        </button>
      </div>
    </div>
  );
}
