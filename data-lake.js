// The site and gallery-lake.zip use the same CSV, queries and JDBC programs.
const lakeCsv = `event_id,ts_utc,width_px,bytes_sent
r01,2026-07-12 08:04:00,480,40960
r02,2026-07-12 08:05:00,480,51200
r03,2026-07-12 08:06:00,1600,460800
r04,2026-07-12 18:20:00,480,61440
r05,2026-07-13 09:00:00,480,49152
r06,2026-07-13 09:01:00,1600,358400
r07,2026-07-13 11:10:00,480,53248
r08,2026-07-13 11:11:00,1600,460800`

function lakeCopySql(destination, returnFiles = false) {
  return `COPY (
    SELECT event_id, ts_utc, width_px, bytes_sent,
           CAST(ts_utc AS DATE) AS event_day
    FROM read_csv('requests.csv', header = true, columns = {
        'event_id': 'VARCHAR',
        'ts_utc': 'TIMESTAMP',
        'width_px': 'INTEGER',
        'bytes_sent': 'BIGINT'
    })
) TO '${destination}' (
    FORMAT PARQUET,
    COMPRESSION ZSTD,
    PARTITION_BY (event_day)${returnFiles ? ',\n    RETURN_FILES' : ''}
);`
}
const lakeBuildSql = lakeCopySql('views')
const lakeRustfsWrite = lakeCopySql('s3://gallery-local/analytics/views/', true)

const lakeInspectSql = `SELECT event_day, count(*) AS requests,
       count(DISTINCT event_id) AS unique_ids,
       sum(bytes_sent) AS total_bytes
FROM read_parquet('views/event_day=*/*.parquet',
                  hive_partitioning = true)
GROUP BY event_day
ORDER BY event_day;`

function lakeReportSql(day = '2026-07-12', path = 'views') {
  const predicate = day ? `WHERE event_day = DATE '${day}'` : '-- Include both days'
  return `SELECT width_px, count(*) AS requests,
       sum(bytes_sent) AS total_bytes
FROM read_parquet(
    '${path}/event_day=*/*.parquet',
    hive_partitioning = true
)
${predicate}
GROUP BY width_px
ORDER BY width_px;`
}

const lakeJava = `import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;

public class GalleryLake {
    public static void main(String[] args) throws Exception {
        try (var db = DriverManager.getConnection("jdbc:duckdb:");
             var sql = db.createStatement()) {
            if (Files.notExists(Path.of("views"))) {
                sql.execute(Files.readString(Path.of("build.sql")));
            }
            var report = Files.readString(Path.of("report.sql"));
            try (var rows = sql.executeQuery(report)) {
                while (rows.next()) {
                    System.out.printf("%d px | requests=%d | bytes=%d%n",
                        rows.getInt("width_px"),
                        rows.getLong("requests"),
                        rows.getLong("total_bytes"));
                }
            }
        }
    }
}`

const lakeKotlin = `import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager

fun main() {
    DriverManager.getConnection("jdbc:duckdb:").use { db ->
        db.createStatement().use { sql ->
            if (Files.notExists(Path.of("views"))) {
                sql.execute(Files.readString(Path.of("build.sql")))
            }
            val report = Files.readString(Path.of("report.sql"))
            sql.executeQuery(report).use { rows ->
                while (rows.next()) {
                    println("%d px | requests=%d | bytes=%d".format(
                        rows.getInt("width_px"),
                        rows.getLong("requests"),
                        rows.getLong("total_bytes")
                    ))
                }
            }
        }
    }
}`

const lakeDependency = 'runtimeOnly("org.duckdb:duckdb_jdbc:2.0.1.0")'

const lakeRemoteSetup = `INSTALL httpfs;
LOAD httpfs;
INSTALL aws;
LOAD aws;`
const lakeS3Secret = `CREATE SECRET gallery_lake (
    TYPE s3,
    PROVIDER credential_chain,
    CHAIN 'sso',
    PROFILE 'gallery-aws',
    REGION 'eu-central-1',
    SCOPE 's3://my-gallery-bucket/analytics/views/'
);`
const lakeR2Secret = `CREATE SECRET gallery_r2 (
    TYPE r2,
    PROVIDER credential_chain,
    CHAIN 'env',
    REGION 'auto',
    ACCOUNT_ID 'your-account-id',
    SCOPE 'r2://my-gallery-bucket/analytics/views/'
);`

