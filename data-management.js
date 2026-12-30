const dataManagement = [
`<p>A photographer delivers the sunset photo to a client. A week later, an editor uploads a smaller copy under the original key. The gallery still works, but the client can no longer download a print-quality image. Can we recover the original?</p>
<p>With <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html">S3 Versioning</a> enabled before that overwrite, both uploads can survive under the same key. The newest version is <strong>current</strong>. The earlier one is <strong>noncurrent</strong> and has its own version ID. S3 charges for each full version. Three 20 MB edits occupy about 60 MB.</p>
<p>A regular delete in a versioning-enabled bucket adds a <strong>delete marker</strong>. A request for the current photo then reports it missing, even though its earlier versions may still exist.</p>
<h3>Inspect the history of one key</h3>
<p>Use an existing versioned S3 test bucket and an AWS profile allowed to <a href="https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectVersions.html">list bucket versions</a> with <code>s3:ListBucketVersions</code>. Chapter 3 used an unversioned practice bucket. You can read along without changing its settings.</p>
<p>Use the <a href="#3-3">S3 profile and Region settings</a> for your test bucket and set <code>GALLERY_KEY</code> to the exact key you want to inspect. Save this read-only program as <code>${sourcePath('PhotoHistory')}</code> in the <a href="#3-4">Gradle project</a>. Run <code>${runGallery('PhotoHistory')}</code>.</p>
${s3Program('PhotoHistory',
`if (endpoint != null && !endpoint.isBlank()) {
    throw new IllegalArgumentException("Use the Amazon S3 profile");
}
String key = System.getenv("GALLERY_KEY");
if (key == null || key.isBlank()) {
    throw new IllegalArgumentException("Set GALLERY_KEY");
}
var request = ListObjectVersionsRequest.builder()
    .bucket(bucket).prefix(key).build();
int found = 0;
for (var page : storage.listObjectVersionsPaginator(request)) {
    for (var v : page.versions()) {
        if (!key.equals(v.key())) continue;
        System.out.println("Photo " + v.versionId() + " "
            + v.lastModified() + " current=" + v.isLatest());
        found++;
    }
    for (var m : page.deleteMarkers()) {
        if (!key.equals(m.key())) continue;
        System.out.println("Delete marker " + m.versionId() + " "
            + m.lastModified() + " current=" + m.isLatest());
        found++;
    }
}
if (found == 0) System.out.println("No history for this key");`,
`require(endpoint.isNullOrBlank()) { "Use the Amazon S3 profile" }
val key = System.getenv("GALLERY_KEY")
require(!key.isNullOrBlank()) { "Set GALLERY_KEY" }
val request = ListObjectVersionsRequest.builder()
    .bucket(bucket).prefix(key).build()
var found = 0
for (page in storage.listObjectVersionsPaginator(request)) {
    for (v in page.versions()) {
        if (key != v.key()) continue
        println("Photo " + v.versionId() + " "
            + v.lastModified() + " current=" + v.isLatest())
        found++
    }
    for (m in page.deleteMarkers()) {
        if (key != m.key()) continue
        println("Delete marker " + m.versionId() + " "
            + m.lastModified() + " current=" + m.isLatest())
        found++
    }
}
if (found == 0) println("No history for this key")`)}
<p>The API filters by prefix, so the program checks exact matches too. Look for <code>current=true</code> to find the latest entry. Photos and delete markers appear in separate groups, so the last printed line may be older.</p>
<p><strong>Using R2?</strong> Its <a href="https://developers.cloudflare.com/r2/api/s3/api/">S3 API</a> lacks the bucket versioning controls. Give each edit a fresh key such as <code>tenants/t7/photos/p84/edits/e3.jpg</code> and keep the current edit ID in the database.</p>`,

`<p>Clients need the original for years, but the ZIP files they download are easy to rebuild. A <strong>lifecycle rule</strong> can expire those temporary exports automatically. The key design from Chapter 5 gives the rule a precise boundary.</p>
<p>Here’s an Amazon S3 example for a disposable test bucket. The rule starts disabled so you can review which keys it would affect.</p>
${snippet('JSON · S3 lifecycle example', `{
  "Rules": [
    {
      "ID": "Expire practice exports after seven days",
      "Status": "Disabled",
      "Filter": { "Prefix": "practice/42/exports/" },
      "Expiration": { "Days": 7 }
    }
  ]
}`)}
<p>Before enabling any expiration rule, list the matching keys and review their ages. S3 applies rules to existing objects too. In an unversioned bucket, eligible files enter a queue for permanent deletion. In a versioning-enabled bucket, expiration of the current file generally adds a delete marker. Older versions cost money until they’re removed under a separate policy.</p>
<p>Abandoned uploads need a different action. Use <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html">AbortIncompleteMultipartUpload</a> with a window long enough for interrupted transfers to resume. That action removes unfinished parts after the chosen number of days. It leaves completed exports alone.</p>
<details><summary>Which ZIP would the rule expire?</summary><p>Suppose both files are ten days old. If enabled, the expiration rule matches <code>practice/42/exports/wedding.zip</code>. It skips <code>practice/42/exports-final/wedding.zip</code> because the character after <code>exports</code> must be a slash.</p></details>
<p>Both <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-expire-general-considerations.html">S3 expiration</a> and <a href="https://developers.cloudflare.com/r2/buckets/object-lifecycles/">R2 lifecycle processing</a> can take time. If a client’s access must end at noon, enforce that deadline in the gallery’s authorization checks and limit the lifetime of download links.</p>`,

`<p>A storage class affects the cost of keeping a file and how quickly you can get it back. Start with a question for the photographer. If a client asks for a full-resolution copy today, how long can they wait?</p>
<dl><dt>Live gallery</dt><dd>Thumbnails appear on every page. Start with S3 Standard or R2 Standard for these frequent reads.</dd>
<dt>Older originals</dt><dd>Consider S3 Standard-IA or R2 Infrequent Access when downloads are rare but need to start immediately. Both charge for retrieval and have a 30-day minimum storage duration for billing.</dd>
<dt>Long-term archive</dt><dd>S3 Glacier Flexible Retrieval and Deep Archive require a restore before you can download the bytes. A restore can take hours. S3 Glacier Instant Retrieval supports immediate reads.</dd></dl>
<p>Suppose the studio keeps a 2 GB export for just seven days. Moving it to Infrequent Access can leave you paying for 30 days of storage plus retrieval charges. Compare the expected lifetime and downloads using the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html">S3 storage classes</a> and <a href="https://developers.cloudflare.com/r2/buckets/storage-classes/">R2 storage classes</a>.</p>`,

`<p>The studio wants another copy of every original in a second location. With <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication.html">S3 Replication</a>, a rule can copy matching uploads to another bucket in the same AWS Region or a different one. Both buckets need versioning, and S3 needs permission to read the source and write the destination.</p>
<p>Replication happens asynchronously. A successful upload in Frankfurt tells the gallery that the source has the photo. The destination might still be waiting for it. Check replication status before relying on that copy.</p>
<p>Live replication handles new matching writes. To include last year’s wedding photos, plan a separate job such as S3 Batch Replication. Also review <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-what-is-isnot-replicated.html">how delete markers propagate</a>. A bad edit can replicate just as successfully as a good one.</p>
<p>R2’s <a href="https://developers.cloudflare.com/r2/api/s3/api/">S3 compatibility table</a> lists the S3 bucket replication controls as unsupported. For a second independent copy, a scheduled job can copy new revision keys, check their contents and record any failures for retry.</p>`,

`<p>The photographer needs to preserve exactly what the client approved. <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html">S3 Object Lock</a> protects a specific version in a versioning-enabled bucket. Keep the approved version ID in the delivery record. A newer upload can still become current under the same key.</p>
<dl><dt>Governance</dt><dd>Authorized users with bypass permission can explicitly bypass retention. This mode lets a team test its process.</dd>
<dt>Compliance</dt><dd>Until retention ends, even the account’s root user cannot delete that protected version or shorten the retention period.</dd>
<dt>Legal hold</dt><dd>Protection stays in place until an authorized user removes the hold. A separate retention period can still apply afterward.</dd></dl>
<p>Leave the practice bucket unchanged. Once enabled, <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock-managing.html">S3 Object Lock cannot be disabled</a> on that bucket. Cloudflare’s <a href="https://developers.cloudflare.com/r2/buckets/bucket-locks/">R2 bucket locks</a> can prevent overwrites and deletions for matching keys. Their rules can target a prefix, so a studio could protect approved deliveries separately from temporary exports.</p>`,

`<p>A restored bucket full of JPEGs is only part of a working gallery. Which photos belong to Summer? Which edit did the client approve? Back up the database records that connect each photo to its studio, albums and stored versions. Keep an independent copy of the originals under credentials the gallery can’t use to erase backups.</p>
<h3>Practice restoring a single photo</h3>
<ol><li>Pick a test photo. Record its key, known-good checksum, album membership and approved version or revision ID.</li>
<li>Recover that version into a private test location. Use a <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/RestoringPreviousVersions.html">previous S3 version</a>, an R2 revision key or an independent backup. Leave the live photo in place.</li>
<li>Compare the checksum, open the photo and regenerate its thumbnail. Use a test copy of the database to check that the correct studio can see it.</li>
<li>Record how old the recovered copy was and how long recovery took. If either result misses the studio’s goal, adjust the backup schedule or recovery process and repeat.</li></ol>
<details><summary>What if the original is intact but the album is empty?</summary><p>Check the album membership records first. Restore a database snapshot into an isolated environment and compare the affected rows with the live records. If only a membership is missing, restoring that link may be enough. Copying all the JPEGs again won’t rebuild it.</p></details>`
]
