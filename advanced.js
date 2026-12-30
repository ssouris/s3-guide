const streamingCode = [`var crc = new java.util.zip.CRC32();
long count = 0;
try (var stream = storage.getObject(request)) {
    byte[] buffer = new byte[64 * 1024];
    int n;
    while ((n = stream.read(buffer)) != -1) {
        crc.update(buffer, 0, n);
        count += n;
    }
} catch (java.io.IOException e) {
    throw new java.io.UncheckedIOException(e);
}`,
`val crc = java.util.zip.CRC32()
var count = 0L
storage.getObject(request).use { stream ->
    val buffer = ByteArray(64 * 1024)
    while (true) {
        val n = stream.read(buffer)
        if (n == -1) break
        crc.update(buffer, 0, n)
        count += n
    }
}`]

const advancedOperations = [
`<p>The photographer has added a 26 MiB video to the sunset album. Halfway through the upload, the connection drops. With a single request, the gallery might have to resend the whole video. A <strong>multipart upload</strong> lets it retry just the parts that didn’t arrive.</p>
<ol><li><strong>Start.</strong> Call <code>CreateMultipartUpload</code> with the bucket, final key and content type. Save the upload ID from the response.</li>
<li><strong>Send parts.</strong> Divide the video into 8, 8, 8 and 2 MiB. Give each part its position, starting at 1. Save each successful response’s part number, ETag and any required checksum.</li>
<li><strong>Complete.</strong> Send the ordered part records with <code>CompleteMultipartUpload</code>. After the service confirms completion, readers can fetch the new video as one object.</li></ol>
<p>For a layout that works on both providers, keep all parts except the last the same size, at least 5 MiB each and within the provider’s <a href="#13-4">per-request limit</a>. The last part can be smaller. Check the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html">S3 limits</a> and <a href="https://developers.cloudflare.com/r2/objects/multipart-objects/">R2 rules</a> before choosing a part size. Both allow up to 10,000 parts per upload.</p>
<p>The following fragment shows one request in an uploader. It assumes you have an active <code>uploadId</code>, the object’s <code>key</code> and a byte array called <code>partBytes</code> holding the third 8 MiB slice. Use the client and imports from <a href="#4-7">PublishCaption</a>.</p>
${jvmSnippet('Send part 3',
`var part = UploadPartRequest.builder()
    .bucket(bucket).key(key).uploadId(uploadId)
    .partNumber(3).build();
var receipt = storage.uploadPart(part, RequestBody.fromBytes(partBytes));
String partETag = receipt.eTag();`,
`val part = UploadPartRequest.builder()
    .bucket(bucket).key(key).uploadId(uploadId)
    .partNumber(3).build()
val receipt = storage.uploadPart(part, RequestBody.fromBytes(partBytes))
val partETag = receipt.eTag()`)}
<p>Record the response before starting the next part. If the editor cancels the video, stop any active transfers and abort the multipart upload. Unfinished parts can cost money while they remain in storage.</p>`,

`<p>After the connection returns, the gallery needs to know which bytes the server already has. Keep a small record of the bucket, key, upload ID, part size, source file identity and each confirmed part. Save it somewhere that survives an app restart.</p>
<p><strong>Try resuming the video.</strong> Parts 1 and 2 are saved. Part 3 failed. Send part 4 first, then retry part 3 and finish the upload. This simulation runs entirely in your browser.</p>
<div class="lab" id="resume-demo">
<div class="lab-heading"><strong>sunset.mp4</strong><button class="lab-reset" type="button" id="upload-reset">Reset</button></div>
<progress id="upload-meter" max="26" value="16" aria-label="Video upload progress"></progress>
<div class="upload-parts">
<div><strong>Part 1 · 8 MiB</strong><span>Saved</span></div>
<div><strong>Part 2 · 8 MiB</strong><span>Saved</span></div>
<div><strong>Part 3 · 8 MiB</strong><button type="button" id="part-three">Retry part 3</button></div>
<div><strong>Part 4 · 2 MiB</strong><button type="button" id="part-four">Send part 4</button></div>
</div>
<output id="resume-state" aria-live="polite"></output>
<button type="button" class="lab-action" id="finish-upload" disabled>Complete upload</button>
</div>
<p>You only needed to send 10 MiB more. The service assembles the file by part number, so receiving part 4 before part 3 is fine.</p>
<p>In a real app, first check that the source file hasn’t changed. Then compare <code>ListParts</code> with your saved records, following the pagination markers. If a part’s receipt is missing, resend the original bytes with the same upload ID and part number. Save the new receipt. Use <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html">your own confirmed records</a> to complete the upload.</p>
<p>If the file changed or a cleanup rule expired the upload, start a new one. R2’s default cleanup window for incomplete uploads is seven days. On S3, configure a <a href="#8-2">lifecycle rule</a> to clean up abandoned uploads.</p>`,

`<p>Suppose the gallery needs to verify a long video on a machine with little memory. Reading the entire video into a byte array could exhaust the heap. A <strong>stream</strong> lets the program process one buffer at a time and reuse the memory.</p>
<p>We’ll practice on the small caption from <a href="#3-3">Chapter 3</a>. If you removed it, repeat the caption upload and keep that terminal open. The next three lessons build toward a complete <a href="#7-6">read-only example</a> in the same Gradle project.</p>
${jvmSnippet('Read through a 64 KiB buffer', ...streamingCode)}
<p>Each read returns the number of bytes it actually filled. Pass just those bytes into the checksum calculation. Processing the full buffer on the final read would include leftover data. Closing the response also releases the client’s connection resources.</p>`,

`<p>A video player may want to skip ahead. It can ask for a byte interval with a <strong>range request</strong>. The first byte is at position zero and the ending position is included. For example, <code>bytes=0-5</code> returns six bytes.</p>
${jvmSnippet('Read the opening word',
`var firstWord = GetObjectRequest.builder()
    .bucket(bucket).key(key).range("bytes=0-5").build();
System.out.println(storage.getObjectAsBytes(firstWord).asUtf8String());`,
`val firstWord = GetObjectRequest.builder()
    .bucket(bucket).key(key).range("bytes=0-5").build()
println(storage.getObjectAsBytes(firstWord).asUtf8String())`)}
<p>For our ASCII caption, the result is <strong>Sunset</strong>. Byte offsets don’t always line up with letters in UTF-8. For media, let the player map timestamps to byte ranges using the file format’s index.</p>
<p>If you save the first 8 MiB of a video before a download fails, the next request can start at <code>bytes=8388608-</code>. Verify the partial response and its <code>Content-Range</code> before appending. <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html">S3 GetObject</a> supports one range per request. Keep the ETag from the first response so the next request reads the same revision.</p>`,

`<p>What if someone replaces the video between range requests? The first half could come from yesterday’s cut and the second from today’s. A condition lets the service reject a request when its assumptions no longer hold.</p>
<dl><dt>Read if unchanged</dt><dd>Send <code>If-Match</code> with the saved ETag on each subsequent read. If the content changed, restart the download with the new object.</dd>
<dt>Create once</dt><dd>Use <code>If-None-Match: *</code> on a write to protect an existing key from accidental replacement.</dd>
<dt>Save an edit</dt><dd>Use <code>If-Match</code> with the ETag from the editor’s original read. If another editor saved a change, reload it before deciding how to merge.</dd></dl>
<p>Here’s the read condition combined with a range. Keep the ETag exactly as returned, including any quotes.</p>
${jvmSnippet('Guard a partial read',
`var guarded = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(etag)
    .range("bytes=0-5").build();`,
`val guarded = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(etag)
    .range("bytes=0-5").build()`)}
<p>A <code>412 Precondition Failed</code> response tells the app to reconsider its saved state. Retrying the identical request won’t reconcile two edits. See the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html">S3 conditional write guide</a> and <a href="https://developers.cloudflare.com/r2/api/s3/api/">R2 implementation table</a> for the conditions each operation accepts.</p>`,

`<p>An ETag helps detect a change between requests. To check for accidental corruption, compare a checksum of the received bytes with one computed from the original. A multipart ETag doesn’t generally equal a checksum of the whole file.</p>
<p>For the exercise we know the exact original bytes, including the final newline. The program reads the ETag, checks the opening word, then streams the object and compares its size and CRC32 with the expected values. It makes three read requests and leaves your bucket unchanged.</p>
<p>Save <code>${sourcePath('CheckCaption')}</code> in the <a href="#3-4">Chapter 3 project</a> and run <code>${runGallery('CheckCaption')}</code> with <code>GALLERY_KEY</code> pointing to the test caption.</p>
${captionProgram()}
<p>Expect <code>Sunset</code> followed by <code>Verified 21 bytes</code>. Changing the line ending from LF to CRLF adds one byte, so this check will fail even if the caption looks identical on screen.</p>
<p>For real uploads, compute and retain a trusted checksum when you first ingest the file, or use the service’s supported checksum features. Compare the same algorithm over the same bytes. In particular, distinguish a <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html">full-object checksum from a composite one</a>. CRC32 can detect common transfer errors. It cannot establish who supplied the file.</p>`,

`<p>The studio wants to generate smaller previews for 80,000 photos. How will you know which ones still need work if the job stops halfway through?</p>
<ol><li><strong>Define the inputs.</strong> Save a manifest with each source bucket, key, revision and intended output key. Exclude existing previews so they won’t become inputs on the next run.</li>
<li><strong>Try a small sample.</strong> Generate previews for ten originals. Check their dimensions, orientation, file sizes and access rules before processing the rest.</li>
<li><strong>Make retries safe.</strong> Derive each output key from the photo ID, source revision and preview size. A worker can check for a completed preview before repeating a conversion.</li>
<li><strong>Record outcomes.</strong> Track successes and failures per object. Retry only the failed items after fixing the cause, then compare the results with the manifest.</li></ol>
<p><a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/batch-ops.html">S3 Batch Operations</a> can run a supported operation on each listed object, including invoking a Lambda function for custom image processing. For a provider-independent approach, put the manifest entries on a queue and use a limited number of workers.</p>
<details><summary>What if a worker crashes after writing a preview?</summary><p>The job record may still say “pending.” On retry, check the destination against the expected source revision and preview settings. If it matches, mark the item complete. Otherwise regenerate the preview and verify it before acknowledging the task.</p></details>`
]

