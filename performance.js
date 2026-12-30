const performanceLessons = [
`<p>A photographer sends out the wedding gallery link. Fifty guests open it in the same second. Each page requests 20 thumbnails, so the first wave creates demand for <strong>1,000 image requests</strong>. Where might the gallery slow down?</p>
<dl><dt>Request rate</dt><dd>If every thumbnail comes from storage, the bucket sees 1,000 reads in that second. A browser cache or a content delivery network can absorb some of those reads.</dd>
<dt>Bandwidth</dt><dd>At 30 KB per thumbnail, those responses carry 30 MB of data. Delivering that in one second takes about 240 megabits per second before network overhead. These figures use decimal units.</dd>
<dt>Concurrency</dt><dd>At a steady 1,000 requests per second and an average of 100 milliseconds per request, about 100 requests are in progress at once. Multiply the rate by the average duration in seconds.</dd></dl>
<p>Keep the measurements at the same point in the system. The browser sees every thumbnail request. The bucket sees only the ones that reach it. Compare the average with the 95th percentile, the time within which 95% of requests finish, to see how much longer some guests wait.</p>
<p><a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html">S3 adjusts to rising traffic</a> gradually. On R2, distinguish reads of a popular image from <a href="https://developers.cloudflare.com/r2/platform/limits/">competing writes to one key</a>. A busy public album and a progress file rewritten by many workers pose different problems.</p>
${trafficLab}`,

`<p>The editor wants to check the content types of six uploaded files. One worker could send six requests in sequence. Two workers can each start a new request while the other waits for a response.</p>
<p>Use the <a href="#3-4">Chapter 3 project</a> and a private practice bucket. Save this as <code>${sourcePath('InspectBatch')}</code> and run <code>${runGallery('InspectBatch')}</code>. The program lists one page under <code>practice/42/</code> and reads metadata for up to six objects, two at a time. It leaves the objects unchanged.</p>
${s3Program('InspectBatch',
`var request = ListObjectsV2Request.builder()
    .bucket(bucket).prefix("practice/42/").maxKeys(6).build();
var pages = storage.listObjectsV2Paginator(request).iterator();
var items = pages.hasNext() ? pages.next().contents() : java.util.List.<S3Object>of();
if (items.isEmpty()) {
    System.out.println("No practice files found.");
}

var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
try {
    var jobs = items.stream().map(item ->
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            var info = storage.headObject(HeadObjectRequest.builder()
                .bucket(bucket).key(item.key()).build());
            System.out.println(item.key() + " " + info.contentType());
        }, pool)
    ).toList();

    java.util.concurrent.CompletableFuture.allOf(
        jobs.toArray(new java.util.concurrent.CompletableFuture<?>[0])
    ).join();
} finally {
    pool.shutdown();
}`,
`val request = ListObjectsV2Request.builder()
    .bucket(bucket).prefix("practice/42/").maxKeys(6).build()
val pages = storage.listObjectsV2Paginator(request).iterator()
val items = if (pages.hasNext()) pages.next().contents() else emptyList()
if (items.isEmpty()) {
    println("No practice files found.")
}

val pool = java.util.concurrent.Executors.newFixedThreadPool(2)
try {
    val jobs = items.map { item ->
        java.util.concurrent.CompletableFuture.runAsync({
            val info = storage.headObject(HeadObjectRequest.builder()
                .bucket(bucket).key(item.key()).build())
            println(item.key() + " " + info.contentType())
        }, pool)
    }
    java.util.concurrent.CompletableFuture.allOf(*jobs.toTypedArray()).join()
} finally {
    pool.shutdown()
}`)}
<p>You might see different output orders on different runs. Each worker prints when its request finishes. <code>allOf</code> waits for the entire group before the program closes the storage client.</p>
<p>The <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/paginators/ListObjectsV2Iterable.html">page size</a> limits each response. Reading just the first page bounds the total work in this exercise. For a large gallery, process one bounded batch at a time so the queue can’t grow to millions of tasks.</p>`,

`<p>Suppose the editor adds more workers, but each request now spends longer waiting to start. The workers may be competing for network connections.</p>
<p>A <strong>connection pool</strong> holds connections the client can reuse. Opening a new HTTPS connection takes time. In the example above, both workers share a single <code>S3Client</code>. The <a href="https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/singleton-service-clients.html">Java SDK clients are thread-safe</a>. Keep a client for each configuration your application needs and close it when that work is finished.</p>
<p>If the app streams originals, read and close each response promptly. A stream left open can tie up a connection. Check the <a href="https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/troubleshooting.html">SDK pool metrics</a>. If leased connections reach the maximum and stay there after traffic drops, inspect stream handling first. If connections return normally but requests still queue, compare the worker count, pool size and available bandwidth before changing any of them.</p>`,

