# LambdaVerse Files

## System architecture

The React application sends the file and cleaning options to a Python API. The API checks the input, assigns an opaque job ID and persists a queued record. A background worker processes the content and publishes a result. The browser checks status and downloads a file only after the job completes.

```text
Local computer
Browser → loopback HTTP API → incoming file → Python worker → processed file
   ↑               │                              │
   └───────────────┴───── persistent job record ───┘

AWS deployment
Browser → API Gateway with JWT → API Lambda → S3 incoming/
   ↑                                │             │ ObjectCreated
   │                                │             ↓
   └────────── status / download ───┴─ S3 jobs/ ← Worker Lambda → S3 output/
```

The same file transformations and job logic run in both environments. The local path does not require AWS, an internet connection or a database. Jobs transition from queued to processing to complete or failed. Files are stored under generated IDs. Uploaded names are metadata and never become storage paths.

## Demonstration views

The workspace shows the file input and a four-stage pipeline. Select a stage to read its role. **Preview flow** illustrates the sequence without sending a file. A completed job automatically plays an illustration, and **Replay** repeats it without submitting the job again. Animation duration is illustrative. The **Architecture** timeline uses recorded timestamps. With reduced motion enabled, the diagram skips the movement.

**Compare** presents CSV previews as tables. The extra Change column appears only when the complete preview can be reconciled with the processed rows. It is a display annotation and never appears in the download. **Original** and **Processed** display raw text previews. The server limits each preview to 900 characters.

**Analytics** uses saved jobs, limited to the latest 25 in AWS mode. The format selector applies to every chart and statistic. Success rate excludes pending jobs. Total time runs from upload acceptance to completion and excludes browser upload, polling and download delays. The chart shows up to twelve successful runs in chronological order. CSV counts group all successful runs by the duplicate removal setting.

## Batches and review

**Batch queue** accepts up to 12 files at a time, each up to 1 MiB. The browser submits files individually in order. Each accepted upload has a separate server job ID and can finish independently. The local worker handles one job at a time. Validation failures leave the other submissions intact. Keep the tab open while uploads are being submitted. A reload can restore locally submitted batch IDs within the same tab. Unsubmitted files and editable copies live in page memory only. History retains the stored jobs.

**Fix input** is available while the original file is held in this page for a failed queue entry or the latest single upload. A correction makes a new job and leaves the earlier failure in History. **Download ZIP** packages successful worker outputs using numbered filenames to distinguish identical names, plus a JSON summary. Clearing the queue removes its entries from the page. Delete stored files separately in History.

**Data quality** fetches the complete cleaned CSV for analysis in the browser. Row numbers count records after the header, after processing. Checks can require all fields and enforce inclusive numeric limits in the selected column. If a limit is set, an empty or nonnumeric field fails it. Analysis uses decimal and scientific notation within the JavaScript safe integer magnitude. The CSV export preserves the strings from the worker.

The outlier rule requires at least four numeric values. Sort the values and interpolate the 25th and 75th percentiles at positions `(n - 1) × p`. The interquartile range is `Q3 - Q1`. Flag values below `Q1 - 1.5 × IQR` or above `Q3 + 1.5 × IQR`. These are statistical flags that call for review. They do not establish that a record is incorrect.

**Review report** includes the selected rules, computed boundaries, column names, all flagged records with their values, and any manual decisions. **Accepted CSV** includes automatically accepted rows and manual approvals in source order. Search, pagination and the review filter only change which rows are visible. Export before switching files, changing rules, reloading or leaving the page. These decisions are temporary. Neither export modifies stored worker results.

## Running locally

