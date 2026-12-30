// The same operation and response names drive the reference and the search dialog.
function lookup(rows) {
  return '<dl class="lookup">' + rows.map(([name, description, label]) =>
    `<div><dt>${label ? `<span>${label}</span>` : ''}<code>${name}</code></dt><dd>${description}</dd></div>`
  ).join('') + '</dl>'
}

const operations = [
  ['HeadObject', 'Read the size, type and ETag of one <a href="#4-7">known key</a> without transferring its body. The usual AWS permission is <code>s3:GetObject</code>.', 'HEAD'],
  ['GetObject', '<a href="#4-3">Download the bytes</a>. Stream large objects and close the response stream. Use a range for just part of a video.', 'GET'],
  ['PutObject', 'Write one complete object. For a new gallery key, use <code>If-None-Match: *</code> on S3 to guard against accidental replacement.', 'PUT'],
  ['ListObjectsV2', 'Find keys under <code>practice/42/</code>. Pass <code>NextContinuationToken</code> back as <code>ContinuationToken</code> while <code>IsTruncated</code> is true. The JVM SDK offers <a href="#4-4">listObjectsV2Paginator</a>.', 'GET bucket'],
  ['CopyObject', 'Copy a source key to a destination. To <a href="#4-5">move a file</a>, verify the copy before deleting the source. Readers may see both keys during the move.', 'PUT'],
  ['DeleteObject', 'Remove a key. On an S3 bucket with <a href="#8-1">versioning enabled</a>, omitting the version ID creates a delete marker. Specifying a version ID targets that exact version.', 'DELETE'],
  ['DeleteObjects', 'Submit a batch and inspect every error entry. An HTTP 200 can include a failure for one photo. Keep failed keys separate for review.', 'POST'],
  ['CreateMultipartUpload', 'Start a <a href="#7-1">multipart upload</a>. Store the upload ID together with the bucket, key and source file identity.', 'POST'],
  ['UploadPart', 'Send the upload ID, part number and bytes. Save each returned ETag against its part number, even when requests finish out of order.', 'PUT'],
  ['ListParts', 'Check which parts the service has for an unfinished upload. Compare all pages with the saved part numbers and ETags before <a href="#7-2">resuming</a>.', 'GET'],
  ['CompleteMultipartUpload', 'Submit the saved part numbers and ETags in ascending order. Wait for the SDK to parse the result before marking the original ready.', 'POST'],
  ['AbortMultipartUpload', 'Cancel an unwanted upload after workers stop sending parts. Check for remaining parts and schedule cleanup of abandoned uploads.', 'DELETE']
]

const headers = [
  ['Content-Type', 'Describes the media type. Set <code>text/plain</code> for the caption and <code>image/jpeg</code> for a JPEG. Validate user uploads separately.'],
  ['Content-Length', 'Length in bytes. An ordinary HEAD reports the object size. A partial GET reports the length of the returned slice.'],
  ['Content-Disposition', 'Suggest how to present the file. For a download, try <code>attachment; filename="album.zip"</code> with a safe filename.'],
  ['Cache-Control', 'Choose who may reuse a response and for how long. Use <code>no-store</code> for sensitive proofs that should stay out of caches. Give long lifetimes only to public files with stable, revision-specific keys.'],
  ['ETag', 'An opaque validator for the selected representation. Keep the quotes when passing it back in a condition. For integrity checks, use a <a href="#7-6">documented checksum</a>.'],
  ['If-Match', 'Send the ETag you read. If another edit changed it, a conditional S3 write fails with 412 so the editor can resolve the conflict.'],
  ['If-None-Match', 'On GET, send a cached ETag. A match returns 304 and the client reuses its copy. On PUT, <code>*</code> requires that the key have no current object.'],
  ['Range', 'Ask for an inclusive interval. <code>bytes=0-5</code> requests six bytes. Amazon S3 supports one range per GET.'],
  ['Content-Range', 'Read the returned interval and total size. <code>bytes 0-5/21</code> describes the first six bytes of a 21-byte object.'],
  ['x-amz-meta-*', 'Store a small user-defined value such as <code>x-amz-meta-album: 42</code>. In an SDK metadata map use the name <code>album</code>. Keep secrets out of metadata.'],
  ['x-amz-version-id', 'Identifies a specific stored version on versioned S3 buckets. Keep it with the key if a later read must retrieve the exact original.'],
  ['x-amz-request-id', 'Record this identifier with the operation, time and status when diagnosing an S3 response. Keep credentials and signed query strings out of logs.']
]

