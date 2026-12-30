// The complete program uses the same steps as the individual lessons.
const gallerySteps = [
[`String prefix = "practice/42/" + UUID.randomUUID() + "/";
System.out.println("Bucket: " + bucket);
System.out.println("Run prefix: " + prefix);`,
`val prefix = "practice/42/" + UUID.randomUUID() + "/"
println("Bucket: " + bucket)
println("Run prefix: " + prefix)`],

[String.raw`String draft = prefix + "draft/caption.txt";
String alt = prefix + "alt.txt";
String published = prefix + "published/caption.txt";

byte[] caption = "Sunset over the bay.\n".getBytes(UTF_8);
byte[] description = "Orange light reflecting on the water.\n".getBytes(UTF_8);

var upload = PutObjectRequest.builder()
    .bucket(bucket).contentType("text/plain")
    .metadata(Map.of("album-id", "42")).ifNoneMatch("*");

var saved = storage.putObject(upload.key(draft).build(),
    RequestBody.fromBytes(caption));
storage.putObject(upload.key(alt).build(),
    RequestBody.fromBytes(description));`,
String.raw`val draft = prefix + "draft/caption.txt"
val alt = prefix + "alt.txt"
val published = prefix + "published/caption.txt"

val caption = "Sunset over the bay.\n".encodeToByteArray()
val description = "Orange light reflecting on the water.\n".encodeToByteArray()

val upload = PutObjectRequest.builder()
    .bucket(bucket).contentType("text/plain")
    .metadata(mapOf("album-id" to "42")).ifNoneMatch("*")

val saved = storage.putObject(upload.key(draft).build(),
    RequestBody.fromBytes(caption))
storage.putObject(upload.key(alt).build(),
    RequestBody.fromBytes(description))`],

[`var getDraft = GetObjectRequest.builder()
    .bucket(bucket).key(draft).build();
byte[] downloaded = storage.getObjectAsBytes(getDraft).asByteArray();
if (!Arrays.equals(downloaded, caption)) {
    throw new IllegalStateException("Caption mismatch");
}
System.out.print(new String(downloaded, UTF_8));`,
`val getDraft = GetObjectRequest.builder()
    .bucket(bucket).key(draft).build()
val downloaded = storage.getObjectAsBytes(getDraft).asByteArray()
check(downloaded.contentEquals(caption)) { "Caption mismatch" }
print(downloaded.decodeToString())`],

[`var listing = ListObjectsV2Request.builder()
    .bucket(bucket).prefix(prefix).maxKeys(1).build();
for (var page : storage.listObjectsV2Paginator(listing)) {
    for (var item : page.contents()) {
        String name = item.key().substring(prefix.length());
        System.out.println(name + " " + item.size() + " bytes");
    }
}`,
`val listing = ListObjectsV2Request.builder()
    .bucket(bucket).prefix(prefix).maxKeys(1).build()
for (page in storage.listObjectsV2Paginator(listing)) {
    for (item in page.contents()) {
        val name = item.key().removePrefix(prefix)
        println(name + " " + item.size() + " bytes")
    }
}`],

[`storage.copyObject(CopyObjectRequest.builder()
    .sourceBucket(bucket).sourceKey(draft)
    .destinationBucket(bucket).destinationKey(published)
    .copySourceIfMatch(saved.eTag())
    .metadataDirective(MetadataDirective.COPY).build());

var getCopy = GetObjectRequest.builder()
    .bucket(bucket).key(published).build();
byte[] copy = storage.getObjectAsBytes(getCopy).asByteArray();
if (!Arrays.equals(copy, caption)) {
    throw new IllegalStateException("Copy mismatch. Keep the draft.");
}
System.out.println("Verified copy: " + published);`,
`storage.copyObject(CopyObjectRequest.builder()
    .sourceBucket(bucket).sourceKey(draft)
    .destinationBucket(bucket).destinationKey(published)
    .copySourceIfMatch(saved.eTag())
    .metadataDirective(MetadataDirective.COPY).build())

val getCopy = GetObjectRequest.builder()
    .bucket(bucket).key(published).build()
val copy = storage.getObjectAsBytes(getCopy).asByteArray()
check(copy.contentEquals(caption)) { "Copy mismatch. Keep the draft." }
println("Verified copy: " + published)`],

[`var created = new ArrayList<>(List.of(draft, alt, published));
var input = new Scanner(System.in);
System.out.println("Delete " + draft + " to finish the move? Type yes.");
if (input.hasNextLine() && input.nextLine().equals("yes")) {
    storage.deleteObject(DeleteObjectRequest.builder()
        .bucket(bucket).key(draft).build());
    created.remove(draft);
    System.out.println("Draft removed. The published copy remains.");
} else {
    System.out.println("Both copies remain.");
}`,
`val created = mutableListOf(draft, alt, published)
println("Delete " + draft + " to finish the move? Type yes.")
if (readlnOrNull() == "yes") {
    storage.deleteObject(DeleteObjectRequest.builder()
        .bucket(bucket).key(draft).build())
    created.remove(draft)
    println("Draft removed. The published copy remains.")
} else {
    println("Both copies remain.")
}`],

[`var info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(published).build());
System.out.println(info.contentLength() + " " + info.contentType());
System.out.println("Album: " + info.metadata().get("album-id"));`,
`val info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(published).build())
println(info.contentLength().toString() + " " + info.contentType())
println("Album: " + info.metadata()["album-id"])`],

[`System.out.println("Practice objects left in " + bucket);
created.forEach(System.out::println);
System.out.println("Delete the listed practice objects? Type yes.");
if (input.hasNextLine() && input.nextLine().equals("yes")) {
    for (String key : created) {
        storage.deleteObject(DeleteObjectRequest.builder()
            .bucket(bucket).key(key).build());
    }
    System.out.println("Practice objects removed.");
}`,
`println("Practice objects left in " + bucket)
created.forEach { println(it) }
println("Delete the listed practice objects? Type yes.")
if (readlnOrNull() == "yes") {
    for (key in created) {
        storage.deleteObject(DeleteObjectRequest.builder()
            .bucket(bucket).key(key).build())
    }
    println("Practice objects removed.")
}`]
]