const lakeRustfsSecret = `CREATE OR REPLACE SECRET rustfs_local (
    TYPE s3,
    PROVIDER credential_chain,
    CHAIN 'env',
    REGION 'us-east-1',
    ENDPOINT '127.0.0.1:9000',
    URL_STYLE 'path',
    USE_SSL false,
    SCOPE 's3://gallery-local/analytics/views/'
);`

const lakeRustfsVerify = `SELECT count(*) AS requests,
       count(DISTINCT event_id) AS unique_ids,
       sum(bytes_sent) AS total_bytes
FROM read_parquet(
    's3://gallery-local/analytics/views/event_day=*/*.parquet',
    hive_partitioning = true
);`

const lakeRustfsJava = `import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;

public class RustfsReport {
    public static void main(String[] args) throws Exception {
        try (var db = DriverManager.getConnection("jdbc:duckdb:");
             var sql = db.createStatement()) {
            sql.execute(Files.readString(Path.of("rustfs-connect.sql")));
            if ("1".equals(System.getenv("GALLERY_LAKE_WRITE"))) {
                var write = Files.readString(Path.of("rustfs-write.sql"));
                try (var result = sql.executeQuery(write)) {
                    if (!result.next()) {
                        throw new IllegalStateException("Missing COPY result");
                    }
                    System.out.println("Rows written = " + result.getLong(1));
                    System.out.println("Files = " + result.getString(2));
                }
            }
            var report = Files.readString(Path.of("rustfs-report.sql"));
            try (var rows = sql.executeQuery(report)) {
                while (rows.next()) {
                    System.out.printf("%d px | requests=%d | bytes=%d%n",
                        rows.getInt("width_px"),
                        rows.getLong("requests"),
                        rows.getLong("total_bytes"));
                }
            }
        }
    }
}`

const lakeRustfsKotlin = `import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager

fun main() {
    DriverManager.getConnection("jdbc:duckdb:").use { db ->
        db.createStatement().use { sql ->
            sql.execute(Files.readString(Path.of("rustfs-connect.sql")))
            if (System.getenv("GALLERY_LAKE_WRITE") == "1") {
                val write = Files.readString(Path.of("rustfs-write.sql"))
                sql.executeQuery(write).use { result ->
                    check(result.next()) { "Missing COPY result" }
                    println("Rows written = " + result.getLong(1))
                    println("Files = " + result.getString(2))
                }
            }
            val report = Files.readString(Path.of("rustfs-report.sql"))
            sql.executeQuery(report).use { rows ->
                while (rows.next()) {
                    println("%d px | requests=%d | bytes=%d".format(
                        rows.getInt("width_px"),
                        rows.getLong("requests"),
                        rows.getLong("total_bytes")
                    ))
                }
            }
        }
    }
}`

