const applicationPatterns = [
`<p>Fifty wedding guests want to contribute photos. If every image passes through the gallery server, the server has to receive every byte and send it on to storage. A direct upload lets the server decide who may contribute while the browser sends the file straight to a private bucket.</p>
<ol><li>The guest selects an image. The gallery checks their invitation, album permissions and remaining quota.</li>
<li>The server reserves an upload ID, records a pending upload and signs a short-lived <code>PUT</code> for a fresh key under <code>incoming/</code>.</li>
<li>The browser sends the file bytes to the signed URL. A worker checks the stored file before the gallery makes a preview available.</li></ol>
<p>This server-side fragment uses the <code>signer</code> from <a href="#6-4">Chapter 6</a>. Use it in place of the download example, inside the signer’s scope. Assume the server has reserved this example key and has permission to write under <code>incoming/</code>. The read-only policy in Chapter 6 does not grant that permission. Import <code>PutObjectRequest</code> from the S3 model package and <code>PutObjectPresignRequest</code> from the presigner model package.</p>
${jvmSnippet('Authorize one upload',
`String bucket = System.getenv("GALLERY_BUCKET");
var put = PutObjectRequest.builder()
    .bucket(bucket).key("incoming/t7/u93/photo.jpg")
    .contentType("image/jpeg").ifNoneMatch("*").build();
var uploadRequest = PutObjectPresignRequest.builder()
    .signatureDuration(Duration.ofMinutes(5))
    .putObjectRequest(put).build();
var signed = signer.presignPutObject(uploadRequest);`,
`val bucket = requireNotNull(System.getenv("GALLERY_BUCKET"))
val put = PutObjectRequest.builder()
    .bucket(bucket).key("incoming/t7/u93/photo.jpg")
    .contentType("image/jpeg").ifNoneMatch("*").build()
val uploadRequest = PutObjectPresignRequest.builder()
    .signatureDuration(Duration.ofMinutes(5))
    .putObjectRequest(put).build()
val signed = signer.presignPutObject(uploadRequest)`)}
<p>Return <code>signed.url()</code> and the required request headers to the authorized browser. Match the signed values, including <code>Content-Type: image/jpeg</code> and <code>If-None-Match: *</code>. The browser supplies the host. Configure <a href="#6-5">CORS</a> for your origin, <code>PUT</code> and the headers the browser needs to send.</p>
<p>A <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html">presigned URL</a> can be reused before it expires. The condition guards the key while an object exists there. Allocate a different key for every upload, keep the signing credentials on the server and use the <a href="https://developers.cloudflare.com/r2/api/s3/presigned-urls/">R2 S3 API endpoint</a> for R2 uploads.</p>`,

`<p>The original wedding photo is 12 MB. One album page shows 24 photos. Serving every original would send 288 MB before the guest opens a single image. Twenty-four 40 KB thumbnails total about 960 KB.</p>
<dl><dt>Album grid</dt><dd>Generate a small preview for each approved image. Load the visible previews first. Keep width and height in the database so the page can reserve space as each image arrives.</dd>
<dt>Photo viewer</dt><dd>Fetch a larger rendition when the guest opens a photo. Give each edit a fresh key such as <code>previews/t7/p84/e3/1600.webp</code>. Keep the full-resolution original private.</dd>
<dt>Wedding video</dt><dd>A short MP4 can use <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RangeGETs.html">range requests</a> for seeking. For longer videos on varying connections, consider encoding several bitrates and letting the player switch between segments.</dd></dl>
<p>Choose the number of sizes from measurements. If almost everyone uses the smallest and largest previews, a third size adds processing and storage costs for little benefit. Test the first visible page on a slow connection.</p>`,

`<p>A guest uploads a file named <code>sunset.jpg</code>. The browser says it’s a JPEG. Who checked the bytes? A signed request can constrain the declared content type, but the client supplies that declaration.</p>
<p>Track each upload through three states.</p>
<ol><li><strong>Pending.</strong> Keep new files private. Store the uploader, studio, album and assigned key in the database. Ignore the submitted filename when choosing a storage location.</li>
<li><strong>Checking.</strong> Verify the size and actual format. Decode images in an isolated worker with limits on dimensions, memory and processing time. Use malware scanning where appropriate. Generate a clean preview without embedded GPS coordinates.</li>
<li><strong>Approved or rejected.</strong> Publish only reviewed outputs. On failure, record a useful reason for the uploader and expire rejected files according to the studio’s retention policy.</li></ol>
<p>Make approval specific to the bytes you checked. If the original changes, process the new revision before serving it. The <a href="https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html">OWASP file upload guide</a> explains how these checks work together.</p>`,

`<p>The photographer also wants a public portfolio. Its pages and images already exist when a visitor arrives, so a build can produce an <code>index.html</code> file, stylesheets and selected previews. Keep the portfolio separate from the private wedding gallery.</p>
<p>For Amazon S3, place the generated files in a private bucket. Point CloudFront at the regular S3 bucket origin, grant the distribution read access through <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html">origin access control</a> and set <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DefaultRootObject.html">index.html as the default root object</a>. The dedicated <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/WebsiteEndpoints.html">S3 website endpoint</a> supports HTTP only and uses a different access model.</p>
<p>For R2, a <a href="https://developers.cloudflare.com/r2/api/workers/workers-api-usage/">Worker with a bucket binding</a> can map <code>/</code> to <code>index.html</code> while keeping the bucket private. Define how nested paths and missing pages behave.</p>
<p>Upload new assets under versioned names first. Publish the HTML that references them last. Leave older assets available long enough for visitors with cached HTML, and keep the previous HTML for rollback.</p>`,

`<p>The couple wants to share the wedding with relatives for one week. A week-long link to the original ZIP would be convenient, but a forwarded link could give someone else access for the entire week.</p>
<p>Separate the <strong>invitation lifetime</strong> from the <strong>download lifetime</strong>. Let the gallery track who was invited and when the invitation expires. Each time a guest asks for a photo, check their session, the invitation and the photo’s membership in the album. Only then issue a short-lived download link, capped at the invitation’s remaining lifetime.</p>
<p>For a single download, the <a href="#6-4">presigned GET example</a> is a good starting point. For an album with many private assets, <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html">CloudFront signed cookies</a> can cover a restricted set of paths.</p>
<details><summary>What happens if the host revokes an invitation?</summary><p>The gallery can stop issuing links immediately. A previously issued URL can still work until its own expiry. If the studio needs a fresh authorization check on every request, serve the bytes through a service that checks the session each time. The recipient can still keep any downloaded files.</p></details>`,

`<p>A guest finishes uploading while the photographer is offline. The storage service sends a notification to a queue. A worker reads the message, validates the upload and prepares a preview. The gallery can show “Processing” while that work runs.</p>
<p><a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html">S3 notifications</a> can arrive more than once, and <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-content-structure.html">their order can differ</a> from the original writes. <a href="https://developers.cloudflare.com/r2/buckets/event-notifications/">R2 notifications</a> can feed Cloudflare Queues. Limit the upload trigger to <code>incoming/</code> and write the outputs under <code>previews/</code> to avoid a loop.</p>
<h3>Handle a late edit</h3>
<p>For this local exercise, the gallery assigns increasing revision numbers to one photo. These numbers come from the app. Storage version IDs are opaque and can’t be sorted this way. Save <code>${sourcePath('PreviewQueue')}</code> in the <a href="#3-4">Gradle project</a> and run <code>${runGallery('PreviewQueue')}</code>. No cloud credentials are needed.</p>
${jvmSnippet('PreviewQueue',
`import java.util.List;

public class PreviewQueue {
    public static void main(String[] args) {
        int current = 0;
        for (int revision : List.of(3, 3, 2, 4, 3)) {
            if (revision <= current) {
                System.out.println("Skip edit " + revision);
                continue;
            }

            String key = "previews/t7/p84/e" + revision + "/480.webp";
            System.out.println("Prepare " + key);
            current = revision;
        }
        System.out.println("Current edit: " + current);
    }
}`,
`fun main() {
    var current = 0
    for (revision in listOf(3, 3, 2, 4, 3)) {
        if (revision <= current) {
            println("Skip edit " + revision)
            continue
        }

        val key = "previews/t7/p84/e" + revision + "/480.webp"
        println("Prepare " + key)
        current = revision
    }
    println("Current edit: " + current)
}`)}
<div class="lab queue-lab">
<div class="lab-heading"><strong>Replay the five messages</strong><button class="lab-reset" type="button" id="queue-reset">Reset</button></div>
<p class="lab-context">The queue receives edits 3, 3, 2, 4 and 3 in that order. Predict whether the worker will prepare a preview or skip the message.</p>
<ol id="queue-log" aria-live="polite"></ol>
<output class="lab-note" id="queue-note" aria-live="polite"></output>
<button type="button" id="queue-next" class="lab-action">Process edit 3</button>
</div>
<p>The program plans previews for edits 3 and 4. A late copy of edit 3 can’t replace edit 4. Change the first number to 5 and predict which previews remain.</p>
<details><summary>Check your answer</summary><p>Only edit 5 gets a preview. This policy suits a gallery that needs only the latest rendition. If every revision must be archived, track each revision separately.</p></details>
<p>Real workers can run concurrently or restart. Store progress per studio and photo in a database. After writing and verifying a preview, update the current revision only if the stored revision is older. Make that comparison and update one atomic database operation. Acknowledge the message after recording the outcome.</p>`,

`<p>The photographer imports the same original twice under different filenames. Chapter 5 gave each photo an application ID. Can we keep both photo records while storing one copy of the bytes?</p>
<p>With <strong>content-addressable storage</strong>, a worker computes a digest of the complete file using a standard library. The digest becomes part of a stable object key, such as <code>tenants/t7/blobs/sha256/&lt;digest&gt;</code>. Both photo records can point to that key. Editing a caption leaves the stored bytes untouched. Changing even the embedded metadata produces a different input for the digest.</p>
<p>Calculate the digest from the received bytes on a trusted worker. A storage <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_Object.html">ETag</a> varies with upload and encryption details. Use a <a href="#7-5">conditional write</a> to avoid replacing an existing blob, and verify an existing copy before linking it.</p>
<p>Keep deduplication within each studio. When one photo is removed, check all remaining references, pending imports and retention requirements before reclaiming storage. For a small studio with few duplicates, separate objects may be easier to manage.</p>`,

`<p>An upload succeeds, then the gallery crashes before saving the database row. The original exists, but nobody can find it. A different failure can leave a row pointing to a file that never arrived.</p>
<p>Give every upload a durable ID before issuing its link. Use that ID to reconnect the storage operation with the gallery’s records.</p>
<dl><dt>Reserve</dt><dd>Create a pending row for <code>u93</code> with the authorized studio and intended object key. If the client retries the same request, look up the existing reservation.</dd>
<dt>Verify</dt><dd>When the upload completes, inspect the assigned object and validate the content. Record the verified revision and preview task together in a database transaction.</dd>
<dt>Publish</dt><dd>Show the photo after its preview is ready. Periodically check old pending rows. Finish recoverable jobs or expire abandoned reservations.</dd></dl>
<p>When a database change also needs to send a queue message, a <a href="https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html">transactional outbox</a> can store that message alongside the change. A separate process delivers it later. The worker still needs to tolerate duplicates. See the <a href="#5-7">album membership example</a> for the database side.</p>
<h3>Keeping a preview index in SlateDB</h3>
<p>Which preview should the gallery show for photo <code>p84</code>? <a href="https://slatedb.io/">SlateDB</a> is an embedded key-value database. It runs inside your application and can store its database files in object storage such as S3 or R2. The gallery can use it to look up the latest approved preview in two steps.</p>
<ol><li><strong>Look up the pointer.</strong> Read the key <code>studio/t7/photo/p84/current</code> from SlateDB. Its value is the object key <code>previews/t7/p84/e3/480.webp</code>.</li>
<li><strong>Fetch the image.</strong> After checking the guest’s access, use that object key with <code>GetObject</code> or issue a short-lived download link. The image stays in the gallery bucket.</li></ol>
<p>SlateDB groups records into <a href="https://slatedb.io/docs/design/overview/">database files</a>. Listing the bucket won’t give you a row per photo. Give the database its own prefix outside the gallery’s preview cleanup rules. Route updates through <a href="https://slatedb.io/docs/get-started/introduction/">one active writer per database</a>. Separate <a href="https://slatedb.io/docs/design/readers/">readers</a> can serve lookups.</p>
<details><summary>Try the lookup in ${alternatives('Java', 'Kotlin')}</summary>
<p>The <a href="https://slatedb.io/docs/get-started/quickstart/">official Java binding</a> requires JDK 22 or newer. Use a separate project for this optional example so Chapter 3 can stay on JDK 17. Start with the quick start’s in-memory store and open <code>db</code>. Inside that scope, use this fragment to save and read a sample pointer. It needs no bucket or credentials.</p>
${jvmSnippet('SlateDB preview index',
`var utf8 = java.nio.charset.StandardCharsets.UTF_8;
var seconds = java.util.concurrent.TimeUnit.SECONDS;
byte[] photo = "studio/t7/photo/p84/current".getBytes(utf8);
byte[] preview = "previews/t7/p84/e3/480.webp".getBytes(utf8);

db.put(photo, preview).get(30, seconds);
byte[] found = db.get(photo).get(30, seconds);
if (found == null) {
    throw new IllegalStateException("Preview missing");
}
System.out.println(new String(found, utf8));`,
`val seconds = java.util.concurrent.TimeUnit.SECONDS
val photo = "studio/t7/photo/p84/current".encodeToByteArray()
val preview = "previews/t7/p84/e3/480.webp".encodeToByteArray()

db.put(photo, preview).get(30, seconds)
val found = db.get(photo).get(30, seconds)
    ?: error("Preview missing")
println(found.decodeToString())`)}
<p>Expect <code>previews/t7/p84/e3/480.webp</code>. Keep the quick start’s shutdown and close steps. The <a href="https://slatedb.io/docs/tutorials/s3/">SlateDB S3 tutorial</a> shows how the database uses a bucket for persistence.</p></details>
<p>Uploading the preview and updating the pointer are still two separate writes. Verify the image first, then advance the pointer only if the edit is newer. If the worker crashes between steps, the previous preview remains visible and the worker can retry.</p>`,

lakeLesson
]

function setupPreviewDemo() {
  const events = [3, 3, 2, 4, 3]
  const step = document.querySelector('#queue-next')
  const history = document.querySelector('#queue-log')
  const note = document.querySelector('#queue-note')
  let index = 0
  let current = 0
  function reset() {
    current = 0
    index = 0
    history.replaceChildren()
    step.disabled = false
    step.textContent = 'Process edit 3'
    note.textContent = 'No preview yet. The first message is for edit 3.'
  }
  step.onclick = () => {
    if (index >= events.length) return
    const edit = events[index++]
    const row = document.createElement('li')
    if (edit > current) {
      current = edit
      row.textContent = 'Prepare the preview for edit ' + edit + '.'
    } else {
      row.textContent = 'Skip edit ' + edit + (edit === current ? '. Its preview is already current.' : '. A newer preview exists.')
    }
    history.append(row)
    const done = index === events.length
    note.textContent = 'Current edit ' + current + ' · ' + index + ' of ' + events.length + ' messages processed'
    step.textContent = done ? 'Queue empty' : 'Process edit ' + events[index]
    step.disabled = done
    if (done) document.querySelector('#queue-reset').focus()
  }
  document.querySelector('#queue-reset').onclick = reset
  reset()
}
