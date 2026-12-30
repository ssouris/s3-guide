const accessControl = [
`<p>A photographer wants to share the sunset with a client. The client should see that one photo, while the other photos in the wedding album stay private. Who decides whether the client can download it?</p>
<p>The gallery knows who booked the wedding. The storage service knows which requests its policies allow. We’ll use both checks. The gallery verifies the viewer’s access to the photo, then gives the viewer a short-lived link for that object.</p>
<dl><dt>Private originals</dt><dd>Keep all four <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html">S3 Block Public Access</a> settings enabled. On R2, leave public development URLs and public custom domains disabled for the originals bucket.</dd>
<dt>Public portfolio</dt><dd>If the photographer approves a sample for everyone, export a separate web-sized copy. Put it in a dedicated delivery bucket or serve it through the gallery. Review the image and any embedded location data before publishing.</dd></dl>
<p>Someone who knows the exact key can request it without listing the bucket. Hiding an album from a listing won’t protect the photos inside. Control the read operation itself.</p>`,

`<p>AWS Identity and Access Management (IAM) lets you give a role the permissions its job requires. Imagine a small gallery service whose only job is signing downloads for the practice caption from Chapter 3. It already knows the exact key, so it doesn’t need to list the bucket.</p>
<p>This <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/example-policies-s3.html">identity policy</a> illustrates the S3 permission for that role. Substitute your bucket name and exact practice key when reviewing it. You can run the exercise later in this chapter with your existing profile.</p>
${snippet('JSON · AWS identity policy', `{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "ReadPracticeCaption",
    "Effect": "Allow",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::example-gallery/practice/42/caption.txt"
  }]
}`)}
<p>The resource names a single object. This statement grants no uploads, deletions or listing. If the role has other policies, review those too. Adding a narrow allow leaves broader permissions in place.</p>
<p>For R2, use a <a href="https://developers.cloudflare.com/r2/api/tokens/">bucket-scoped token</a> with read access for a download service. It can cover more than this one caption, so the server must check which object the viewer may see. Keep its credentials on the server.</p>`,

`<p>An identity policy follows a role. A bucket policy stays with the S3 bucket and names the principals its rules apply to. For example, the gallery owner might want a shared rule that rejects downloads over unencrypted HTTP.</p>
<p>This example denies insecure object reads by callers other than AWS service principals. The <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazon-s3-policy-keys.html">service exception</a> matters because AWS can omit network details from requests between services.</p>
${snippet('JSON · S3 bucket policy example', `{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "DenyInsecureObjectReads",
    "Effect": "Deny",
    "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::example-gallery/*",
    "Condition": {
      "Bool": {
        "aws:SecureTransport": "false",
        "aws:PrincipalIsAWSService": "false"
      }
    }
  }]
}`)}
<p>Read <code>Effect</code> first. Here the wildcard principal tells AWS who faces a restriction. The statement grants no access. An <a href="https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html">applicable explicit deny</a> overrides an allow, even if the signer has permission to read the object.</p>
<p>Use this as a policy-reading exercise. The download demo needs no bucket policy changes. If you adopt a rule like this, review it alongside the bucket’s existing statements so you preserve their protections.</p>`,

`<p>A presigned URL carries a signature for a particular request. The gallery can authorize a viewer, look up the object key in its database, and sign a <code>GET</code> for that key. The viewer can download the object without signing in to AWS or Cloudflare.</p>
<p><strong>Treat the link like a temporary credential.</strong> Anyone who gets a copy can reuse it while it’s valid. Keep it out of logs and analytics. An <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html">S3 link</a> can expire early if the signing credentials expire. For <a href="https://developers.cloudflare.com/r2/api/s3/presigned-urls/">R2 presigning</a>, use the S3 API endpoint, including its original hostname.</p>
<h3>Test a five-minute download</h3>
<p>Use the <a href="#3-3">Chapter 3 caption upload</a> and its terminal settings. If you removed the caption, upload it again first. Save the program as <code>${sourcePath('PrivateCaption')}</code> in the <a href="#3-4">Gradle project</a>. Run <code>${runGallery('PrivateCaption')}</code> from the project directory.</p>
<p>The program signs your practice key and makes an ordinary HTTPS request using the link. It discards the response body and prints only the status. The <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/presigner/S3Presigner.html">browser compatibility check</a> confirms the GET can work without extra signed request headers.</p>
${jvmSnippet('PrivateCaption',
`import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import software.amazon.awssdk.auth.credentials.ProfileCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