`<p>When a guest returns to the album grid, the browser can reuse a fresh copy of the thumbnail. How long should it keep that copy? Start with two questions. Who can see this image, and can its bytes change at the same URL?</p>
<dl><dt>Public portfolio</dt><dd>Give each edit a new name, such as <code>portfolio/p84/thumb-e3.webp</code>. A long freshness period is reasonable when the studio is comfortable keeping this exact public image available for that long.</dd>
<dt>Private proofs</dt><dd>For sensitive photos, use <code>Cache-Control: no-store</code> and configure the delivery path to respect it. Keep authorization checks on every request.</dd></dl>
<p>Here’s how to set a one-day freshness period for a public preview. Place this block inside the client scope of the <a href="#3-4">Chapter 3 example</a>. It builds the request locally. It doesn’t upload the file or grant access.</p>
${jvmSnippet('Public preview request',
`var preview = PutObjectRequest.builder()
    .bucket(bucket).key("portfolio/p84/thumb-e3.webp")
    .contentType("image/webp")
    .cacheControl("public, max-age=86400")
    .build();`,
`val preview = PutObjectRequest.builder()
    .bucket(bucket).key("portfolio/p84/thumb-e3.webp")
    .contentType("image/webp")
    .cacheControl("public, max-age=86400")
    .build()`)}
<p>For the next edit, upload <code>thumb-e4.webp</code> and update the gallery’s reference. Existing caches can keep serving the previous URL until its copy expires. Check your <a href="https://developers.cloudflare.com/cache/concepts/cache-control/">cache rules</a> as well as the object headers.</p>`,

`<p>A content delivery network (CDN) can serve an image from a nearby cache. On a <strong>hit</strong>, that cache already has a usable copy. On a <strong>miss</strong>, it needs to fetch one from another cache or from the origin, the service holding the source object.</p>
<p>For a private gallery on Amazon S3, configure <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html">CloudFront origin access control</a> so CloudFront can read the private bucket. Control who can view the images separately with <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html">signed URLs or cookies</a>. If the origin sends <code>no-store</code>, check that the <a href="https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html">minimum cache lifetime</a> is zero.</p>
<p>For a public portfolio on R2, use a <a href="https://developers.cloudflare.com/r2/buckets/public-buckets/">custom domain</a> and check which file types Cloudflare caches. Keep private proofs in a separate private bucket. A <a href="https://developers.cloudflare.com/r2/api/workers/workers-api-usage/">Worker with an R2 binding</a> can verify the visitor’s access before reading a proof.</p>
<p>Test the privacy boundary with a harmless sample. Open it as an authorized guest, then try the same path without a signature, cookies or credentials in a fresh session. Confirm the second visitor can’t get the private image, even after the first request.</p>`,

`<p>Twenty workers receive a temporary error at once. If they all retry immediately, they create a second burst while the service is still busy. <strong>Backoff</strong> increases the delay between attempts. <strong>Jitter</strong> varies that delay so workers spread their retries over time.</p>
<p>Start with the <a href="https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/retry-strategy.html">SDK’s built-in retry strategy</a>. Set a total time budget for the operation. Wrapping a client that makes up to three attempts in a loop that calls it three times can turn one request into nine attempts.</p>
<dl><dt>503 or 429</dt><dd>If S3 reports <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance-guidelines.html">SlowDown</a> or R2 rate-limits a busy key, reduce concurrency and check which requests are competing. Record the number of retries.</dd>
<dt>403</dt><dd>Check the profile, access policy and signature. Repeating an unchanged request with insufficient permissions won’t fix it.</dd>
<dt>Uncertain upload</dt><dd>If a response was lost, the object may already exist. Check the expected key and verify its contents before resending. Use a <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html">conditional write</a> when creating a new key.</dd></dl>`,

`<p>Suppose the studio stores 50,000 thumbnail captions as separate 200-byte files. That’s only 10 MB of text, yet reading each object individually takes 50,000 GET requests before retries. Per-request overhead can dominate the transfer.</p>
<p>For the album grid, query captions and thumbnail keys from the <a href="#5-7">gallery database</a> one page at a time. Fetch only the images the visitor can see. Keep independently editable photos as separate objects. For a nightly export that always reads the entire collection, grouping captions into larger files can be worthwhile.</p>
<p><strong>Try it yourself.</strong> If each export file holds 500 captions, how many GET requests does the full export need? What happens when one caption changes?</p>
<details><summary>Check the tradeoff</summary><p>The export needs 100 GET requests if each file is read once. Editing one caption now requires replacing its group or generating a new export. That’s a reasonable cost for a nightly snapshot. In the live gallery, updating one database row is simpler.</p></details>`
]
