# LambdaVerse Files · Final-year presentation

**Problem.** Raw spreadsheets contain repeated rows, inconsistent spacing and malformed records. Editing them manually is slow and makes changes difficult to verify.

**Project.** An upload creates a persistent job. A Python worker processes the contents, produces a cleaned copy and records what changed. The browser can disconnect between submission and download. The AWS deployment uses an S3 creation notification to invoke a Lambda worker.

## Three-minute demonstration

**Question** — Can an automated workflow identify records that deserve review without silently dropping legitimate orders?

1. Open [the local application](http://127.0.0.1:8000/), leave duplicate removal on and click **Run demo batch**. The queue submits CSV, JSON and TXT files as independent jobs. **Download ZIP** includes one output per successful job plus a manifest.
2. Click **Check quality** beside **orders.csv**. The worker removed two duplicate orders and one blank row. The browser evaluates all 16 remaining records. It accepts 13 automatically, or 81.3% rounded to one decimal place.
3. Select **Review**. A105 lacks a city and A113 lacks a quantity. A109 has revenue of 3,250. The upper statistical threshold is 2,372.5. Explain that an unusual sale may still be genuine.
4. Inspect A109 by selecting **Revenue outlier**. Assuming a reviewer has confirmed the sale, choose **Accept this record**. The accepted count rises to 14. Download **Accepted CSV** and **Review report** to show the decision and its original reason. The worker's stored result remains intact.
5. Try a maximum revenue of 2,000. A104 now also needs review. Changing a rule clears manual decisions. Compare the outcomes and explain how a fixed business rule differs from a statistical flag.
6. In **Analytics**, select a bar to inspect a completed run. In **Architecture**, compare recorded local timings with the AWS reference diagram. The diagram does not deploy resources.

## Additional demonstrations

1. Start `python run_project.py` and open [LambdaVerse Files](http://127.0.0.1:8000/). Point out **Local online**. The computer is running both the file API and a background worker.
2. Select **Try sample CSV**. Use **Replay** and select the four pipeline stages to explain how a file reaches the worker. Replay illustrates the sequence without creating a second job. **View result** opens the comparison. Find the two repeated records and the blank row in the original. Four unique rows remain.
3. Download the result, save the JSON report and use **Print / PDF**. The PDF includes the selected preview. The JSON report excludes file contents.
4. Turn off **Remove duplicate CSV rows** and repeat. Six records now remain. Show **Analytics → CSV** and compare the two groups. The table sums all saved successful CSV runs for each setting. Use a new data directory for an isolated comparison, or show each job individually.
5. Upload [invalid.json](../examples/invalid.json). Explain how the worker reports the error without publishing a partial result. Upload [valid.json](../examples/valid.json) to demonstrate recovery.
6. Refresh the browser. In **History**, search for inventory and filter by status. Open **Analytics**, switch between **Worker** and **Total**, then select a bar to reopen the corresponding result.
7. In **Architecture**, inspect the job timeline and select **AWS**. Explain how an S3 object creation notification starts the Lambda worker. The AWS diagram is a reference while running locally. Selecting it leaves the data on the computer.

## Screens for the project report

The packaged examples come from a browser test using temporary files. The measured times reflect that computer and run.

- [Workspace before upload](../frontend/files-start.png)
- [Batch queue](../frontend/files-batch.png)
- [Data quality and flagged records](../frontend/files-quality.png)
- [Manual review](../frontend/files-approval.png)
- [CSV result with row annotations](../frontend/files-result.png)
- [Performance and outcomes for four test jobs](../frontend/files-analytics.png)
- [AWS architecture reference](../frontend/files-architecture.png)
- [Phone layout](../frontend/files-mobile-result.png)

## Questions to prepare for

- **Why asynchronous processing?** The upload API can acknowledge a job before the transformation finishes. A durable record lets the browser reconnect later.
- **What happens after a crash?** At startup the local worker resubmits queued and unfinished jobs. It writes each file through an atomic rename. The S3 handler ignores notifications for completed jobs and writes deterministic output keys.
- **How is the event loop prevented?** The bucket notification listens only on incoming/. Reports and results use different prefixes.
- **What are the limits?** One owner, 1 MiB UTF-8 inputs, a 3 MiB output limit and a single local worker. The local app runs on a trusted computer. A cloud deployment requires the separate stack, valid identity provider and authorized account.
- **What could be improved?** Large-file streaming, shared durable retry queues, conditional writes for concurrent workers and per-user access controls.

See [the architecture and evaluation notes](FILES.md) for the processing rules and deployment instructions.

# Optional LambdaVerse reliability demonstration

## Research question

How many extra invocations does it take to process more files when delivery is unreliable? The application compares a one-attempt baseline with a configurable client policy that retries failures and recognizes repeated file IDs.

## Three-minute walkthrough

1. Run `python run_demo.py` from the project root after installation. Open [Reliability lab](http://localhost:5173/#lab). Keep **Mixed traffic**, two retries and **Skip duplicate events**. Click **Run experiment**.
2. Read the delivery table. There are six deliveries but only five unique files because A appears twice. The baseline processes three unique files. The test policy processes four.
3. Expand the B row. Its first notification lacks a size. The lab sends the complete sample after a 250 ms wait. Select **Trace event** for a failed attempt to show the red execution path. Expand **Request details** to show the missing field. Return to the lab and trace the successful retry.
4. Point to the repeated A. The client remembers successful IDs within this run. It skips the second A before invoking the function.
5. D fails even after delays of 250 and 500 ms. A retry cannot reconstruct missing data. Select **Repair and retry** to submit the corrected sample from the local dead-letter queue. The final count reaches five. Use **Print / Save PDF** or export the trace as CSV or JSON.
6. Open **View monitoring**. A fresh lab worker records six baseline invocations, eight policy invocations and one repair. Monitoring includes earlier runs on the same worker. The report isolates one experiment.

## Explain the trade-off

The policy made three retry attempts and avoided one duplicate call, so the net increase was two invocations. It improved unique-file completion from 60% to 80%. Repair brought the final rate to 100% with one additional call. Distinguish failed attempts from unresolved files. A file can fail twice and still finish successfully.

## Change one variable

| Question | Change | Expected result |
| --- | --- | --- |
| Did retries help? | Set retry limit to zero on Mixed traffic | B and D both need repair. |
| Did duplicate detection help? | Select Duplicate deliveries and enable skipping | Six deliveries produce three invocations and three unique outputs. |
| Does a higher retry limit always help? | Increase the mixed scenario from one retry to three | Extra attempts on D delay resolution without recovering it. |
| What happens with clean data? | Select No faults | Both runs process six unique files with six invocations. |

## Engineering boundaries

The browser controls sequential delivery, retry delays, duplicate detection and the temporary failure queue. The local Python backend performs every attempted invocation. Successful deliveries use the upload API. The lab injects malformed S3-shaped records through manual invocation. The animation replays results, and its speed is illustrative. The local timing sample is too small to estimate cloud latency or cost.

A production implementation would need a durable queue, shared idempotency state and an atomic relationship between recording an ID and committing side effects. A browser tab cannot guarantee exactly-once processing. The existing authenticated AWS management mode is separate from this experiment.