const failures = [
  ['BadDigest', 'The supplied checksum differs from what arrived. Recompute it over the exact bytes sent and check the algorithm and encoding.', '400'],
  ['InvalidPart', 'A part is missing or its ETag differs. Check the upload ID and compare the saved entries with ListParts. On R2, also check that all nonfinal parts are the same size.', '400'],
  ['AccessDenied', 'Check the active identity, requested action, bucket, key and policy conditions. On R2, verify the token’s bucket scope. A denied HEAD can also hide a missing key.', '403'],
  ['SignatureDoesNotMatch', 'Compare the method, host, encoded path, query and signed headers with the original request. Check the signing Region and clock. Generate a fresh URL after fixing the mismatch.', '403'],
  ['NoSuchKey', 'Compare the complete key, including case, spaces and any leading slash. Check for a current delete marker if versioning is enabled.', '404'],
  ['NoSuchUpload', 'The upload ID may be wrong, complete, expired or aborted. Check the destination before starting a replacement upload.', '404'],
  ['ConditionalRequestConflict', 'A concurrent operation interrupted a conditional write. Recheck state. For a conflicting S3 conditional multipart completion, initiate a new upload and send the parts again if the write is still needed.', '409'],
  ['PreconditionFailed', 'The condition no longer holds. Re-read the current ETag or choose a fresh key. Dropping the condition can overwrite somebody else’s edit.', '412'],
  ['InvalidRange', 'The requested interval cannot be served. Check the current size and revision. For a 21-byte caption the last valid offset is 20.', '416'],
  ['Too Many Requests', 'R2 limits concurrent writes at a single key to one per second. Check for several writers targeting one key. Serialize updates or give each revision its own key and back off before retrying.', '429'],
  ['SlowDown', 'Reduce concurrent requests. Let the SDK apply bounded retries with backoff and jitter, and check whether traffic is concentrated on a small set of keys.', '503']
]

const reviewItems = [
  ['access', 'Access', 'A guest can open the shared proof. A signed-out visitor and a guest from another studio cannot.'],
  ['credentials', 'Credentials', 'The worker has only the required permissions. No keys, session tokens or signed URLs appear in source, logs or analytics.'],
  ['writes', 'Writes', 'Two editors saving the same revision cannot silently overwrite one another. The losing editor sees a recoverable conflict.'],
  ['integrity', 'Integrity', 'A downloaded original matches its trusted checksum. An interrupted multipart upload can resume or be cleaned up.'],
  ['delivery', 'Delivery', 'A real browser can upload and play a video. Private proofs stay private through the CDN, including on a cache hit.'],
  ['retries', 'Retries', 'A timed-out write and a duplicate event leave one correct gallery record. Retry attempts and total wait time have limits.'],
  ['operations', 'Monitoring', 'The team can trace a failed request, spot a spike in errors and identify stored versions or abandoned uploads that drive costs.'],
  ['restore', 'Recovery', 'Someone has restored a deleted test album from an independent backup, checked the bytes and recorded the recovery time.']
]