public class PrivateCaption {
    public static void main(String[] args) throws Exception {
        var builder = S3Presigner.builder()
            .region(Region.of(System.getenv("GALLERY_REGION")))
            .credentialsProvider(ProfileCredentialsProvider.create(
                System.getenv("GALLERY_PROFILE")));
        String endpoint = System.getenv("GALLERY_ENDPOINT");
        if (endpoint != null && !endpoint.isBlank()) {
            builder.endpointOverride(URI.create(endpoint))
                .serviceConfiguration(S3Configuration.builder()
                    .pathStyleAccessEnabled(true)
                    .checksumValidationEnabled(false)
                    .build());
        }

        var get = GetObjectRequest.builder()
            .bucket(System.getenv("GALLERY_BUCKET"))
            .key(System.getenv("GALLERY_KEY")).build();
        var request = GetObjectPresignRequest.builder()
            .getObjectRequest(get)
            .signatureDuration(Duration.ofMinutes(5)).build();

        try (var signer = builder.build()) {
            var signed = signer.presignGetObject(request);
            if (!signed.isBrowserExecutable()) {
                throw new IllegalStateException("Extra headers required");
            }
            var uri = signed.url().toURI();
            if (!"https".equals(uri.getScheme())) {
                throw new IllegalStateException("HTTPS required");
            }
            var download = HttpRequest.newBuilder(uri).GET().build();
            var response = HttpClient.newHttpClient().send(
                download, HttpResponse.BodyHandlers.discarding());
            System.out.println("HTTP " + response.statusCode());
        }
    }
}`,
`import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import software.amazon.awssdk.auth.credentials.ProfileCredentialsProvider
import software.amazon.awssdk.regions.Region
import software.amazon.awssdk.services.s3.S3Configuration
import software.amazon.awssdk.services.s3.model.GetObjectRequest
import software.amazon.awssdk.services.s3.presigner.S3Presigner
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest

fun main() {
    val builder = S3Presigner.builder()
        .region(Region.of(System.getenv("GALLERY_REGION")))
        .credentialsProvider(ProfileCredentialsProvider.create(
            System.getenv("GALLERY_PROFILE")))
    val endpoint = System.getenv("GALLERY_ENDPOINT")
    if (!endpoint.isNullOrBlank()) {
        builder.endpointOverride(URI.create(endpoint))
            .serviceConfiguration(S3Configuration.builder()
                .pathStyleAccessEnabled(true)
                .checksumValidationEnabled(false)
                .build())
    }

    val get = GetObjectRequest.builder()
        .bucket(System.getenv("GALLERY_BUCKET"))
        .key(System.getenv("GALLERY_KEY")).build()
    val request = GetObjectPresignRequest.builder()
        .getObjectRequest(get)
        .signatureDuration(Duration.ofMinutes(5)).build()

    builder.build().use { signer ->
        val signed = signer.presignGetObject(request)
        check(signed.isBrowserExecutable()) { "Extra headers required" }
        val uri = signed.url().toURI()
        check(uri.scheme == "https") { "HTTPS required" }
        val download = HttpRequest.newBuilder(uri).GET().build()
        val response = HttpClient.newHttpClient().send(
            download, HttpResponse.BodyHandlers.discarding())
        println("HTTP " + response.statusCode())
    }
}`)}
<p>Look for <code>HTTP 200</code>. Signing alone doesn’t check whether the object exists or the signer has read access. The actual GET tests both. For <code>403</code>, check the profile, permissions, endpoint and key. For <code>404</code>, confirm that the caption still exists at the key you requested.</p>`,

`<p>The Java or Kotlin demo succeeds, yet the gallery’s browser code can’t read the same caption. The page comes from <code>https://gallery.example</code>, while the caption comes from a storage endpoint. Those are different origins.</p>
<p>Cross-Origin Resource Sharing (CORS) controls when a browser lets scripts read a cross-origin response. This sample rule lets the gallery read a GET response and inspect its ETag. Replace the sample origin with the exact scheme, hostname and port of your own app.</p>
${snippet('JSON · browser reads from one origin', `[
  {
    "AllowedOrigins": ["https://gallery.example"],
    "AllowedMethods": ["GET"],
    "ExposeHeaders": ["ETag"]
  }
]`)}
<p>Configure the rule in the bucket’s <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/ManageCorsUsing.html">S3 CORS settings</a> or <a href="https://developers.cloudflare.com/r2/buckets/cors/">R2 dashboard</a> if your app uses cross-origin fetches. The command-line demo doesn’t need it. Private objects still require authorization, and a valid signed URL can be used outside a browser regardless of CORS.</p>
<details><summary>Why can a link open in a new tab while a fetch fails?</summary><p>Navigating to the object and letting a script read its contents are different browser operations. Try a fresh link, then check the request’s Origin and the response’s Access-Control-Allow-Origin header in the browser’s network panel. An expired link can also show up as a CORS error.</p></details>`,

`<p>Think about the wedding photo in three places. On its way to the client, the bytes travel over the network. In the bucket, they sit on storage media. Once downloaded, they may live on a client’s laptop.</p>
<dl><dt>In transit</dt><dd>Use HTTPS for the gallery and every download. TLS protects the connection, including the signed URL’s query parameters, while the request travels over the network.</dd>
<dt>At rest</dt><dd>Amazon S3 applies <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingEncryption.html">S3-managed encryption</a> by default to new uploads. <a href="https://developers.cloudflare.com/r2/reference/data-security/">R2</a> automatically encrypts stored objects and their metadata.</dd>
<dt>After download</dt><dd>The recipient can save the photo. Expiring the download link doesn’t erase a copy that has already reached the client.</dd></dl>
<p>If a studio needs to manage its own AWS encryption key, consider <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html">SSE-KMS</a>. A reader then needs permission to use <code>kms:Decrypt</code> on the key as well as <code>s3:GetObject</code> on the photo. Changing the bucket default leaves previously stored objects under their existing encryption settings.</p>
<p><strong>Try it yourself.</strong> A photographer forwards a valid five-minute link to a friend. Will encryption at rest stop the friend from downloading the photo?</p>
<details><summary>Check your answer</summary><p>No. The friend can use the same signed request while it remains valid. If every download must identify the viewer, route downloads through a service that checks the viewer’s session each time. Even then, a viewer can keep a downloaded copy.</p></details>`
]
