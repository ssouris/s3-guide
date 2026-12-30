const compatibleStorage = [
`<p>The studio wants to keep the wedding originals in Amazon S3 and try Cloudflare R2 for downloadable previews. Which parts of the gallery can stay the same?</p>
<p>The app can still ask for a thumbnail by bucket and key. <strong>S3-compatible</strong> means the provider implements a set of S3 API requests. Each provider decides which operations, headers and options it accepts. We’ll start with a single read and work up to a migration plan.</p>
<p>For a default R2 bucket, the <a href="#3-3">Chapter 3 profile</a> uses an account-specific endpoint and <code>auto</code> as the signing Region. Copy the exact endpoint from the dashboard. The <a href="https://developers.cloudflare.com/r2/examples/aws/aws-sdk-java/">R2 Java client settings</a> also matter for uploads. Our shared client disables chunked encoding when using a custom endpoint.</p>
<p>R2’s <a href="https://developers.cloudflare.com/r2/pricing/">direct egress is free</a>. Include storage, operations and any retrieval fees in the estimate. The delivery path matters too. If a studio wants private downloads under its own domain, it can’t simply replace the hostname in an <a href="https://developers.cloudflare.com/r2/api/s3/presigned-urls/">R2 presigned URL</a>. That link works on the S3 API domain. A service on the studio’s domain can check the viewer’s access and serve the object itself.</p>`,

`<p>Suppose the studio wants an independent second copy of its originals. A backup worker can upload to Backblaze B2 using the S3 API, and a separate recovery tool can read those copies back. Give those tools distinct credentials so that you can change one without interrupting the other.</p>
<dl><dt>Endpoint</dt><dd>Copy the bucket’s <a href="https://www.backblaze.com/docs/cloud-storage-call-the-s3-compatible-api">regional S3 endpoint</a>, such as <code>https://s3.us-east-005.backblazeb2.com</code>. Supply the bucket name separately to the SDK.</dd>
<dt>Credentials</dt><dd>Create a dedicated <a href="https://www.backblaze.com/docs/cloud-storage-s3-compatible-app-keys">application key</a>. Its key ID goes in the access key ID field and its application key goes in the secret key field. B2’s master application key won’t work with the S3 API.</dd>
<dt>Visibility</dt><dd>B2 sets <a href="https://www.backblaze.com/docs/cloud-storage-map-iam-policies-and-s3-acls-to-backblaze-b2-access-controls">public access at the bucket level</a>. Keep the backup bucket private. Give public portfolio images their own delivery location.</dd></dl>
<p>Practice restoring a single original with the recovery identity. A successful upload tells you the writer has permission. Restoring the file tests the separate read path and gives you a chance to check its contents.</p>`,

`<p>A studio that already runs MinIO can test its thumbnail generator against a private practice bucket on that installation. Use a synthetic image and verify that the generator writes its preview under the expected key.</p>
<p>The original <a href="https://github.com/minio/minio">MinIO community repository</a> is archived. <a href="https://docs.min.io/aistor/installation/container/install/">MinIO AIStor</a> requires a license file even for its single-node free tier. If you’re setting up a local S3 endpoint for this guide, use the <a href="#3-5">RustFS exercise in Chapter 3</a>.</p>
<p>Choose local tests with care. AIStor’s <a href="https://docs.min.io/aistor/developers/s3-api-compatibility/">compatibility list</a> includes object reads and writes but excludes <code>PutObjectAcl</code>. A worker that always sets an object ACL can fail even when the image upload itself works. Test the final access policy on your deployment target.</p>`,

`<p>A public portfolio and a private proofing gallery have different delivery requirements. DigitalOcean Spaces offers a built-in CDN. A public portfolio can reuse cached previews across visitors, while a photographer may want a fresh authorization check for each client download.</p>
<p>Point the SDK at the <a href="https://docs.digitalocean.com/products/spaces/reference/aws-sdks/">regional Spaces endpoint</a>, such as <code>https://nyc3.digitaloceanspaces.com</code> for NYC3. Keep the delivery hostname in a separate setting. DigitalOcean documents that the <a href="https://docs.digitalocean.com/products/spaces/how-to/manage-cdn-cache/">Spaces CDN doesn’t cache presigned transfers</a>. Budget for the private path separately.</p>
<p>The distinction also affects moves. Spaces supports <code>CopyObject</code> within its <a href="https://docs.digitalocean.com/products/spaces/reference/s3-compatibility/">documented boundaries</a>. A copy across regions or clusters requires another transfer method. Check the actual source and destination before promising the studio a transfer time.</p>`,

`<p>Before switching providers, turn the gallery’s most important actions into acceptance tests. “Supports S3” is too broad to tell you whether guests can watch a video, recover an edit or open a private invitation.</p>
<dl><dt>Open a photo</dt><dd>Read a known object, verify its bytes and content type, then confirm that a visitor without permission can’t fetch the private copy.</dd>
<dt>Play a video</dt><dd>Request just the first six bytes. Check the response range and size. Repeat with a stale ETag to see whether the service enforces the condition.</dd>
<dt>Recover an edit</dt><dd>In a disposable bucket, save two revisions and restore the first. R2’s <a href="https://developers.cloudflare.com/r2/api/s3/api/">S3 API</a> lacks the bucket versioning controls used on Amazon S3. Test the gallery’s separate revision keys instead.</dd>
<dt>Clean up exports</dt><dd>Check how a provider selects temporary files. Spaces supports time-based expiration but doesn’t support tag-based lifecycle rules. A dedicated export prefix gives the studio another way to identify those files.</dd></dl>
<details><summary>Which test would catch a broken video player?</summary><p>A full download can succeed while seeking fails. The <a href="#7-4">range exercise</a> tests the exact operation the player needs. Run it through the real delivery path too, since a proxy can change how a request reaches storage.</p></details>`,

`<p>Keep the photo’s identity separate from its location. The album can refer to <code>p84</code>, while a storage record maps its original and thumbnail to the right account, bucket and key. Only the storage code needs to know which client to use. This lets you move the thumbnail without rewriting every album that contains the photo.</p>
<h3>Try the same read on two services</h3>
<p>Prepare the <a href="#3-3">Chapter 3 caption</a> in each private practice bucket you want to test. Use one terminal per provider. Keep the <code>gallery-aws</code> profile paired with the AWS Region and an empty endpoint, and the <code>gallery-r2</code> profile paired with the account’s R2 endpoint and <code>auto</code>. Use only endpoints you control or have verified with the provider. Keep credentials in the selected profile.</p>
<p>Save <code>${sourcePath('CheckProvider')}</code> in the <a href="#3-4">Gradle project</a> and run <code>${runGallery('CheckProvider')}</code> in each terminal. This read-only check expects the 21-byte caption including its final newline. It stops before downloading if the reported size differs.</p>
${s3Program('CheckProvider',
String.raw`String key = System.getenv("GALLERY_KEY");
if (key == null || key.isBlank()) {
    throw new IllegalArgumentException("Set GALLERY_KEY");
}
var info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build());
if (info.contentLength() != 21L) {
    throw new IllegalStateException("Expected 21 bytes");
}

