const labels = {
  manual: "Manual test",
  api: "API Gateway",
  s3: "Amazon S3",
  schedule: "EventBridge",
};

export default function ExecutionOutput({
  result,
  pending,
  message,
  sampleAvailable,
}) {
  const file =
    result?.output?.files?.[0] ?? result?.input?.Records?.[0]?.s3?.object;
  const empty =
    result?.source === "manual" && result.output?.files?.length === 0;
  return (
    <aside className="execution-output" aria-live="polite">
      <h3>Execution output</h3>
      {result ? (
        <>
          <div className={result.ok ? "run-success" : "run-error"}>
            {result.ok ? "Success" : "Failed"} · {labels[result.source]} ·{" "}
            {result.duration} ms
          </div>
          {result.source === "api" && (
            <p>HTTP {result.ok ? (result.output?.statusCode ?? 200) : 500}</p>
          )}
          {empty && (
            <p>
              This manual test sent no file.{" "}
              {sampleAvailable
                ? "Choose Run sample upload to process hello.txt."
                : "Send an S3 event with a file."}
            </p>
          )}
          {file?.key && (
            <p>
              {file.key} ·{" "}
              {file.size == null ? "Missing file size" : file.size + " bytes"}
            </p>
          )}
          {result.injected && (
            <p>The lab omitted the size field to test failure handling.</p>
          )}
          {result.objectKey && !file && <p>{result.objectKey}</p>}
          <pre>{JSON.stringify(result.output, null, 2)}</pre>
          <details>
            <summary>
              Request details · {new Date(result.time).toLocaleTimeString()}
            </summary>
            <p>Request ID · {result.id}</p>
            {result.input !== undefined && result.input !== "[omitted]" && (
              <>
                <p>Event input</p>
                <code className="block whitespace-pre-wrap">
                  {JSON.stringify(result.input, null, 2)}
                </code>
              </>
            )}
          </details>
        </>
      ) : (
        <p>
          {message ||
            (pending
              ? "Waiting for execution…"
              : sampleAvailable
                ? "Choose Run sample upload to send hello.txt and trace it through Amazon S3."
                : "Invoke a function or send an event to see its result here.")}
        </p>
      )}
    </aside>
  );
}