const lakeLesson = `<p>The gallery serves 480 px thumbnails and 1600 px previews. Which size accounts for most of the traffic? Counting requests gives one answer. Adding up the bytes gives another.</p>
<p>We’ll build a small <strong>data lake</strong> from eight sample requests. The files hold the data. <strong>Parquet</strong> stores each column together so a report can read just the fields it needs. <strong>DuckDB</strong> is the SQL engine that writes those files and queries them directly. You can close DuckDB, start a new session and still run the report.</p>
<div class="lab lake-download">
<strong>Gallery traffic lab</strong>
<p class="lab-context">The download includes the CSV, SQL scripts, two ready-made Parquet files and a Gradle project with both Java and Kotlin. You can query the files directly or <a href="#10-9-rustfs">try DuckDB with local RustFS</a>. Both exercises work without a cloud account.</p>
<a href="gallery-lake.zip" download="gallery-lake.zip">Download gallery-lake.zip</a>
</div>

<h3>1. Start with one row per request</h3>
<p>Unzip the lab and open the <code>gallery-lake</code> directory. The file <code>requests.csv</code> records a unique event ID, a UTC timestamp, the preview width in pixels and the number of response bytes. The sample measures bytes delivered, so one large preview can outweigh several thumbnails. A repeated download counts as another request. A browser cache hit that never reaches the service produces no row.</p>
${snippet('CSV · requests.csv', lakeCsv)}
<p>In a real gallery, collect these fields from delivery logs. Keep signed URLs, credentials and guest details out of the analytics files. Keep the original photos in their own private location.</p>

<h3>2. Write one partition per day</h3>
<p>Start the <a href="https://duckdb.org/docs/2.0/installation?environment=cli">DuckDB CLI</a> by running <code>duckdb</code> from that directory. At its prompt, type <code>.read build.sql</code> once. This runs the following SQL. You can also paste it into a fresh session in a directory containing only the CSV.</p>
${snippet('SQL · build.sql', lakeBuildSql)}
<p><code>COPY</code> writes the query result to disk. The explicit <a href="https://duckdb.org/docs/2.0/data/csv/overview">CSV schema</a> keeps byte counts numeric. Since the sample timestamps are already in UTC, converting them to dates gives the UTC day. <code>PARTITION_BY</code> uses that day to choose a directory. Zstandard compresses the data inside the files.</p>
<p>With these eight rows, our run produced two files. A larger run may produce several files for a single day.</p>
<ul class="lake-files"><li><code>views/event_day=2026-07-12/data_0.parquet</code></li><li><code>views/event_day=2026-07-13/data_0.parquet</code></li></ul>
<p>This <a href="https://duckdb.org/docs/2.0/data/partitioning/hive_partitioning">Hive partition layout</a> puts the field name and value in the path. On object storage the same names become key prefixes. DuckDB can recover <code>event_day</code> from the path when it reads the files.</p>
<details><summary>Already have the files or want to rebuild?</summary><p>To skip the write, launch DuckDB from the download’s <code>prebuilt</code> directory and run the report there. To rebuild after changing the CSV, copy the CSV and SQL files to a fresh directory first. A partitioned <code>COPY</code> rejects a nonempty destination by default. Using <code>APPEND</code> on the same input would count those requests twice.</p></details>

<h3>3. Check what landed</h3>
<p>At the DuckDB prompt, run <code>.read check.sql</code>. The first wildcard matches the date directories. The second matches all the Parquet files in each directory.</p>
${snippet('SQL · check.sql', lakeInspectSql)}
<p>Expect four requests and four distinct IDs on each day, with <strong>614,400 bytes</strong> on July 12 and <strong>921,600 bytes</strong> on July 13. Comparing counts helps catch a replay within a day. For a production batch, also compare event IDs with the source to catch missing records and duplicates across days.</p>

<h3>4. Find the preview that uses the most bytes</h3>
<p>Run <code>.read report.sql</code> for July 12. Choose another period below to see how the SQL and results change. Copy the selected query to try it against your files.</p>
<div class="lab lake-lab">
<div class="provider-picker" role="group" aria-label="Report period in July 2026">
<button type="button" id="lake-first" aria-pressed="true">July 12</button>
<button type="button" id="lake-second" aria-pressed="false">July 13</button>
<button type="button" id="lake-both" aria-pressed="false">Both days</button>
</div>
<div id="lake-sql"></div>
<div id="lake-results" aria-live="polite" aria-atomic="true"></div>
<p class="lab-context">These are saved DuckDB results for the sample files. The buttons work offline once the page has loaded.</p>
</div>
<p>On July 12 the 1600 px preview accounted for just <strong>one of four requests</strong> but <strong>75% of the bytes</strong>. If bandwidth is the concern, check whether the gallery loads that larger image before a guest opens the viewer.</p>
<details><summary>How can I prove DuckDB skipped a file?</summary><p>Put <code>EXPLAIN</code> before the July 12 <code>SELECT</code> and run the whole statement. In our plan the Parquet scan reports <code>Scanning Files: 1/2</code>. The date filter lets DuckDB skip the July 13 partition. The scan reads only <code>width_px</code> and <code>bytes_sent</code>. Remove the date filter and compare the plan. These two optimizations are <a href="https://duckdb.org/docs/2.0/data/parquet/overview">partition pruning and column projection</a>.</p></details>

<h3>5. Run the same SQL from ${alternatives('Java', 'Kotlin')}</h3>
<p>The included project uses JDK 17 and the <a href="https://duckdb.org/docs/2.0/clients/java/overview">DuckDB JDBC driver</a>. You can use this path without installing the CLI. Run <code>${runGallery('GalleryLake')}</code> from <code>gallery-lake</code> with <a href="#3-4">Gradle 8.14.3</a>. The first run downloads dependencies. The program creates the Parquet files if <code>views</code> is absent, then runs the report. On subsequent runs it reuses the files.</p>
<p>If you prefer the existing gallery project, add this line to its <code>dependencies</code> block. Copy <code>requests.csv</code>, <code>build.sql</code> and <code>report.sql</code> into the project root and save the program as <code>${sourcePath('GalleryLake')}</code>. Use a project with no unrelated <code>views</code> directory.</p>
${snippet('Gradle · build.gradle.kts',lakeDependency)}
${jvmSnippet('GalleryLake',lakeJava,lakeKotlin)}
<p>The connection lives in memory. The Parquet files remain on disk. Try changing the date in <code>report.sql</code> and running the program again. Both languages read the same SQL, so a change to the report needs no change to the application code.</p>

<h3 id="lake-rustfs">6. Read and write Parquet on local RustFS</h3>
<p>Use <a href="#3-5">RustFS</a> to try the S3 API on your computer without a cloud account. You can upload the two supplied Parquet files or <a href="#10-9-rustfs-write">write them directly from CSV with DuckDB</a>. Both paths run the same July 12 report.</p>
<div class="lab lake-download">
<strong>Run the RustFS lab</strong>
<p class="lab-context"><a href="gallery-lake.zip" download="gallery-lake.zip">Download gallery-lake.zip</a> and open the extracted <code>gallery-lake</code> directory. By default the script uses the two files in <code>prebuilt/views/</code>. You can start here without running the earlier steps.</p>
<p class="lab-context">You’ll need Bash, OpenSSL, AWS CLI v2, the DuckDB CLI and a free port 9000. Use a local Docker Engine 28 or newer, or install the <a href="https://github.com/rustfs/rustfs/releases/tag/1.1.0">RustFS binary</a> on your PATH. The first run may download the image and DuckDB extensions.</p>
${snippet('Bash · with Docker', 'bash rustfs-lake.sh')}
<p class="lab-context">If you have the native <code>rustfs</code> command, use this instead.</p>
${snippet('Bash · native RustFS', 'bash rustfs-lake.sh --native')}
</div>
<p>The script starts a disposable server at <code>127.0.0.1:9000</code>, creates <code>gallery-local</code> and uploads both date directories to <code>analytics/views/</code>. It runs the query before it stops the server. Your original files stay in <code>prebuilt/</code>.</p>
<div class="bill-output"><table aria-label="Expected July 12 query result from RustFS"><thead><tr><th scope="col">Width</th><th scope="col">Requests</th><th scope="col">Bytes</th></tr></thead><tbody><tr><th scope="row">480 px</th><td>3</td><td>153,600</td></tr><tr><th scope="row">1600 px</th><td>1</td><td>460,800</td></tr><tr><th scope="row">Total</th><td>4</td><td>614,400</td></tr></tbody></table></div>
<h3>How DuckDB finds the bucket</h3>
<p>The script generates temporary local keys and passes them to RustFS, the AWS CLI and DuckDB. <code>rustfs-connect.sql</code> reads them from the process environment and creates a <a href="https://duckdb.org/docs/2.0/configuration/secrets_manager">temporary secret</a>. The secret tells DuckDB which server to use for this particular <code>s3://</code> prefix.</p>
${snippet('SQL · rustfs-connect.sql',lakeRemoteSetup+'\n\n'+lakeRustfsSecret)}
<p>Use the host and port alone for <code>ENDPOINT</code>. With <a href="https://duckdb.org/docs/2.0/core_extensions/httpfs/s3api">path-style addressing</a>, the bucket name follows the host in the URL. <code>USE_SSL false</code> is for this loopback-only server. Use HTTPS for a network deployment.</p>
<h3 id="lake-rustfs-write">Write Parquet directly to RustFS with DuckDB</h3>
<p>Suppose the gallery has just delivered <code>requests.csv</code>. DuckDB can read those rows, group them by date and write compressed Parquet objects straight to <code>s3://gallery-local/analytics/views/</code>. The CSV is the only input data file. This path skips both the local Parquet build and the <code>aws s3 cp</code> step.</p>
<p>Use the <a href="gallery-lake.zip" download="gallery-lake.zip">updated gallery-lake.zip</a> and the <a href="#10-9-rustfs">local RustFS prerequisites</a> above. Open the extracted <code>gallery-lake</code> directory and choose one command.</p>
${snippet('Bash · write and query with Docker', 'bash rustfs-lake.sh --write')}
${snippet('Bash · write and query with native RustFS', 'bash rustfs-lake.sh --native --write')}
<p>The AWS CLI checks that RustFS is ready and creates an empty bucket. DuckDB runs <code>rustfs-connect.sql</code>, then <code>rustfs-write.sql</code> on the same connection. The <code>TO</code> clause is the key change from the local build.</p>
${snippet('SQL · rustfs-write.sql',lakeRustfsWrite)}
<p><code>PARTITION_BY</code> puts each UTC date in the object key. DuckDB uses the <a href="https://duckdb.org/docs/2.0/core_extensions/httpfs/s3api">S3 multipart upload API</a> to send the Parquet data. <a href="https://duckdb.org/docs/2.0/sql/statements/copy"><code>RETURN_FILES</code></a> gives you the row count and object paths. Our run wrote <strong>8 rows</strong> across two objects.</p>
<ul class="lake-files"><li><code>s3://gallery-local/analytics/views/event_day=2026-07-12/data_0.parquet</code></li><li><code>s3://gallery-local/analytics/views/event_day=2026-07-13/data_0.parquet</code></li></ul>
<p>The script immediately reads the new objects with <code>rustfs-report.sql</code>. The July 12 report should still show four requests and 614,400 bytes. A larger run may produce more than one file per date.</p>
<details><summary>Check every row before the server stops</summary>
<p>Run <code>bash rustfs-lake.sh --write shell</code> or <code>bash rustfs-lake.sh --native --write shell</code>. The write has already finished when the prompt opens. Run <code>.read rustfs-files.sql</code> to count the rows in each file, then run <code>.read rustfs-check.sql</code> to check the whole batch.</p>
${snippet('SQL · rustfs-check.sql',lakeRustfsVerify)}
<p>Expect eight requests, eight distinct event IDs and 1,536,000 bytes. Type <code>.quit</code> to close the connection and remove the temporary store.</p></details>
<details><summary>What happens if I run the write twice?</summary>
<p>Each launch of the script creates a fresh store. A second partitioned <code>COPY</code> in the same session fails because the prefix already contains files. <code>APPEND</code> would write another copy of those events. For recurring imports, give each batch a stable ID, write to a fresh prefix, verify the rows and publish that batch once. See DuckDB’s <a href="https://duckdb.org/docs/2.0/data/partitioning/partitioned_writes">partitioned write rules</a> before changing overwrite settings.</p></details>
<h3>Read the report from RustFS</h3>
<p>For either path, <code>rustfs-report.sql</code> reads the objects from the bucket. Compare the path below with the one in <code>report.sql</code>. The date filter, grouping and totals are unchanged.</p>
${snippet('SQL · rustfs-report.sql',lakeReportSql('2026-07-12','s3://gallery-local/analytics/views'))}
<p>DuckDB lists the matching keys and reads <code>event_day</code> from each key. Put <code>EXPLAIN</code> before the query to check the file filter. In our RustFS run, DuckDB reported <code>Scanning Files: 1/2</code> for July 12.</p>
<details><summary>Verify the object paths and try another date</summary>
<p>Run <code>bash rustfs-lake.sh shell</code> with Docker or <code>bash rustfs-lake.sh --native shell</code> with the binary. The script keeps RustFS running and opens DuckDB with the connection ready.</p>
<p>Type <code>.read rustfs-files.sql</code> to see which objects supplied the rows. This query groups all eight requests by source file.</p>
${snippet('SQL · rustfs-files.sql',`SELECT filename, count(*) AS requests
FROM read_parquet(
    's3://gallery-local/analytics/views/event_day=*/*.parquet',
    hive_partitioning = true, filename = true
)
GROUP BY filename
ORDER BY filename;`)}
<p>Expect two <code>s3://gallery-local/</code> paths with four requests each. Type <code>.read rustfs-report.sql</code> for July 12. Then paste the report query with the date changed to <code>2026-07-13</code>. Expect two requests per width and 921,600 bytes overall. Type <code>.quit</code> to stop the lab.</p></details>
<details><summary>Write and query in ${alternatives('Java', 'Kotlin')}</summary>
<p>Use the download’s Gradle project and JDK 17. The script starts the server and launches <code>${sourcePath('RustfsReport')}</code> with the same temporary credentials. This route uses the DuckDB JDBC driver and needs no DuckDB CLI.</p>
<p>For a direct write, run <code>bash rustfs-lake.sh --write ${alternatives('java','kotlin')}</code> with Docker or <code>bash rustfs-lake.sh --native --write ${alternatives('java','kotlin')}</code> with the binary. The script sets <code>GALLERY_LAKE_WRITE=1</code> so the program executes the same <code>COPY</code> and prints its result before querying the bucket. Omit <code>--write</code> to use the supplied Parquet files.</p>
${jvmSnippet('RustfsReport',lakeRustfsJava,lakeRustfsKotlin)}
</details>
<details><summary>What if the connection fails?</summary><p>Stop any earlier lab using port 9000. Run the wrapper from the extracted project so the server and DuckDB share the same keys. Opening DuckDB separately after the script exits loses both the server and the temporary secret. For a wildcard query on an existing RustFS deployment, the reader must be able to list the prefix and read the matching objects.</p></details>

<h3>7. Query the files in an Amazon S3 bucket</h3>
<p>Moving the lake to object storage changes the path and credentials. The grouping and byte calculation stay the same. This optional step uses an existing private practice bucket and can incur storage, request and transfer charges.</p>
<ol><li>Use an AWS IAM Identity Center profile named <code>gallery-aws</code> from <a href="#3-3">Chapter 3</a>. Replace <code>my-gallery-bucket</code> and the Region throughout. Choose a fresh <code>analytics/views/</code> prefix. The uploader needs write access there. Reading a wildcard needs permission to list that prefix and read the matching objects.</li>
<li>From the directory containing <code>views</code>, use a current <a href="https://docs.aws.amazon.com/cli/latest/reference/s3/cp.html">AWS CLI v2</a> to upload only the Parquet files, preserving the date directories.</li></ol>
${snippet('Bash · upload the two partitions',String.raw`aws sso login --profile gallery-aws
aws s3 cp ./views/ s3://my-gallery-bucket/analytics/views/ \
  --recursive --exclude '*' --include '*.parquet' \
  --no-overwrite --profile gallery-aws --region eu-central-1`)}
<p>In a fresh DuckDB session, load the <a href="https://duckdb.org/docs/2.0/core_extensions/httpfs/s3api">S3 filesystem</a> and <a href="https://duckdb.org/docs/2.0/core_extensions/aws/credential_chain">AWS credentials extension</a>. Installation needs internet access. Create a temporary secret scoped to the prefix. It uses the cached SSO login. DuckDB doesn’t read the gallery’s <code>GALLERY_</code> variables automatically.</p>
${snippet('SQL · connect to Amazon S3',lakeRemoteSetup+'\n\n'+lakeS3Secret)}
<p>Run this query in the same session. Compare it with the local July 12 result. DuckDB can skip the other day’s data, though it may still list the prefix to find matching objects. For a known date you can also use a literal <code>event_day=2026-07-12/</code> prefix to narrow the listing.</p>
${snippet('SQL · read Parquet directly from S3',lakeReportSql('2026-07-12','s3://my-gallery-bucket/analytics/views'))}
<details><summary>How would this work with Cloudflare R2?</summary>
<p>Upload the same <code>views</code> tree to a private R2 bucket under <code>analytics/views/</code>. For an <a href="https://developers.cloudflare.com/r2/examples/aws/aws-cli/">AWS CLI upload</a>, use the R2 profile, the account endpoint and Region <code>auto</code> from Chapter 3. The CLI still uses an <code>s3://</code> destination.</p>
<p>Start DuckDB in an isolated shell with the R2 S3 access key and secret supplied securely through <code>AWS_ACCESS_KEY_ID</code> and <code>AWS_SECRET_ACCESS_KEY</code>. Clear any inherited AWS session token. Use a read-only token scoped to the lake bucket. Replace the account ID and bucket below. The DuckDB <code>r2</code> secret uses an <code>r2://</code> path.</p>
${snippet('SQL · read Parquet from R2',lakeRemoteSetup+'\n\n'+lakeR2Secret+'\n\n'+lakeReportSql('2026-07-12','r2://my-gallery-bucket/analytics/views'))}
</details>
<p>When you finish, close the session to discard its temporary secret. Remove only the test objects you uploaded if you no longer need them.</p>

<h3>When the gallery grows</h3>
<dl><dt>File size</dt><dd>These tiny files make the example easy to check. In production, buffer events and combine small files into larger batches. Many little objects add listing and read requests. See <a href="#9-7">small object costs</a>.</dd>
<dt>Partition choice</dt><dd>Use a date when most reports cover a time range. A partition per photo can leave thousands of tiny directories. For a low-volume gallery, monthly partitions may work better. Measure with <a href="https://duckdb.org/docs/2.0/data/partitioning/partitioned_writes">your own data</a>.</dd>
<dt>Retries</dt><dd>Give each batch a stable ID. Stage new files outside the prefix readers scan, check counts, then publish the verified batch once. For consistent snapshots across multiple files, use a manifest or a table format with transactional commits.</dd>
<dt>Other readers</dt><dd>A second service can query the same Parquet files. For example, register the table and partitions in the AWS Glue Data Catalog and use <a href="https://docs.aws.amazon.com/athena/latest/ug/performance-tuning-data-optimization-techniques.html">Athena</a> for shared SQL access.</dd></dl>`

