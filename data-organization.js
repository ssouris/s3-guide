const albumSchema = [
  'PRAGMA foreign_keys = ON',
  `CREATE TABLE photos (
    tenant_id TEXT NOT NULL, photo_id TEXT NOT NULL,
    object_key TEXT NOT NULL UNIQUE, caption TEXT NOT NULL,
    status TEXT NOT NULL, PRIMARY KEY (tenant_id, photo_id)
)`,
  `CREATE TABLE album_photos (
    tenant_id TEXT NOT NULL, album_id TEXT NOT NULL,
    photo_id TEXT NOT NULL,
    PRIMARY KEY (tenant_id, album_id, photo_id),
    FOREIGN KEY (tenant_id, photo_id)
        REFERENCES photos (tenant_id, photo_id)
)`,
  `INSERT INTO photos VALUES (
    't7', 'p84', 'tenants/t7/photos/p84/original.jpg',
    'Sunset over the bay.', 'approved'
)`,
  `INSERT INTO album_photos VALUES
    ('t7', 'a1', 'p84'), ('t7', 'a2', 'p84')`
]
const albumQuery = `SELECT p.caption, p.object_key
FROM album_photos AS a
JOIN photos AS p
  ON p.tenant_id = a.tenant_id AND p.photo_id = a.photo_id
WHERE a.tenant_id = ? AND a.album_id = ?
  AND p.status = 'approved'`
const removeMembership = `DELETE FROM album_photos
WHERE tenant_id = ? AND album_id = ? AND photo_id = ?`

function sqlLiteral(sql, n, kotlin) {
  const block = '"""\n' + indentCode(sql,n) + '\n' + ' '.repeat(n) + '"""'
  return kotlin ? block + '.trimIndent()' : block
}
function albumProgram() {
  const init = (spaces, kt) => albumSchema.map(sql =>
    ' '.repeat(spaces) + 'stmt.execute(' + sqlLiteral(sql, spaces + 4, kt) + ')' + (kt ? '' : ';')
  ).join('\n')
  return jvmSnippet('AlbumQuery',
`import java.sql.DriverManager;

public class AlbumQuery {
    public static void main(String[] args) throws Exception {
        try (var db = DriverManager.getConnection("jdbc:sqlite::memory:")) {
            try (var stmt = db.createStatement()) {
${init(16, false)}
            }

            // Optional membership change goes here.
            String sql = ${sqlLiteral(albumQuery, 16, false)};
            try (var query = db.prepareStatement(sql)) {
                query.setString(1, "t7");
                query.setString(2, "a2");
                try (var rows = query.executeQuery()) {
                    while (rows.next()) {
                        System.out.println(rows.getString("caption"));
                        System.out.println(rows.getString("object_key"));
                    }
                }
            }
        }
    }
}`,
`import java.sql.DriverManager

fun main() {
    DriverManager.getConnection("jdbc:sqlite::memory:").use { db ->
        db.createStatement().use { stmt ->
${init(12, true)}
        }

        // Optional membership change goes here.
        val sql = ${sqlLiteral(albumQuery, 12, true)}
        db.prepareStatement(sql).use { query ->
            query.setString(1, "t7")
            query.setString(2, "a2")
            query.executeQuery().use { rows ->
                while (rows.next()) {
                    println(rows.getString("caption"))
                    println(rows.getString("object_key"))
                }
            }
        }
    }
}`)
}