var request = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(info.eTag()).build();
var text = storage.getObjectAsBytes(request).asUtf8String();
if (!"Sunset over the bay.\n".equals(text)) {
    throw new IllegalStateException("Caption mismatch");
}
System.out.println("Caption matches. Type: " + info.contentType());`,
String.raw`val key = System.getenv("GALLERY_KEY")
require(!key.isNullOrBlank()) { "Set GALLERY_KEY" }
val info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build())
check(info.contentLength() == 21L) { "Expected 21 bytes" }

val request = GetObjectRequest.builder()
    .bucket(bucket).key(key).ifMatch(info.eTag()).build()
val text = storage.getObjectAsBytes(request).asUtf8String()
check(text == "Sunset over the bay.\n") { "Caption mismatch" }
println("Caption matches. Type: " + info.contentType())`)}
<p>Expect <code>Caption matches. Type: text/plain</code> with the original upload settings. The <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/model/GetObjectRequest.Builder.html">If-Match condition</a> uses the ETag returned by that same provider. A changed ETag between the two requests should stop the read. A passing test confirms this specific workflow. Keep separate tests for uploads, listing and recovery.</p>`,

`<p>The studio is ready to move the previews. Begin with one test album and keep the source available until you can show that the new copy works and the gallery can switch back.</p>
<ol><li><strong>Inventory the files.</strong> Record source keys, sizes, trusted checksums, content types, cache headers and any revisions you must retain. Map each source key to its destination. Estimate transfer charges and the cost of storing both copies during the move.</li>
<li><strong>Prepare a private destination.</strong> Configure access and retention before copying. Check which metadata and versions your migration tool preserves. For example, <a href="https://developers.cloudflare.com/r2/data-migration/">Cloudflare offers</a> both bulk transfer and incremental migration on access.</li>
<li><strong>Copy and verify.</strong> Compare the inventory with the destination, investigate missing keys and verify contents using the same checksum method. <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_Object.html">ETags can depend on the upload method</a>, so matching them across services is an unreliable migration test.</li>
<li><strong>Reconcile changes.</strong> Briefly pause edits for the test album, copy any new revisions and account for deletions since the first pass. Check that the right guest can open a proof and a signed-out visitor can’t.</li>
<li><strong>Switch one album.</strong> Update the gallery’s storage mapping and generate fresh links. Monitor missing images, authorization errors and download times. If you switch back, reconcile any edits accepted at the destination first.</li></ol>
<p>Expand to more albums only after the test passes. Schedule removal of old copies separately, after the rollback window closes and you’ve checked retention requirements and backups.</p>
<div class="lab migration-lab">
<strong>Would you switch the test album now?</strong>
<p class="lab-context">All 800 files matched the original inventory. The photographer edited three of them while you were copying. The destination passed its access checks.</p>
<div role="group" aria-label="Choose a migration step" class="move-choices">
<button type="button" data-move="proceed" aria-pressed="false">Switch to the destination now</button>
<button type="button" data-move="sync" aria-pressed="false">Pause edits and sync the changes</button>
<button type="button" data-move="recopy" aria-pressed="false">Start the whole copy again</button>
</div>
<output id="move-answer" aria-live="polite"></output>
</div>
<details><summary>What if every file arrived but the old invitations fail?</summary><p>Check where the invitations point. A link signed for the old host and credentials can’t simply be redirected to a new provider. A durable gallery link can check the guest’s access and issue a fresh download URL for the active storage location.</p></details>`,