function captionProgram() {
  return s3Program('CheckCaption',
String.raw`String key = System.getenv("GALLERY_KEY");
String etag = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build()).eTag();

var first = GetObjectRequest.builder().bucket(bucket)
    .key(key).ifMatch(etag).range("bytes=0-5").build();
System.out.println(storage.getObjectAsBytes(first).asUtf8String());

var request = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(etag).build();
${streamingCode[0]}

byte[] original = "Sunset over the bay.\n".getBytes(UTF_8);
var expected = new java.util.zip.CRC32();
expected.update(original);
if (count != original.length || crc.getValue() != expected.getValue()) {
    throw new IllegalStateException("Caption differs from the original");
}
System.out.println("Verified " + count + " bytes");`,
String.raw`val key = requireNotNull(System.getenv("GALLERY_KEY"))
val etag = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build()).eTag()

val first = GetObjectRequest.builder().bucket(bucket)
    .key(key).ifMatch(etag).range("bytes=0-5").build()
println(storage.getObjectAsBytes(first).asUtf8String())

val request = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(etag).build()
${streamingCode[1]}

val original = "Sunset over the bay.\n".encodeToByteArray()
val expected = java.util.zip.CRC32()
expected.update(original)
check(count == original.size.toLong() && crc.value == expected.value) {
    "Caption differs from the original"
}
println("Verified " + count + " bytes")`, true)
}