const dataOrganization = [
`<p>Our sunset photo belongs in two albums, “Summer” and “Favorites.” Next week the photographer might rename Summer or remove the photo from Favorites. How many times should the gallery have to move the original JPEG?</p>
<p><strong>Zero.</strong> Give the photo a permanent ID, keep its files together and record album membership in a database. The <code>practice/42/</code> prefix in Chapter 4 made cleanup easy. For a real gallery, we want a key that stays useful when an album changes.</p>
<dl><dt>Original</dt><dd><code>tenants/t7/photos/p84/original.jpg</code></dd>
<dt>Thumbnail</dt><dd><code>tenants/t7/photos/p84/thumb-480.webp</code></dd>
<dt>Another photo</dt><dd><code>tenants/t7/photos/p91/original.jpg</code></dd></dl>
<p>Here <code>t7</code> identifies the studio that owns the gallery, and <code>p84</code> identifies the photo. The last part names the file’s purpose. A worker can retrieve one original by its full key or list every size of the same photo under <code>tenants/t7/photos/p84/</code>.</p>
<p>Start by writing down the questions the app asks most often. “Get the thumbnail for this photo” has one exact answer. “Find every approved photo in Favorites” combines several conditions. The first is a key lookup. We’ll write the database query for the second in the last lesson.</p>`,

`<p>Imagine building the studio’s file browser. A <strong>prefix</strong> selects all keys that start with the same characters. A <strong>delimiter</strong> tells the service where to stop when grouping the rest of each key.</p>
<p>Explore this sample bucket. Start with one level, open <code>p84/</code>, then go back and choose <strong>All keys</strong>. Watch what happens to the contact sheet and the individual photos.</p>
<div class="key-browser">
<div class="provider-picker" role="group" aria-label="Listing depth">
<button type="button" id="list-level" aria-pressed="true">One level</button>
<button type="button" id="list-all" aria-pressed="false">All keys</button>
</div>
<div class="key-path"><code id="browse-prefix"></code><button type="button" id="key-up">Back to photos</button></div>
<div class="key-stats" aria-live="polite" id="key-stats"></div>
<ul id="key-items"></ul>
</div>
<p>At the starting prefix, <code>Delimiter="/"</code> puts the contact sheet in <code>Contents</code> and the two photo prefixes in <code>CommonPrefixes</code>. Without the delimiter, all five objects appear in <code>Contents</code>. In both cases the bucket stores exactly the same files.</p>
<p>To try the same two views with your own bucket, save this as <code>${sourcePath('BrowsePhotos')}</code> in the <a href="#3-4">Chapter 3 project</a>. Run <code>${runGallery('BrowsePhotos')}</code>. The explorer uses sample data. Your client can list only the objects your profile can access.</p>
${s3Program('BrowsePhotos',
`String prefix = "tenants/t7/photos/";
boolean oneLevel = true;
var request = ListObjectsV2Request.builder()
    .bucket(bucket).prefix(prefix);
if (oneLevel) {
    request.delimiter("/");
}
for (var page : storage.listObjectsV2Paginator(request.build())) {
    for (var group : page.commonPrefixes()) {
        System.out.println("Prefix " + group.prefix());
    }
    for (var item : page.contents()) {
        System.out.println("Object " + item.key());
    }
}`,
`val prefix = "tenants/t7/photos/"
val oneLevel = true
val request = ListObjectsV2Request.builder()
    .bucket(bucket).prefix(prefix)
if (oneLevel) {
    request.delimiter("/")
}
for (page in storage.listObjectsV2Paginator(request.build())) {
    for (group in page.commonPrefixes()) {
        println("Prefix " + group.prefix())
    }
    for (item in page.contents()) {
        println("Object " + item.key())
    }
}`)}
<p>Change <code>oneLevel</code> to <code>false</code> to walk the entire prefix. If your practice profile is restricted to <code>practice/42/</code>, use that prefix instead. The final slash keeps the listing inside <code>photos/</code> and excludes names such as <code>photos-backup/</code>. See the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-prefixes.html">AWS prefix examples</a>.</p>`,

`<p>Suppose the studio creates an album called “Winter” and leaves it empty. Should the app upload a blank file so the album appears in storage?</p>
<p>In a general purpose S3 bucket, the folder view comes from the keys. Uploading <code>tenants/t7/photos/p84/original.jpg</code> is enough for the console to show a <code>p84/</code> folder. If you delete its last object, that folder can disappear from the listing.</p>
<p>There’s a wrinkle. The S3 console’s <strong>Create folder</strong> action writes a <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-keys.html">zero-byte object</a> whose key ends in a slash. A program can encounter that marker even when the folder looks empty. An empty text file can also have zero bytes, so size alone is a poor way to identify a marker.</p>
<p>For Winter, create an album record in the gallery database. That preserves the album’s title, owner and position on the page even before the first upload. Renaming Winter will take one database update.</p>`,

`<p>Two photographers upload <code>IMG_0001.JPG</code>. If the app uses that filename as the whole key, the second upload can overwrite the first. Assign a photo ID on the server and keep the original filename for display or download.</p>
<dl><dt>Stable IDs</dt><dd>Give each photo a unique ID within its studio. Never recycle an old ID for a different photo. A change to the caption or album won’t change the key.</dd>
<dt>Consistent case</dt><dd>Use lowercase names for generated files. <code>Original.jpg</code> and <code>original.jpg</code> are different keys. Preserve the user’s preferred spelling in the database.</dd>
<dt>Sortable numbers</dt><dd>When names need to sort by sequence, use <code>frame-002.jpg</code> and <code>frame-010.jpg</code>. Without padding, a text sort puts 10 before 2.</dd>
<dt>Predictable edits</dt><dd>For an edit that should coexist with the original, give it a new key such as <code>edits/e3.jpg</code> under the photo’s prefix. Record which edit is current in the database.</dd></dl>
<p>Both <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-keys.html">S3</a> and <a href="https://developers.cloudflare.com/r2/platform/limits/">R2</a> allow 1,024 bytes for the entire key, including prefixes and slashes. Use <code>${alternatives('key.getBytes(java.nio.charset.StandardCharsets.UTF_8).length', 'key.encodeToByteArray().size')}</code> to count the bytes. A character can take more than one byte.</p>
<p><strong>Try it yourself.</strong> A customer uploads <code>My Trip/Day 1.jpg</code>. Which part of the gallery should decide whether that slash creates another level?</p>
<details><summary>See a naming choice</summary><p>Let the application choose the structure. Save the original name as display data and assign a key such as <code>tenants/t7/photos/p92/original.jpg</code>. This avoids giving a filename control over where the file appears.</p></details>`,

`<p>The gallery now hosts two studios. Each studio is a <strong>tenant</strong>, a customer whose data the app must keep separate. Both studios can have a photo called <code>p84</code> because the studio ID is part of the key.</p>
<dl><dt>Studio 7</dt><dd><code>tenants/t7/photos/p84/original.jpg</code></dd>
<dt>Studio 70</dt><dd><code>tenants/t70/photos/p84/original.jpg</code></dd></dl>
<p>Consider a request to download photo <code>p84</code>. A safe request path has three steps.</p>
<ol><li><strong>Check membership.</strong> The server verifies that the signed-in person may access the selected studio. A studio ID sent by the browser is only a request.</li>
<li><strong>Look up the photo.</strong> Query by both the authorized studio ID and photo ID. Check album or photo permissions before serving the result.</li>
<li><strong>Limit the download.</strong> Use the key returned by that lookup. If the browser needs a direct link, issue a short-lived URL for that one object.</li></ol>
<p>A shared bucket is convenient when studios have similar requirements. Separate buckets can simplify different Regional or administrative requirements. Either way, use storage permissions as a second check. On S3, scope <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazon-s3-policy-keys.html">listing by prefix</a> and grant object actions separately on the permitted keys. R2 offers <a href="https://developers.cloudflare.com/r2/api/s3/temporary-credentials/">temporary credentials</a> scoped to specific operations and paths.</p>
<details><summary>Would a filter of tenants/t7 be enough?</summary><p>No. It also matches <code>tenants/t70/</code>. Use the complete <code>tenants/t7/</code> prefix for that listing, and enforce authorization separately on every read and write.</p></details>`,

`<p>At the end of a wedding, a studio uploads 5,000 photos. Each upload needs its own key, and the studio wants a progress indicator. Should every worker rewrite the same <code>progress.json</code> file?</p>
<p>That file would become a bottleneck. Two workers could read the same count and both write back the same increment. R2 also <a href="https://developers.cloudflare.com/r2/platform/limits/">limits concurrent writes to the same key</a> to one per second. A better design records a completion event or updates a database row for each photo. The gallery can count completed rows.</p>
<p><strong>Choose a partition by the work you want to split.</strong> A nightly import job might put its input files under <code>imports/2026/12/26/batch-07/</code>. A worker can list just that batch. The finished photos can keep their stable studio and photo keys.</p>
<p>S3 <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html">adjusts its internal partitions</a> as traffic grows. Each slash is a naming choice, with no promise of a separate physical partition. AWS <a href="https://aws.amazon.com/about-aws/whats-new/2018/07/amazon-s3-announces-increased-request-rate-performance/">removed its old recommendation</a> to randomize the beginning of every key.</p>
<p>Start with readable keys and measure the busiest operations. If a batch really needs more parallelism, split its files into a few predictable groups and assign a worker to each. The tradeoff is that a job scanning the whole batch must now coordinate those groups.</p>`,

`<p>Let’s put the sunset in Summer and Favorites. We need one row for the photo and two rows describing where it appears. The original JPEG stays at one key.</p>
<p>Keep facts about the stored bytes, such as content type, with the object. Put editable captions, album membership, review status and other fields you search in the database. With those fields in one place, the gallery can check album membership and approval status before it requests any images.</p>
<p>Summer has the ID <code>a1</code> and Favorites has the ID <code>a2</code>. The program below creates both memberships in an in-memory SQLite database, then looks up approved photos in Favorites. Each run starts fresh. This example uses the <a href="https://github.com/xerial/sqlite-jdbc">SQLite JDBC driver</a> from <a href="#3-4">Chapter 3</a> and needs no cloud credentials.</p>
<p>Save the program as <code>${sourcePath('AlbumQuery')}</code> and run <code>${runGallery('AlbumQuery')}</code>.</p>
${albumProgram()}
<p>Expect <strong>Sunset over the bay.</strong> followed by <code>tenants/t7/photos/p84/original.jpg</code>. The join includes <code>tenant_id</code> so two studios with the same photo ID won’t mix. The two <code>setString</code> calls bind the studio and album IDs to the question marks. Use the authorized studio and requested album in your app.</p>
<h3>What if an upload stops halfway?</h3>
<p>Object storage and the database commit changes independently. Create a <code>pending</code> row first, upload to its assigned key, and verify the object before marking the row ready for review. A periodic job can check old pending rows and flag missing files or finish interrupted work. That keeps incomplete photos out of the approved list.</p>
<p><strong>Try it yourself.</strong> The photographer removes the sunset from Favorites. Which record should go away, and what should happen to the JPEG?</p>
<details><summary>See the change</summary><p>Replace the comment about the optional membership change in <code>AlbumQuery</code> with this block. It removes one row from the link table.</p>
${jvmSnippet('Remove one membership',
`try (var remove = db.prepareStatement(${sqlLiteral(removeMembership, 8, false)})) {
    remove.setString(1, "t7");
    remove.setString(2, "a2");
    remove.setString(3, "p84");
    remove.executeUpdate();
}`,
`db.prepareStatement(${sqlLiteral(removeMembership, 4, true)}).use { remove ->
    remove.setString(1, "t7")
    remove.setString(2, "a2")
    remove.setString(3, "p84")
    remove.executeUpdate()
}`)}
<p>Run the program again. Favorites now prints no photos. Change the second parameter on <code>query</code> to <code>"a1"</code> and run it once more. Summer still returns the photo, with the same caption and object key.</p></details>`
]