// Verified against the files in gallery-lake.zip with DuckDB 2.0.1.
const lakePeriods = [
  { id: 'lake-first', day: '2026-07-12', rows: [[480, 3, 153600], [1600, 1, 460800]] },
  { id: 'lake-second', day: '2026-07-13', rows: [[480, 2, 102400], [1600, 2, 819200]] },
  { id: 'lake-both', day: null, rows: [[480, 5, 256000], [1600, 3, 1280000]] }
]

function setupLakeReport() {
  const format = number => number.toLocaleString('en-US')
  const buttons = lakePeriods.map(period => document.querySelector('#' + period.id))
  function select(period) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(lakePeriods[index] === period))
    })
    const requests = period.rows.reduce((total,row) => total + row[1], 0)
    const bytes = period.rows.reduce((total,row) => total + row[2], 0)
    const share = (100 * period.rows[1][2] / bytes).toLocaleString('en-US', { maximumFractionDigits: 1 })
    document.querySelector('#lake-sql').innerHTML = snippet('SQL · ' + (period.day || 'Both days'), lakeReportSql(period.day))
    document.querySelector('#lake-results').innerHTML =
      `<div class="bill-output"><table aria-label="Preview traffic for ${period.day || 'both days'}">
      <thead><tr><th scope="col">Width</th><th scope="col">Requests</th><th scope="col">Bytes</th></tr></thead>
      <tbody>${period.rows.map(([width,count,sent]) =>
        `<tr><th scope="row">${width} px</th><td>${count}</td><td>${format(sent)}</td></tr>`
      ).join('')}<tr><th scope="row">Total</th><td>${requests}</td><td>${format(bytes)}</td></tr></tbody></table></div>
      <p class="lab-note">${period.day ? '1 of 2 date partitions' : 'Both date partitions'} · The 1600 px preview used <strong>${share}%</strong> of the bytes.</p>`
  }
  buttons.forEach((button,index) => { button.onclick = () => select(lakePeriods[index]) })
  select(lakePeriods[0])
}