From the project root run `python run_project.py`. Visit [127.0.0.1:8000](http://127.0.0.1:8000/). Use Ctrl+C to stop the server. If the app is already running, use the existing tab. Use `--port 8100` and a separate `--data` folder for an isolated instance. Do not start multiple local workers against one data folder.

By default on Windows the program stores originals, results and job records in `%LOCALAPPDATA%\LambdaVerse\files`. On other platforms it uses `~/.local/share/LambdaVerse/files`. Local data persists until deleted. Keep this single-user server bound to loopback. It has no local login. Anyone with access to the same machine and local service could access the job history. Test with non-sensitive files.

The trash button removes the stored upload, result and report after confirmation. Copies already downloaded or printed remain with the user. The JSON report omits the input and output previews. The printed view includes the displayed preview.

## Processing rules

| Format | Algorithm | Boundary |
| --- | --- | --- |
| CSV | Read quoted fields, trim outer whitespace, remove blank rows and optionally deduplicate normalized tuples while preserving first-seen order. | Header required, up to 256 unique, nonempty column names. Comma input or a semicolon header with no comma. Output uses commas. Inconsistent row lengths fail the job. |
| JSON | Validate keys, reject non-finite numbers and indent containers while retaining numeric tokens. | Maximum depth 40. Duplicate keys fail to prevent silent overwrites. |
| TXT | Split lines, remove trailing whitespace, normalize line endings and count case-folded word tokens. | Keeps line order. Adds a final newline. |

All files must be nonempty UTF-8 up to 1 MiB. Output is limited to 3 MiB. The application accepts a simple filename up to 100 characters before the extension. It does not import spreadsheets in XLSX format. Preview length is 900 characters per version. CSV formulas are preserved. Only open trusted CSV files with spreadsheet software.

Processing is in memory. Deduplication keeps a set of distinct normalized rows. Its typical time grows linearly with input length and its extra storage grows with distinct row content. The small file limit bounds memory use. The job timeline uses timestamps from submission, worker pickup and completion. Worker time includes reading input, processing it and writing output. P95 uses the nearest rank among successful jobs in loaded history, before text or status filters. A small sample should not be used to infer cloud performance.

## API

Local requests use the /api prefix. The AWS endpoint uses the listed paths directly. The client sends a bearer JWT only to the configured AWS endpoint.

| Method and path | Response |
| --- | --- |
| GET /health | Execution environment |
| POST /jobs | 202 and a queued job. Send JSON with name, base64 data and the deduplicate boolean. |
| GET /jobs | Job summaries, newest first. AWS lists the latest 25. |
| GET /jobs/{id} | Current state, timestamps, metrics and bounded previews or a validation error |
| GET /jobs/{id}/file | Processed bytes on completion |
| DELETE /jobs/{id} | Requires the same ID in the confirm field and removes associated records |

## Reproducible checks

```powershell
python -m unittest discover backend/tests -v
cd frontend
npm ci
npm run build:files
npm run test:files
```

Both browser suites require Microsoft Edge. They start isolated servers with temporary data directories. The first covers exact downloads, JSON precision, invalid data, history, mobile layouts, PDF rendering and deletion. The second opens a downloaded ZIP to verify its contents, corrects a failed input, tests a CSV beyond the preview boundary and verifies that approving a flagged record changes the exported results. Backend tests cover recovery after restart and an offline simulation of the authorized API and S3 notification. They do not access an AWS account.

Use [inventory.csv](../examples/inventory.csv) for a controlled comparison. The default policy keeps four unique data rows and removes two repeated records. With deduplication disabled it keeps six. Both remove the same blank row. Compare the output against the original, and document the measured timings on your own machine.

## Optional AWS deployment

The file processor has its own SAM stack, separate from the teaching platform. Deployment requires an authorized AWS account, SAM CLI, AWS CLI, a JWT issuer, an allowed audience, an owner subject and a trusted HTTPS frontend origin. Deploying the stack and processing files can incur charges for API Gateway, Lambda, S3, logs and hosting. Review the changeset and budget before deployment.

```powershell
python infrastructure/prepare_files.py
cd infrastructure
sam validate --lint --template-file files.yaml
sam deploy --template-file files.yaml --guided --stack-name lambdaverse-files --capabilities CAPABILITY_IAM
```

The staging script copies only the required Python modules. Rerun it after code changes. The Python Lambda runtime supplies Boto3. Choose a globally unique lowercase BucketName beginning with lv-files-. Set Issuer and Audience to match the identity provider, Owner to the permitted JWT sub value and Origin to the exact browser origin without a trailing slash. The API requires a verified JWT plus the matching subject. The bucket blocks public access, uses server-side encryption and schedules expiration after seven days. Expiration is asynchronous. Upload notifications match incoming/ only.

From frontend, set the endpoint output for the cloud build. Keep credentials and tokens out of build settings.

```powershell
$env:VITE_FILES_API = "https://YOUR-API-ID.execute-api.YOUR-REGION.amazonaws.com"
npm run build:files
Remove-Item Env:VITE_FILES_API
```

Host the contents of dist-cloud/ on your HTTPS origin with files.html as the index document. Provide a short-lived owner JWT in the Connect to AWS form. The token stays in page memory and is cleared by signing out or reloading. Check the AWS badge, test an upload and verify that the output matches the local test. A failed AWS request does not switch to local processing.

The current design targets one owner and small files. Concurrent S3 notifications can repeat work before either worker finishes. Deterministic keys avoid multiple output objects for the same job. There is no exactly-once guarantee. For a larger system, add conditional ownership of jobs, alarms, failure destinations and per-tenant isolation.

For cleanup, remove test files and check the dedicated bucket for remaining objects before emptying it. Delete the stack with `sam delete --stack-name lambdaverse-files` in the correct region. Review related logs, build artifacts and frontend hosting separately.