const examplePrefix = 'tenants/t7/photos/'
const exampleKeys = ['contact-sheet.jpg', 'p84/original.jpg', 'p84/thumb-480.webp',
  'p91/original.jpg', 'p91/thumb-480.webp'].map(name => examplePrefix + name)

function galleryListing(prefix, oneLevel) {
  const groups = new Set()
  const objects = []
  for (const key of exampleKeys) {
    if (!key.startsWith(prefix)) continue
    const slash = key.indexOf('/', prefix.length)
    if (oneLevel && slash !== -1) groups.add(key.slice(0, slash + 1))
    else objects.push(key)
  }
  return {groups: [...groups], objects}
}

function setupKeyBrowser() {
  let prefix = examplePrefix
  let oneLevel = true
  const list = document.querySelector('#key-items')
  const up = document.querySelector('#key-up')
  const level = document.querySelector('#list-level')
  const all = document.querySelector('#list-all')
  function show() {
    const {groups, objects} = galleryListing(prefix, oneLevel)
    level.setAttribute('aria-pressed', String(oneLevel))
    all.setAttribute('aria-pressed', String(!oneLevel))
    up.hidden = prefix === examplePrefix
    document.querySelector('#browse-prefix').textContent = prefix
    document.querySelector('#key-stats').textContent =
      'CommonPrefixes (' + groups.length + ') · Contents (' + objects.length + ')'
    list.replaceChildren()
    for (const group of groups) {
      const row = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = group.slice(prefix.length)
      button.setAttribute('aria-label', 'Open prefix ' + group)
      button.onclick = () => {prefix = group; show(); up.focus()}
      row.append(button)
      list.append(row)
    }
    for (const key of objects) {
      const row = document.createElement('li')
      row.textContent = key.slice(prefix.length)
      list.append(row)
    }
  }
  level.onclick = () => {oneLevel = true; show()}
  all.onclick = () => {oneLevel = false; show()}
  up.onclick = () => {prefix = examplePrefix; show(); (oneLevel ? level : all).focus()}
  show()
}