`<p>The studio wants to process a shoot on its own network, even when the internet connection goes down. <strong>RustFS</strong> is an Apache 2.0 licensed object store written in Rust. You can run it on the studio’s machines and reach it through the S3 API. The project <a href="https://rustfs.com/blog/announcing-rustfs-1-0-0-ga/">announced general availability</a> in September 2026.</p>
<p>Choose it when local control is worth the work of operating storage. With Amazon S3 or Cloudflare R2, the provider replaces failed disks and runs the service. With a self-hosted RustFS cluster, the studio needs people to monitor capacity, replace hardware, apply patches and prove that an independent backup can restore an album. A second copy on the same laptop won’t help if the laptop disappears.</p>
<h3>Try the gallery on RustFS</h3>
<p>Reuse <a href="#12-6">CheckProvider</a> from this chapter. Save it as <code>${sourcePath('CheckProvider')}</code> in the <a href="#3-4">Chapter 3 project</a>. The <a href="https://docs.rustfs.com/en/developer/sdk/java">RustFS Java guide</a> uses the same AWS SDK v2 client as both language examples. Use path-style addressing, the signing Region <code>us-east-1</code> and the API on port <code>9000</code>. Port <code>9001</code> serves the management console.</p>
<p>Use the <a href="#3-5">Chapter 3 RustFS setup</a> with <code>gallery-local.sh</code> in the project root. Run <code>${alternatives('bash gallery-local.sh CheckProvider','bash gallery-local.sh CheckProviderKt')}</code>. The script starts a fresh local server and uploads the same caption. This time your program checks its metadata before reading it.</p>
<details><summary>Show the Chapter 3 script</summary>
${snippet('Bash · gallery-local.sh', rustfsLocalScript)}
</details>
<p>Look for <code>Caption matches. Type: text/plain</code>. Your program checked the 21-byte length with <code>HeadObject</code> and used the returned ETag as an <code>If-Match</code> condition on <code>GetObject</code>. The script then stops the server and removes its temporary data.</p>
<h3>Before storing a real shoot</h3>
<ol><li><strong>Test permissions with a restricted identity.</strong> The published <a href="https://docs.rustfs.com/en/reference/s3-compatibility">compatibility matrix</a> excludes ACL authorization. Use policies. Verify that a gallery worker can read album 42 and is denied access to album 43. Use HTTPS beyond the local exercise.</li>
<li><strong>Test the operations your app depends on.</strong> A matching ETag only tests the success path. Try a deliberately stale <code>If-Match</code> and require a 412 response. Then interrupt a multipart upload and try to resume it.</li>
<li><strong>Pin and test a patched release.</strong> Read its release notes. For example, the <a href="https://github.com/rustfs/rustfs/releases/tag/1.1.0">1.1.0 notes</a> describe bulk-delete timeouts in a large cluster test. Inspect each key’s result and check which versions remain after a timeout before retrying.</li></ol>
<p>Start with regenerable previews. Before moving the studio’s originals, rehearse a <a href="#8-6">restore from a separate backup</a> and measure how long it takes to bring a whole album back.</p>`
]

function setupMigrationQuiz() {
  const answers = {
    proceed: 'Wait. The inventory predates three new edits. Switching now would show guests older photos.',
    recopy: 'The verified originals can stay in place. Copy the three changed revisions, verify them and check for other changes before switching.',
    sync: 'Correct. Reconcile those three revisions, verify the destination again and keep the source available for rollback.'
  }
  const choices = document.querySelectorAll('[data-move]')
  for (const choice of choices) choice.onclick = () => {
    for (const item of choices) item.setAttribute('aria-pressed',String(choice===item))
    document.querySelector('#move-answer').textContent = answers[choice.dataset.move]
  }
}