const referenceLessons = [
`<p>You know the key of a photo and need its size. Use <code>HeadObject</code>. You know only the album prefix and need to find the photo. Use <code>ListObjectsV2</code>. This distinction matters when a worker has permission to read individual objects but can’t list the bucket.</p>
<p>Use the guide search to look up an operation, a header or a status such as <code>412</code>. The examples here assume Amazon S3 general purpose buckets unless a provider is named.</p>
${lookup(operations)}
<p>For the full request formats, see the <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_Operations_Amazon_Simple_Storage_Service.html">Amazon S3 API</a>. When changing providers, check the exact options against the <a href="https://developers.cloudflare.com/r2/api/s3/api/">R2 API list</a> or the <a href="https://docs.rustfs.com/en/reference/s3-compatibility">RustFS test matrix</a>.</p>`,

`<p>A video player can ask for six bytes of a file without downloading the rest. The same request works on the gallery caption. Here’s the relevant part of a successful exchange, with authentication omitted.</p>
${snippet('HTTP · first six bytes', `GET /practice/42/caption.txt HTTP/1.1
Host: gallery-example.s3.us-east-1.amazonaws.com
Range: bytes=0-5

HTTP/1.1 206 Partial Content
Content-Type: text/plain
Content-Range: bytes 0-5/21
Content-Length: 6

Sunset`)}
<p>Read the two lengths together. The server sent 6 bytes, the original contains 21 and the next unread byte starts at offset 6. If a proxy returns 200 with the entire file, appending that response to a partial download would duplicate bytes.</p>
${lookup(headers)}
<p>See <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingMetadata.html">stored metadata</a>, <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html">GET request and response headers</a> and <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html">conditional writes</a> for the full rules.</p>`,

`<p>Start with the operation, HTTP status and service error code. A 403 on a signed download can mean the signature changed in transit or the caller lacks permission. Those problems have different fixes. When the service supplies a code, the AWS SDK exposes it through <code>awsErrorDetails().errorCode()</code> on an <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/model/S3Exception.html">S3Exception</a>.</p>
${lookup(failures)}
<details><summary>Can an HTTP 200 still mean a photo failed?</summary><p>Yes. <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_DeleteObjects.html">DeleteObjects</a> can return per-key errors in a successful response. <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_CompleteMultipartUpload.html">CompleteMultipartUpload</a> can start a 200 response while the service is still processing the upload. Let the SDK parse the final response and check the operation’s result before updating the gallery.</p></details>
<p>Check the provider’s definitions for the exact response. Both <a href="https://docs.aws.amazon.com/AmazonS3/latest/developerguide/ErrorResponses.html">Amazon S3</a> and <a href="https://developers.cloudflare.com/r2/api/error-codes/">Cloudflare R2</a> publish error catalogs.</p>`,

`<p>A 100 GiB video split into 8 MiB chunks would need 12,800 parts. Both S3 and R2 stop at 10,000 parts per upload. Using 16 MiB parts brings that down to 6,400.</p>
${lookup([
  ['Object key', 'S3 and R2 allow 1,024 bytes for the entire key, including prefixes and slashes. Count UTF-8 bytes because some characters occupy several bytes.'],
  ['Single PUT', 'AWS documents up to 5 GB for a single PUT. R2’s exact single-request ceiling is 5 GiB minus 5 MiB. Switch to multipart well before reaching either limit.'],
  ['Multipart object', 'S3 lists 48.8 TiB as its maximum. R2’s detailed limit is 5 TiB minus 5 GiB, about 4.995 TiB. Check the total size before you start.'],
  ['Part count', 'Use 1 through 10,000. For a known file size, divide its bytes by 10,000 and round up to get the smallest part size that fits the count limit. Then apply the provider’s size rules.'],
  ['Part size', 'S3 accepts 5 MiB through 5 GiB per part, with a smaller final part allowed. On R2 use equal-sized parts of at least 5 MiB except for the last, and stay within the request ceiling.'],
  ['ListObjectsV2', 'Amazon S3 returns up to 1,000 entries per page. Follow the continuation token even when a page is short. A grouped prefix also counts toward the page size.'],
  ['DeleteObjects', 'Amazon S3 accepts up to 1,000 keys in a batch. For 2,350 keys, plan at least three requests and reconcile any per-key failures.']
])}
<p>For a shared upload client, pick a comfortable part size, calculate the part count and check memory use. Four workers buffering one 16 MiB part each need 64 MiB for payloads alone. A streaming implementation can have a different memory profile.</p>
<p>These figures use the providers’ published units. One GiB is 1,024 MiB. Check the current <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-keys.html">S3 key rules</a>, <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/upload-objects.html">single uploads</a>, <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html">multipart limits</a>, <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectsV2.html">listing limits</a> and <a href="https://developers.cloudflare.com/r2/platform/limits/">R2 limits and footnotes</a> before setting hard limits in your app.</p>`,

`<p>A guest reports that one photo is missing. First identify the failing request. Did the gallery select the wrong key, did storage reject the request, or did the browser block the response? Keep the original request time, operation, status and request ID so you can compare them with a controlled test.</p>
<h3>Inspect a key without downloading it</h3>
<p>Use the <a href="#3-3">practice profile and caption</a> with the matching Region, bucket and endpoint. Save <code>${sourcePath('InspectKey')}</code> in the <a href="#3-4">Gradle project</a> and run <code>${runGallery('InspectKey')}</code>. This sends one HEAD request through the SDK. It leaves the object untouched.</p>
${s3Program('InspectKey',
`String key = System.getenv("GALLERY_KEY");
if (key == null || key.isBlank()) {
    throw new IllegalArgumentException("Set GALLERY_KEY");
}
var request = HeadObjectRequest.builder()
    .bucket(bucket).key(key).build();
try {
    var info = storage.headObject(request);
    System.out.println("HEAD OK, bytes=" + info.contentLength()
        + ", type=" + info.contentType());
} catch (S3Exception failure) {
    throw new IllegalStateException("HEAD HTTP " + failure.statusCode()
        + ", request ID=" + failure.requestId());
} catch (software.amazon.awssdk.core.exception.SdkClientException failure) {
    throw new IllegalStateException(
        "Client error. Check the profile, endpoint and connection.");
}`,
`val key = System.getenv("GALLERY_KEY")
require(!key.isNullOrBlank()) { "Set GALLERY_KEY" }
val request = HeadObjectRequest.builder()
    .bucket(bucket).key(key).build()
try {
    val info = storage.headObject(request)
    println("HEAD OK, bytes=" + info.contentLength()
        + ", type=" + info.contentType())
} catch (failure: S3Exception) {
    error("HEAD HTTP " + failure.statusCode()
        + ", request ID=" + failure.requestId())
} catch (failure: software.amazon.awssdk.core.exception.SdkClientException) {
    error("Client error. Check the profile, endpoint and connection.")
}`)}
<p>For the practice caption, expect <code>HEAD OK, bytes=21, type=text/plain</code>. That confirms the selected identity can read metadata at that endpoint. A guest may use a different credential, hostname or cached copy. The example keeps error output short to avoid printing private request details.</p>
<h3>Choose the next check</h3>
<details><summary>HEAD returns 403. Is the key missing?</summary><p>Possibly. On Amazon S3, a missing key produces 404 if the caller has <code>s3:ListBucket</code> and 403 if it lacks that permission. <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_HeadObject.html">HEAD errors</a> have no detailed response body. Test a known readable key under the same prefix with the same identity, then have an authorized operator check the exact failing key. Keep the bucket private.</p></details>
<details><summary>The SDK works but the guest’s signed link fails</summary><p>Try a fresh link with its intended method. A URL signed for GET can fail if a diagnostic tool sends HEAD. Compare the host, path and signed headers, and check the issuing session. <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html">Temporary AWS credentials</a> can expire before the link’s advertised lifetime.</p></details>
<details><summary>The browser fails but the same upload works from a terminal</summary><p>Look at the browser’s network panel. If the OPTIONS request failed, compare the origin, method and requested headers with the <a href="#6-5">CORS rules</a>. If the PUT succeeded but JavaScript cannot read its ETag, check the exposed response headers. Confirm what arrived before uploading again.</p></details>
<details><summary>A write timed out. Should I retry?</summary><p>The server may have stored the file before the connection failed. Check the intended key and revision, compare a trusted checksum or upload identifier, then decide whether a retry is safe. For a create-only upload keep the original condition. For a multipart upload check the recorded upload ID and parts.</p></details>
<details><summary>HEAD shows the new size but the gallery still shows the old proof</summary><p>Compare the album record’s revision with the URL in the browser. Inspect the cache headers and test the origin separately from the CDN. If an old proof is cached, use the correct <a href="#9-4">revision-specific key</a> or invalidate the affected cached path.</p></details>`,

`<p>Run these checks on a private test album before sharing the first real one. Mark a check only after you’ve seen the expected result. The list records your review and makes no requests to your storage service.</p>
<div class="lab" role="group" aria-labelledby="review-title">
<div class="lab-heading"><strong id="review-title">Gallery launch review</strong><button class="lab-reset" type="button" id="clear-review">Reset</button></div>
<output class="lab-note" id="review-count" aria-live="polite"></output>
<progress id="review-progress" value="0" max="${reviewItems.length}" aria-label="Completed checks"></progress>
${reviewItems.map(([id, title, action]) =>
  `<label class="review-item"><input type="checkbox" data-review="${id}"><span><strong>${title}</strong> · ${action}</span></label>`
).join('')}
</div>
<p>Checks stay in this tab when session storage is available. Reset the list for each deployment. If a test fails, record the operation, owner and next step. Start with <a href="#6-2">access policies</a>, <a href="#9-6">safe retries</a> or the <a href="#8-6">recovery exercise</a> as appropriate.</p>
<p>For the final test, have someone else open the invitation, download an original and confirm that a second album stays inaccessible. That one walk-through exercises the path your client will actually use.</p>`
]