function publishingExample() {
  const assemble = i => gallerySteps.map(step => step[i]).join('\n\n')
  return s3Program('PublishCaption', assemble(0), assemble(1), true)
}

const basicOperations = [
`<p>The photographer has approved the caption from Chapter 3. Let’s publish it without losing the draft. We’ll upload the caption and a short image description, find them in the bucket, then move the caption to its published location.</p>
<p>Use one private, unversioned practice bucket. The word <code>published</code> in a key describes the gallery’s workflow. It won’t give anyone public access.</p>
<dl><dt>Amazon S3</dt><dd>In the <a href="https://console.aws.amazon.com/s3/">S3 console</a>, open <strong>General purpose buckets</strong> and choose <strong>Create bucket</strong>. Select a Region, enter an available name and keep Block Public Access enabled. See <a href="#3-1">the S3 setup steps</a> for the remaining settings.</dd>
<dt>Cloudflare R2</dt><dd>In R2 Overview, choose <strong>Create bucket</strong>. Use Standard storage and automatic placement. Create a <a href="#3-2">bucket-scoped token</a> with Object Read &amp; Write access. This token works with the objects inside the bucket. Creating a bucket requires <a href="https://developers.cloudflare.com/r2/api/tokens/">separate permissions</a>.</dd></dl>
<p>If you kept your practice bucket, reuse it. If you finished Chapter 3’s cleanup, recreate the bucket or credentials you removed. Follow the <a href="#3-3">CLI setup</a> through the access check and set up the <a href="#3-4">Gradle project</a> in that terminal. You’ll need permission to list the practice prefix and read, write and delete its objects.</p>
<h3>Build the program</h3>
<p>The blocks below run in order inside the client’s scope. The <a href="#4-7">last lesson</a> has the complete program with imports and client setup. Save that version as <code>${sourcePath('PublishCaption')}</code> in the Chapter 3 project and run <code>${runGallery('PublishCaption')}</code> from its root.</p>
<p>Each run prints a unique prefix under <code>practice/42/</code> so you can find its files if you stop halfway through.</p>
${jvmSnippet('create a run prefix', ...gallerySteps[0])}
<p>Bucket creation is a setup task. The gallery can reuse this client and existing bucket for every new photo.</p>`,

`<p>One photo needs two pieces of text. The caption tells the story. The alternative text describes what’s in the image. Giving each its own key lets an editor change one without touching the other.</p>
${jvmSnippet('upload two text objects', ...gallerySteps[1])}
<p>Each <a href="https://sdk.amazonaws.com/java/api/latest/software/amazon/awssdk/services/s3/model/PutObjectRequest.Builder.html">PutObject</a> call sends the bytes, a content type and a small piece of user-defined metadata. The program encodes each string as UTF-8 bytes. The two requests share the same settings, and each call to <code>build()</code> captures the key for that upload.</p>
<p><code>ifNoneMatch("*")</code> asks the service to create the object only if that key is free. If you rerun just this block with the same keys, expect a precondition failure. Keep the first response in <code>saved</code>. Its ETag will help us check the draft when we copy it.</p>`,

`<p>Can a reader retrieve exactly what the editor saved? Ask for the full key and compare the returned bytes with the original caption before decoding them for display.</p>
${jvmSnippet('read and compare', ...gallerySteps[2])}
<p>You should see <strong>Sunset over the bay.</strong> The newline at the end brings the caption to 21 bytes. Compare byte arrays by content so that two separate arrays holding the same caption pass the check.</p>
<p><code>getObjectAsBytes</code> reads the entire object into memory. For a large video, use <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/S3Client.html">getObject</a> with a file destination instead.</p>`,

`<p>The gallery knows the album’s prefix, but an editor might have added more files. A listing tells us which keys exist and how large the objects are without downloading their contents.</p>
${jvmSnippet('walk every page', ...gallerySteps[3])}
<p>Look for <code>alt.txt</code> and <code>draft/caption.txt</code>. The program removes the run prefix only when printing. Requests still use the full key.</p>
<p>We deliberately requested one result per page. A program that processes just the first response would miss a file. The SDK’s <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/paginators/ListObjectsV2Iterable.html">paginator</a> follows continuation tokens until the service runs out of results. For an ordinary listing, omit <code>maxKeys(1)</code> to fetch more keys per request.</p>
<details><summary>What if no keys match the prefix?</summary><p>If no keys match, <code>page.contents()</code> gives the loop an empty list. Omitting the prefix filter altogether can list the entire bucket.</p></details>`,

`<p>We want to change <code>draft/caption.txt</code> to <code>published/caption.txt</code>. For an S3 general purpose bucket or R2, treat a move as two separate operations. First create and verify a copy. Then decide whether to remove the source.</p>
${jvmSnippet('copy and verify', ...gallerySteps[4])}
<p>The storage service copies the bytes internally. The extra read lets us verify this small copy. <code>MetadataDirective.COPY</code> carries the album ID along with it.</p>
<p><code>copySourceIfMatch</code> checks the source ETag against the value returned at upload. If the ETag has changed, the copy fails. Treat the ETag as a value for comparison. Its format can vary with the upload and encryption method.</p>
<p>The source check won’t prevent overwriting an existing destination. We use a fresh destination in an isolated run. In a shared app, use unique destination keys and coordinate editors before deleting anything. See the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/copy-object.html">S3 copy guide</a> and <a href="https://developers.cloudflare.com/r2/api/s3/api/">R2 operation support</a>.</p>`,

`<p>At this point both copies exist. Type <code>yes</code> at the first prompt to finish the move, or press Enter to keep the draft. The image description stays in place either way.</p>
${jvmSnippet('optionally remove the draft', ...gallerySteps[5])}
<p>In this unversioned practice bucket, deleting the draft removes its bytes. In an S3 bucket with <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html">versioning enabled</a>, the same request normally creates a delete marker. Older versions can still occupy storage.</p>
<details><summary>What if the copy worked but the delete failed?</summary><p>Keep both objects until you verify the published copy and check whether someone changed the draft. Retry only the delete if it’s still safe. The copy and delete are separate requests, so a failed delete won’t undo a successful copy. This exercise assumes only you can write inside this run’s prefix.</p></details>`,

`<p>The gallery wants the caption’s size, type and album ID. A <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/S3Client.html">HeadObject</a> request returns those fields without transferring the caption itself.</p>
${jvmSnippet('inspect the published copy', ...gallerySteps[6])}
<p>Expect <code>21 text/plain</code> and <code>Album: 42</code>. The size and type are standard fields. The album ID is a string in the <code>metadata()</code> map, where S3 stores user-defined names in lowercase.</p>
<p>If a key is missing, S3 can return <code>404</code> to callers who can list the bucket and <code>403</code> to callers who can’t. Check the exact key and your permissions before concluding that a photo was deleted.</p>
<h3>Finish the exercise</h3>
<p>The last block shows the remaining keys from this run. Confirm only if the list looks right. The bucket itself stays in place.</p>
${jvmSnippet('optional cleanup', ...gallerySteps[7])}
<details><summary>Copy the complete PublishCaption program</summary>
<p>Save this as <code>${sourcePath('PublishCaption')}</code>. Run <code>${runGallery('PublishCaption')}</code> from the project directory in the same terminal you used for setup.</p>
${publishingExample()}</details>
<p><strong>Try it yourself.</strong> Run the program and press Enter at the first prompt. Predict how many keys the cleanup step will show. What changes if you finish the move?</p>
<details><summary>Check your prediction</summary><p>Keeping the draft leaves three keys. Finishing the move leaves two, the published caption and the alternative text. The published copy has the same metadata either way.</p></details>`
]
