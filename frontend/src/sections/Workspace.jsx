import { Boxes, CodeXml, Plus, Rocket, Trash2, Play } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { aws } from "../services/api";
const Editor = lazy(() => import("../components/Editor"));
const initial = {
  name: "",
  description: "",
  memory: 256,
  timeout: 5,
  runtime: "python3.13",
  architecture: "arm64",
  handler: "index.handler",
  template: "hello_world",
};
const templates = {
  hello_world: "Hello World",
  api_handler: "API response",
  s3_handler: "S3 file processing",
  scheduled_handler: "Scheduled task",
};
export default function Workspace({
  fn,
  busy,
  code,
  save,
  deploy,
  invoke,
  remove,
}) {
  const [form, setForm] = useState(fn || initial);
  const [manual, setManual] = useState(null);
  const sample =
    fn?.live?.template === "s3_handler"
      ? '{"Records":[{"s3":{"object":{"key":"hello.txt","size":19}}}]}'
      : '{"name":"LambdaVerse"}';
  const pending = fn?.status === "Pending";
  const ready = fn?.status === "Active" || (fn?.status === "Draft" && fn.live);
  const edited = form.code ?? code[form.template] ?? "";
  function payload() {
    const data = Object.fromEntries(
      Object.keys(initial).map((key) => [key, form[key]]),
    );
    if (!aws && edited !== code[form.template]) data.code = edited;
    return data;
  }
  function field(key, label, opts) {
    const props = {
      "aria-label": label,
      value: form[key],
      onChange: (e) =>
        setForm({
          ...form,
          [key]: e.target.value,
          ...(key === "template" ? { code: undefined } : {}),
        }),
    };
    return (
      <label>
        {label}
        {opts ? (
          <select {...props}>
            {opts.map((o) => (
              <option value={o} key={o}>
                {templates[o] || o}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            disabled={key === "name" && !!fn}
            placeholder={
              key === "name"
                ? "my-first-function"
                : "What does this function do?"
            }
            maxLength={key === "name" ? 32 : 256}
            required={key === "name"}
          />
        )}
      </label>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) save(payload());
      }}
    >
      <fieldset
        disabled={busy || !code.hello_world}
        className="panel workspace"
      >
        <div>
          <h3>
            <Boxes /> Function configuration
          </h3>
          {field("name", "Function name")}
          {field("description", "Description")}
          <div className="pair">
            {field("runtime", "Runtime", ["python3.13", "python3.12"])}
            {field("architecture", "Architecture", ["arm64", "x86_64"])}
          </div>
          {[
            ["memory", "Memory", 128, 1024, 64, " MB"],
            ["timeout", "Timeout", 1, 30, 1, " s"],
          ].map(([k, label, min, max, step, unit]) => (
            <label key={k}>
              {label}
              <strong className="float-right">
                {form[k]}
                {unit}
              </strong>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: +e.target.value })}
              />
            </label>
          ))}
        </div>
        <div>
          <h3>
            <CodeXml /> Function code
          </h3>
          <div className="pair">
            {field("template", "Approved template", Object.keys(templates))}
            {field("handler", "Handler", ["index.handler", "index.main"])}
          </div>
          <Suspense fallback="Loading editor…">
            <Editor
              key={form.template}
              value={edited}
              readOnly={aws || busy || pending || !code.hello_world}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, code: value }))
              }
            />
          </Suspense>
          <p className="text-sm mt-2">
            {aws
              ? "AWS uses the approved code shown above."
              : "Edit the return expression using JSON values, event.get(), str(), + or ==. Deploy to run changes."}
          </p>
        </div>
        {ready && (
          <label className="wide">
            Manual event · JSON input
            <textarea
              value={manual ?? sample}
              rows={2}
              onChange={(e) => setManual(e.target.value)}
            />
            <span className="text-sm">
              {fn.live?.template === "s3_handler"
                ? "Invoke tests file metadata. Use Amazon S3 in Event Triggers to upload a file."
                : "Invoke and event triggers use the last deployed version."}
            </span>
          </label>
        )}
        <div className="actions wide">
          <button disabled={pending} className="primary">
            <Plus />
            {fn ? "Save configuration" : "Create Function"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setForm(fn || initial)}
          >
            Reset
          </button>
          {fn && (
            <>
              <button
                type="button"
                className="orange"
                onClick={() => deploy(payload())}
              >
                <Rocket className={busy ? "launch" : ""} />
                {fn.status === "Pending"
                  ? "Check deployment"
                  : "Deploy Function"}
              </button>
              <button
                type="button"
                disabled={!ready}
                className="secondary"
                onClick={() => invoke("manual", manual ?? sample)}
              >
                <Play />
                Invoke
              </button>
              <button
                type="button"
                className="danger"
                disabled={pending}
                onClick={remove}
              >
                <Trash2 />
                Delete
              </button>
            </>
          )}
        </div>
      </fieldset>
    </form>
  );
}