const referenceIndex = [
  operations.map(([name,, method]) => method+' '+name).join(' ') + ' listObjectsV2Paginator continuationToken',
  headers.map(([name]) => name).join(' ') + ' 206 304 partial content',
  failures.map(([name,, status]) => status+' '+name).join(' ') + ' S3Exception',
  'multipart part size object size 10000 10,000 bytes gib tib mib key length quota maximum',
  'inspectkey debugging headobject 403 404 timeout cors cache presigned url client error',
  'launch review deployment recovery backup'
].map(text => text.toLowerCase())

const reviewStorageKey = 's3-guide-launch-v1'
let reviewed = new Set()
function setupReference() {
  const items = [...document.querySelectorAll('[data-review]')]
  try {
    const saved = JSON.parse(sessionStorage.getItem(reviewStorageKey))
    if (Array.isArray(saved)) reviewed = new Set(saved)
  } catch {}
  function update() {
    const done = items.filter(item => item.checked).length
    document.querySelector('#review-progress').value = done
    document.querySelector('#review-count').textContent =
      done === items.length ? 'All checks marked complete.' : `${done} of ${items.length} checks complete`
    try { sessionStorage.setItem(reviewStorageKey, JSON.stringify([...reviewed])) } catch {}
  }
  for (const item of items) {
    item.checked = reviewed.has(item.dataset.review)
    item.onchange = () => {
      if (item.checked) reviewed.add(item.dataset.review)
      else reviewed.delete(item.dataset.review)
      update()
    }
  }
  document.querySelector('#clear-review').onclick = () => {
    reviewed.clear()
    for (const item of items) item.checked = false
    update()
  }
  update()
}
