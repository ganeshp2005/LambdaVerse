# LambdaVerse Files

**An event-driven file cleaning and validation system with a local Python worker and an AWS Lambda deployment option.**

Run `python run_project.py` from this folder and open [the file processor](http://127.0.0.1:8000/). The packaged application includes the compiled interface. For a source-only checkout, install Node 22.12+ or 24, run `npm ci` inside frontend, then return here and run `python run_project.py --build`. Python 3.12+ is recommended. The local server uses the Python standard library.

## First demonstration

1. Click **Run demo batch** with duplicate removal enabled. The application processes three sample files without asking for input.
2. Click **Check quality** beside **orders.csv**, then **Review**. The default rules accept 13 of 16 cleaned orders. Records 5 and 13 have missing data. Record 9 has unusually high revenue.
3. Inspect record 9. If the sale is legitimate, select **Accept this record**. Download **Accepted CSV** and **Review report** before leaving the page. The report keeps the reason for each flag and records your approval.
4. Return to **Batch queue** and select **Download ZIP** for the three worker outputs and a processing summary. This archive contains the complete cleaned orders file. The smaller approved subset is a separate export.

For a single file, try **Paste data** or choose **Try sample CSV**. Six product records and a blank row become four unique records with duplicate removal on. Watch the pipeline, select **View result**, compare the tables, then use **Download file**.

| View | What to demonstrate |
| --- | --- |
| [Workspace](http://127.0.0.1:8000/#workspace) | Run a sample or your own file, inspect the pipeline, compare previews and download the output or report. |
| [Batch queue](http://127.0.0.1:8000/#batch) | Process up to 12 files, fix a failed input and download the completed results together. |
| [Data quality](http://127.0.0.1:8000/#quality) | Check an entire CSV, set numerical limits, review flagged records and export your decisions. |
| [Analytics](http://127.0.0.1:8000/#analytics) | Compare worker and total times, filter by format and select a bar to open a run. |
| [History](http://127.0.0.1:8000/#history) | Search filenames and filter by status. Reopen, download or delete saved jobs. |
| [Architecture](http://127.0.0.1:8000/#architecture) | Inspect each stage and compare the local worker with the AWS design. Switching diagrams leaves the execution environment unchanged. |

- [Architecture, tests, limitations and AWS deployment](docs/FILES.md)
- [Presentation walkthrough](docs/PRESENTATION.md)
- [Input examples](examples/)

## Original LambdaVerse playground

The optional teaching environment below runs separately on port 5173. Its in-memory demo and simulated metrics do not process or access the files in the main application.

LambdaVerse demonstrates deployment of AWS Lambda functions in an event-driven environment. Follow one Python function from draft through deployment, trigger delivery, execution, monitoring and cleanup. The workspace root is the project root.

### Local playground

Use Node 22.12+ or 24, npm and Python 3.12+. Run `npm ci` in frontend once. From the project root run `python run_demo.py` and open [Reliability lab](http://localhost:5173/#lab). The launcher reuses running demo services and starts any missing ones. Keep the terminal open while presenting.

For separate development terminals, start the two processes manually from the project root.

```powershell
python -m backend.handler
```

```powershell
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies /local to the loopback Python server on port 8787. Leave VITE_AWS_API unset. No login, AWS credentials or Python packages are needed in Demo Mode. The backend holds five functions and the latest 500 records per function in memory. Restarting clears them. Keep both processes running during a demo. Use Ctrl+C to stop each.

For a quick start, open Event Triggers with New function selected. Choose a service and click Create and enable to create its matching demo worker, deploy it and enable its trigger. The schedule shortcut runs every minute until disabled. The last selected function is remembered in this tab while the backend is running.

1. Launch Workspace, enter a unique name and choose a template. In Demo Mode edit the return expression in Monaco. Try `return {"welcome": "Hi " + event.get("name","guest")}` in Hello World. The local interpreter supports JSON-compatible Python literals, event, event.get(), str(), addition, equality and the supplied S3 aggregation. Keep the signature and template setup unchanged. Arbitrary Python, imports and external calls are unsupported. AWS mode shows read-only approved code.
2. Create Function saves a draft. Deploy Function packages the selected version in AWS mode or activates it locally. Save changes and deploy again to replace the active configuration. Draft changes do not stop existing cloud schedules.
3. Enable API Gateway and send a POST with a JSON body. The API response template echoes the body. Edit Manual event and use Invoke to pass a JSON object directly to the last deployed version. Use Disable to pause a trigger or Remove trigger to drop its configuration.
4. Choose S3 file processing, deploy again and enable Amazon S3. Upload a UTF-8 TXT, CSV or JSON file up to 1 MiB using a simple filename. The template reads object metadata. The simulator discards the bytes after validation.
5. Deploy Scheduled task, enable EventBridge with `rate(1 minute)` and wait for history to show a schedule event. Manual test is recorded separately. Disable before editing the rate. Rates accept 1–9999 minutes, hours or days with matching singular or plural. Cron is not supported.
6. Open Architecture to see Execution output next to the diagram. With the S3 file processing demo enabled, click **Run sample upload**. The demo sends a 19-byte hello.txt through the same endpoint as the file picker. **Invoke** uses example metadata for a manual test. Use Replay to repeat the animation without running the function again. Select diagram nodes for details and use the fit control to reset zoom. Expand console entries to inspect JSON. Clear console only hides the current view. Refresh retrieves history again.
7. Select an existing function in the workspace to edit or delete it. Confirm deletion explicitly.

## Reliability lab

Press **Run experiment** with the defaults. The browser creates or reuses the dedicated demo worker `lv-reliability-lab` in one of the five local function slots. A repeated delivery keeps its original ID. The baseline processes every delivery once. The second run uses zero to three retries with exponential delays of 250, 500 and 1000 ms and optional suppression of IDs that already succeeded. Faults are deliberate manual test records with the size field omitted. Valid samples use the local upload endpoint. The experiment is unavailable in AWS mode.

Expand any row to trace individual attempts. **Repair and retry** resends unresolved samples with correct metadata. The original comparison remains intact. The latest completed experiment stays in the browser tab across reloads. Its temporary queue and duplicate tracking are local to the experiment. Stopping the Python server clears its separate function registry and logs.

Use the [presentation walkthrough](docs/PRESENTATION.md) to explain the design. Example results from the same local run are available as a [print report](docs/reliability-report.pdf), [attempt table](docs/reliability-report.csv) and [complete trace](docs/reliability-report.json).

## Design

React and Vite render Tailwind styles, SVG service illustrations, Framer Motion and GSAP effects. React Flow highlights the observed event route. The animation illustrates the order of operations and does not measure network transit time. Recharts displays the selected time range.

In AWS mode the browser calls an API Gateway HTTP API with a JWT. A Python management Lambda checks the owner subject and uses Boto3. The API trigger uses this authenticated proxy to invoke the selected worker synchronously. Enabling the trigger authorizes that function's API path. The application does not provision public endpoints per worker.

The manager stores its registry in state.json in a private stack bucket. ObjectCreated notifications use a separate uploads/function-name/ prefix per worker. EventBridge rules target workers directly. Workers receive only logging permissions and run the bundled templates in lambda_functions. Direct responses return to the browser. Asynchronous results arrive via CloudWatch Logs, polled while a schedule is enabled or an upload is pending. Do not submit secrets. Synchronous input and output are omitted from cloud logs. Object keys and asynchronous event metadata can appear in logs.

Monitoring queries AWS/Lambda for Invocations, Errors, Duration, ConcurrentExecutions and Throttles. CloudWatch may report late. Missing values appear as dashes. Duration is the mean of available interval averages. History samples up to 100 recent messages per stream across five recent streams. It can lag or omit executions. Reusing names can include historical metrics. Demo durations measure local template processing only.

## AWS setup and deployment

Cloud deployment is optional and incurs charges. Commands below are for an authorized operator. Use an isolated AWS sandbox account, a unique prefix per stack and a dedicated bucket managed by this stack. The manager owns the bucket notification configuration. Never point it at a shared bucket.

Install AWS CLI, AWS SAM CLI and Python 3.13 for the SAM runtime. Configure a short-lived CLI session with permission to create the stack resources and IAM roles. For local SDK development use a virtual environment.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r backend/requirements.txt
python infrastructure/prepare.py
cd infrastructure
sam validate --lint
sam build
sam deploy --guided
```

Run prepare.py after backend or template edits. It stages the Python source and requirements under infrastructure/.aws-sam-src. The SAM template provisions the API, worker IAM role, manager with its execution role, and bucket. Review the changeset and IAM capabilities before accepting. Use an AWS region supporting both selected Python runtimes. Allow enough account concurrency quota for one reserved manager slot and one per deployed function. A single manager slot serializes registry writes. Concurrent requests can be throttled. Retry after current work finishes.

| Parameter | Value |
| --- | --- |
| Issuer | HTTPS JWT issuer such as a Cognito user pool issuer |
| Audience | Application client ID or expected JWT audience |
| Owner | Exact authorized user's JWT sub claim |
| Origin | Exact browser origin including scheme and port, without trailing slash |
| Prefix | Unique reserved prefix such as lv-workshop- |

Use an existing identity provider. The manager requires both API Gateway JWT verification and the configured subject. Set VITE_AWS_API in frontend/.env.local to the HTTPS Endpoint stack output without a trailing slash. Restart Vite or rebuild the frontend. Paste a valid short-lived JWT without the Bearer prefix into Connect AWS. The token lives in session storage for the tab. Close the tab to clear it. Never put credentials or tokens in build variables. Removing the endpoint and explicitly restarting returns to Demo Mode. AWS errors never trigger a fallback.

SAM supplies BUCKET, ROLE, PREFIX and OWNER. The manager can pass only the provisioned worker role to Lambda. Worker names and rules share the configured prefix. Configuration is limited to two runtimes, 128–1024 MB and 1–30 seconds. The manager checks deployment status through GET /functions/{id}. If polling is interrupted, select the pending function and check deployment again. Updates change code then configuration and are not atomic. Disable external triggers before updating sensitive workloads.

## Tests and build

```powershell
python -m unittest discover backend/tests -v
cd frontend
npm run build
npm test
node quickstart.test.mjs
node execution.test.mjs
node policy.test.mjs
node lab.test.mjs
```

Playwright expects Microsoft Edge, both local servers on the default ports, Demo Mode and a free function slot. Use a fresh demo without an existing lab worker for lab.test.mjs. The test removes the worker it creates. Pass `--save-sample` to replace the three example report files. The policy tests exercise 32 settings combinations, error handling and the AWS guard without a browser.

The main browser test creates and removes a test function, checks all three triggers including a one-minute wait, replays an execution and checks mobile overflow. Backend tests run without cloud access and verify validation, authorization, worker packaging, log redaction, deployment status and demo lifecycle. The production frontend is in frontend/dist. To serve Demo Mode from a static host configure an equivalent /local reverse proxy only on a trusted local machine. Never expose the unauthenticated simulator to the internet.

## Cleanup and costs

Lambda execution, API requests, S3 storage and requests, EventBridge, monitoring calls, logs and build artifact storage may incur charges. Set a budget before deployment. Polling and schedules continue to generate activity while enabled. A cloud schedule can run with the browser closed.

Disable schedules and notifications and delete every worker through the workspace before deleting the stack. Verify that no matching functions or rules remain, especially after interrupted deployments. Workers and rules are created dynamically and are outside the SAM stack. Inspect and empty only the project bucket after removing the workers. Uploaded objects have a one-day expiration rule. Run `sam delete --stack-name lambdaverse` from infrastructure using your actual stack name. Review retained CloudWatch log groups and SAM artifacts and remove only confirmed project resources. Remove the frontend endpoint setting and close the AWS tab.
