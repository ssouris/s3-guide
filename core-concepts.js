const coreConcepts = [
`<p>Our gallery now has a second album. Should we create a second bucket?</p>
<p>For this gallery, one <strong>general purpose bucket</strong> will do. Both albums belong in the same AWS Region, and the same app manages access to them. We’ll use the bucket <code>gallery-media</code> from Chapter 1 and give each album its own set of keys.</p>
<dl><dt>Album 42</dt><dd><code>albums/42/sunset.jpg</code></dd>
<dt>Album 77</dt><dd><code>albums/77/sunset.jpg</code></dd></dl>
<p>A bucket is a good place to make decisions that apply to many objects. For instance, you can turn on versioning for the bucket to retain earlier versions of photos. You can also set a bucket policy to control which requests S3 allows.</p>
<p>Now imagine you want a test gallery where developers can delete every photo after a test run. A separate test bucket makes it easier to give the test app permission to delete its own photos while keeping production photos out of reach.</p>`,

`<p>The original sunset photo is 4 MB. A thumbnail of it is only 30 KB. Although they show the same scene, the gallery stores them as two <strong>objects</strong>. Each has its own bytes, metadata, and key.</p>
<dl><dt>Original</dt><dd><code>albums/42/sunset.jpg</code></dd>
<dt>Thumbnail</dt><dd><code>thumbnails/42/sunset.jpg</code></dd></dl>
<p>What happens if the photographer uploads a corrected sunset under the original key? A successful <code>PutObject</code> makes the corrected photo the one you get by default. The thumbnail has a different key, so it still shows the old colors until the gallery replaces it too.</p>
<p>With <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html">S3 Versioning</a> enabled, S3 assigns the new upload a <strong>version ID</strong> and keeps the previous version. The bucket and key tell S3 which photo you want. Adding the previous version ID tells it which edit to retrieve.</p>
<p>If two different photos happen to share the filename <code>sunset.jpg</code>, give each a unique key. For uploads that should only create new objects, S3 also supports a <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html">conditional write</a> with <code>If-None-Match: *</code>. S3 rejects the write if a current object already occupies that key.</p>`,

`<p>A visitor opens album 42 and sees a picture from album 420. The listing code asks for keys starting with <code>albums/42</code>. Can you spot the mistake?</p>
<p>A <strong>key</strong> is the full, case-sensitive name of an object. A <strong>prefix</strong> is any sequence of characters at the start of that name. S3 compares the characters literally. Both <code>albums/42/</code> and <code>albums/420/</code> begin with <code>albums/42</code>.</p>
<p><strong>Try it yourself.</strong> Add a slash after 42. Then clear the field to see every key in the sample bucket, or type <code>thumbnails/</code> to find the small image.</p>
<div class="prefix-demo">
<label for="prefix">ListObjectsV2 prefix</label>
<div class="prefix-row"><input id="prefix" value="albums/42" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="All keys"><button id="reset-prefix" type="button">Reset</button></div>
<output for="prefix" id="matches" aria-live="polite"></output>
<ul id="sample-keys"></ul>
</div>
<p>The slash in <code>albums/42/</code> rules out album 420. Both photos in album 42 still match. One of them has a longer key, <code>albums/42/edits/sunset.jpg</code>. To browse one level at a time, pass <code>/</code> as the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-prefixes.html">delimiter</a>. S3 groups the edits under <code>CommonPrefixes</code> and returns the photo at the current level separately.</p>
<p>Filtering a list only changes what appears in that response. The gallery must still check that the visitor can view the requested album before it serves a photo.</p>`,

`<p>The gallery needs to know how to display the sunset, how wide it is, and whether an editor has approved it. Where should those facts live?</p>
<dl><dt>Content type</dt><dd>Set <code>Content-Type: image/jpeg</code> when you upload the photo. This standard metadata tells a browser how to interpret the bytes.</dd>
<dt>Image width</dt><dd>The app can measure the photo and send <code>x-amz-meta-width: 4032</code> as user-defined metadata. S3 stores the value the app supplies.</dd>
<dt>Review status</dt><dd>An S3 object tag such as <code>review=pending</code> can change to <code>review=approved</code> without rewriting the image.</dd></dl>
<p>Use <code>HeadObject</code> to read the content type and width without downloading the JPEG. To change <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingMetadata.html">user-defined metadata</a> on an existing S3 photo, copy the object with the replacement metadata.</p>
<p>Tags have their own API. <code>GetObjectTagging</code> reads the tags, and <code>PutObjectTagging</code> replaces the <em>entire</em> <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-tagging.html">tag set</a>. If the photo already has a <code>license=editorial</code> tag, include it when you save the new review status.</p>
<p>For a gallery that also runs on Cloudflare R2, keep the review queue in the gallery database. That makes it easy to find all pending photos, and R2’s <a href="https://developers.cloudflare.com/r2/api/s3/api/">S3 API</a> doesn’t support those object-tagging operations.</p>`,

`<p>The <strong>Region</strong> tells you where AWS stores the bucket’s data. The <strong>endpoint</strong> is the network address your client contacts to make a request. If the gallery’s image processor runs in Frankfurt, choosing the same Region for the bucket can reduce the time it takes to fetch each original.</p>
<p>Here’s how an S3 client might address the sunset photo in the Europe (Frankfurt) Region.</p>
<p><code>https://gallery-media.s3.eu-central-1.amazonaws.com/albums/42/sunset.jpg</code></p>
<dl><dt>Bucket name</dt><dd><code>gallery-media</code> at the start of the hostname identifies our example bucket.</dd>
<dt>Regional endpoint</dt><dd><code>s3.eu-central-1.amazonaws.com</code> directs the request to S3 in Frankfurt.</dd>
<dt>Object key</dt><dd><code>albums/42/sunset.jpg</code> follows the first slash after the hostname.</dd></dl>
<p>This <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/VirtualHosting.html">URL format</a> identifies a photo. Opening it in a browser still requires permission if the photo is private.</p>
<p>For a default R2 bucket, configure the S3 client with <code>https://&lt;ACCOUNT_ID&gt;.r2.cloudflarestorage.com</code> and the region value <code>auto</code>. Cloudflare handles <a href="https://developers.cloudflare.com/r2/reference/data-location/">data location</a> separately when you create the bucket. A location hint expresses a preference and doesn’t guarantee placement.</p>`,

`<p>The photographer uploads a corrected sunset and immediately refreshes the album. Should the gallery wait a few seconds before asking S3 for the new picture?</p>
<p>No. Once S3 confirms the upload, a direct read of that key returns the new photo, assuming nobody writes to it again. A new listing also reflects the change. This is <strong>strong read-after-write consistency</strong>. If a read overlaps the upload, the reader gets either the complete old photo or the complete new one.</p>
<p>That <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel">S3 guarantee</a> applies to one key at a time. Here’s why the gallery might briefly show two different sunsets.</p>
<ol><li>The original upload finishes. A reader opening the full photo sees the corrected colors.</li>
<li>The thumbnail generator is still running. The album grid shows the previous thumbnail.</li>
<li>The thumbnail upload finishes. A fresh read from storage now shows the corrected thumbnail too.</li></ol>
<p>If the two images must appear together, upload both under fresh keys and then update the gallery’s database record with both keys in one transaction. Readers can keep using the previous pair until the new pair is ready.</p>
<p><strong>Still seeing the old image?</strong> Check where the response came from. A browser or content delivery network can reuse a cached copy without asking storage. <a href="https://developers.cloudflare.com/r2/reference/consistency/">R2 also provides strong consistency</a> for direct reads, and the same caching distinction applies.</p>`,

`<p>A visitor can’t open the wedding album. Has the gallery lost the photos? A failed request alone can’t answer that question.</p>
<dl><dt>Durability</dt><dd>How likely is the stored photo to survive over time? If a disk fails and the service preserves the photo using redundant copies, the photo has survived.</dd>
<dt>Availability</dt><dd>Can the service return the photo when asked? A temporary outage can interrupt access even when every byte is intact.</dd></dl>
<p>For <a href="https://aws.amazon.com/s3/storage-classes/">S3 Standard</a>, AWS publishes annual design targets of 99.999999999% durability and 99.99% availability. The first figure describes how well S3 preserves objects over time. The second describes how often the service is available.</p>
<p>Neither number tells you whether you can undo a mistake. If an editor replaces the only full-resolution copy with a thumbnail, the storage service can faithfully preserve the wrong image.</p>
<p><strong>Try it yourself.</strong> The editor discovers the mistake a day later. S3 Versioning was enabled before the upload. What would you look for, and how would you restore the original?</p>
<details><summary>See a recovery plan</summary><p><a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/RestoringPreviousVersions.html">List versions</a> of <code>albums/42/sunset.jpg</code> and find the one just before the overwrite. Retrieve it by version ID and verify its dimensions. If it’s the original, copy that version back to the same key to make it current. Regenerate the thumbnail from the restored photo.</p><p>If the old version has already expired, you’ll need a separate copy. For irreplaceable originals, keep an independent backup and practice restoring a photo before you need to.</p></details>`
]

function setupPrefixDemo() {
  const keys = ['albums/42/edits/sunset.jpg', 'albums/42/sunset.jpg', 'albums/420/beach.jpg', 'albums/77/sunset.jpg', 'thumbnails/42/sunset.jpg']
  const field = document.querySelector('#prefix')
  const list = document.querySelector('#sample-keys')
  const count = document.querySelector('#matches')
  function showMatches() {
    const matches = keys.filter(key => key.startsWith(field.value))
    count.textContent = matches.length + ' of ' + keys.length + ' keys match'
    list.replaceChildren()
    for (const key of matches) {
      const row = document.createElement('li')
      const prefix = document.createElement('mark')
      prefix.textContent = field.value
      row.append(prefix, key.slice(field.value.length))
      list.append(row)
    }
  }
  field.addEventListener('input', showMatches)
  document.querySelector('#reset-prefix').onclick = () => {
    field.value = field.defaultValue
    showMatches()
    field.focus()
  }
  showMatches()
}
