function snippet(title, source) {
  const text = source.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return `<div class="snippet"><div class="snippet-bar"><span>${title}</span><button type="button" aria-live="polite">Copy</button></div><pre tabindex="0" aria-label="${title}"><code>${text}</code></pre></div>`
}

const profileSteps = {
  s3: `<p>For a regular AWS console sign-in, use <a href="https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html">browser login</a> with a non-root identity that has <code>SignInLocalDevelopmentAccess</code> or equivalent permissions. Enter the bucket’s Region when prompted and confirm the account in your browser. The CLI keeps temporary credentials for this profile.</p>
${snippet('Bash · AWS console login', 'aws login --profile gallery-aws')}
<details><summary>Using IAM Identity Center at work?</summary>
<p>Use this route instead of <code>aws login</code>. Get the start URL and SSO Region from your organization. Run the first command once to select your account and role. Use the second to renew the session. The SSO Region can differ from the bucket’s Region.</p>
${snippet('Bash · IAM Identity Center', `aws configure sso --profile gallery-aws
aws sso login --profile gallery-aws`)}
<p>See the <a href="https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html">SSO walkthrough</a> for the wizard prompts.</p></details>
<p>Check the account and role before uploading. Replace <code>YOUR-BUCKET</code> with your practice bucket’s exact name and change <code>eu-central-1</code> if your bucket is elsewhere. The AWS client can choose an endpoint from the Region.</p>
${snippet('Bash · S3 settings', `aws sts get-caller-identity --profile gallery-aws
export GALLERY_PROFILE=gallery-aws
export GALLERY_BUCKET=YOUR-BUCKET
export GALLERY_REGION=eu-central-1
export GALLERY_ENDPOINT=''`)}`,

  r2: `<p>Use a dedicated <a href="https://developers.cloudflare.com/r2/examples/aws/aws-cli/">R2 profile</a>. At the prompts, enter the R2 Access Key ID, the Secret Access Key, <code>auto</code> for the Region and <code>json</code> for the output format. The CLI saves the keys in your local <a href="https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html">credentials file</a>. Keep that file private.</p>
${snippet('Bash · R2 credentials', 'aws configure --profile gallery-r2')}
<p>Replace <code>YOUR-BUCKET</code> and <code>YOUR-ACCOUNT-ID</code> below. Compare the resulting address with the S3 API endpoint in your R2 bucket settings. This example uses a bucket with automatic placement and no jurisdiction restrictions.</p>
${snippet('Bash · R2 settings', `export GALLERY_PROFILE=gallery-r2
export GALLERY_BUCKET=YOUR-BUCKET
export GALLERY_REGION=auto
export GALLERY_ENDPOINT=https://YOUR-ACCOUNT-ID.r2.cloudflarestorage.com`)}`
}

// The same disposable server powers the CLI and JVM exercises in chapters 3 and 12.
const rustfsLocalScript = String.raw`set -euo pipefail
umask 077
work=$(mktemp -d)
container=''
cleanup() {
  if [[ -n "$container" ]]; then
    docker stop "$container" >/dev/null || echo 'Check docker ps'
  fi
  rm -f "$work/config" "$work/credentials"
  rm -f "$work/caption.txt" "$work/downloaded.txt"
  rmdir "$work"
}
trap cleanup EXIT

export GALLERY_PROFILE=gallery-rustfs
export GALLERY_REGION=us-east-1
export GALLERY_ENDPOINT=http://127.0.0.1:9000
export GALLERY_BUCKET=gallery-local
export GALLERY_KEY=practice/42/caption.txt

unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
unset AWS_PROFILE AWS_DEFAULT_PROFILE
export AWS_SHARED_CREDENTIALS_FILE="$work/credentials"
export AWS_CONFIG_FILE="$work/config"
touch "$AWS_CONFIG_FILE"
RUSTFS_ACCESS_KEY=$(openssl rand -hex 10)
RUSTFS_SECRET_KEY=$(openssl rand -hex 20)
export RUSTFS_ACCESS_KEY RUSTFS_SECRET_KEY
printf '[%s]\naws_access_key_id=%s\naws_secret_access_key=%s\n' \
  "$GALLERY_PROFILE" "$RUSTFS_ACCESS_KEY" "$RUSTFS_SECRET_KEY" \
  > "$AWS_SHARED_CREDENTIALS_FILE"

container=$(docker run --rm -d \
  -p 127.0.0.1:9000:9000 -v /data \
  -e RUSTFS_ACCESS_KEY -e RUSTFS_SECRET_KEY \
  -e RUSTFS_CONSOLE_ENABLE=false rustfs/rustfs:latest /data)
unset RUSTFS_ACCESS_KEY RUSTFS_SECRET_KEY

rustfs_api() {
  aws --no-cli-pager --profile "$GALLERY_PROFILE" \
    --region "$GALLERY_REGION" --endpoint-url "$GALLERY_ENDPOINT" \
    s3api "$@"
}
for attempt in {1..30}; do
  if rustfs_api list-buckets >/dev/null 2>&1; then break; fi
  if [[ "$attempt" == 30 ]]; then
    echo 'RustFS did not become ready. Check Docker and port 9000.'
    exit 1
  fi
  sleep 1
done

rustfs_api create-bucket --bucket "$GALLERY_BUCKET"
printf '%s\n' 'Sunset over the bay.' > "$work/caption.txt"
rustfs_api put-object --bucket "$GALLERY_BUCKET" \
  --key "$GALLERY_KEY" --body "$work/caption.txt" \
  --content-type text/plain

if (( $# == 0 )); then
  rustfs_api get-object --bucket "$GALLERY_BUCKET" \
    --key "$GALLERY_KEY" "$work/downloaded.txt" >/dev/null
  cmp "$work/caption.txt" "$work/downloaded.txt"
  cat "$work/downloaded.txt"
else
  gradle --console=plain run -Pentry="$1"
fi`

const gettingStarted = [
`<p>Let’s give the gallery its first private bucket. We’ll upload a caption for the sunset photo, check its size, and read it back in Java or Kotlin. A short text file makes it easy to tell whether every byte made the trip.</p>
<p><strong>Choose where to practice.</strong> To work on your computer without a cloud account, jump to <a href="#3-5">local development with RustFS</a>. For a cloud bucket, follow this lesson for Amazon S3 or start with <a href="#3-2">Cloudflare R2</a>. Both cloud paths meet at the <a href="#3-3">AWS CLI exercise</a>. Cloud storage and requests can incur charges, so use a new practice bucket and follow the cleanup steps.</p>
<ol>
<li>Sign in to the <a href="https://console.aws.amazon.com/s3/">S3 console</a> with a development account or role. Select a Region near your application. We’ll use Europe (Frankfurt), <code>eu-central-1</code>.</li>
<li>Open <strong>General purpose buckets</strong> and choose <strong>Create bucket</strong>. In the shared global namespace, try a name like <code>gallery-practice-k7m4t9</code> with your own random suffix. If the name is taken, change the suffix.</li>
<li>Keep <strong>ACLs disabled</strong>, all four <strong>Block Public Access</strong> settings on, and the default S3-managed encryption. Leave versioning off for this disposable exercise so deleting the test file will remove its contents.</li>
<li>Choose <strong>Create bucket</strong>. Copy the exact name and Region from your new bucket. You’ll use them in the terminal.</li>
</ol>
<p>The identity running this exercise needs permission to list the practice bucket and to put, read, and delete objects under <code>practice/42/</code>. Creating the bucket also requires <code>s3:CreateBucket</code>. If a teammate manages access, share the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-with-s3-policy-actions.html">S3 permissions reference</a> with them.</p>
<p>Already have your S3 bucket? Continue to the <a href="#3-3">AWS CLI exercise</a>.</p>`,

`<p>Cloudflare R2 accepts S3 API calls. The same gallery code can use it once we point the client at Cloudflare and give it credentials for the practice bucket.</p>
<ol>
<li>In the <a href="https://dash.cloudflare.com/">Cloudflare dashboard</a>, open <strong>Storage &amp; databases</strong>, then <strong>R2</strong> and <strong>Overview</strong>. If prompted, review the <a href="https://developers.cloudflare.com/r2/get-started/">R2 subscription</a> and pricing before activating it.</li>
<li>Choose <strong>Create bucket</strong>, enter a name such as <code>gallery-practice</code>, and use automatic placement and Standard storage. Keep the bucket private. Record its name and your Cloudflare account ID.</li>
<li>Back in R2 Overview, find <strong>API Tokens</strong> under Account Details and choose <strong>Manage</strong>. Create a <strong>User API token</strong> for this exercise. Select <strong>Object Read &amp; Write</strong> and restrict it to your practice bucket.</li>
<li>Save the <strong>Access Key ID</strong> and <strong>Secret Access Key</strong> in a password manager. Cloudflare shows the secret only once. The AWS CLI asks for these two values when you configure the profile.</li>
</ol>
<p>Keep the keys out of browser code, screenshots and Git. If the secret is lost or exposed, revoke the token and <a href="https://developers.cloudflare.com/r2/api/tokens/">create a replacement</a>. You won’t need an AWS account for this route.</p>
<p>Continue to the next lesson and select <strong>Cloudflare R2</strong> below.</p>`,

`<p>The AWS Command Line Interface (CLI) lets you send one request at a time. We’ll use it to check access before writing any application code.</p>
<p>Install the <a href="https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html">current AWS CLI v2</a>. Run <code>aws --version</code> and check for <code>aws-cli/2</code>. The AWS browser login below requires 2.32.0 or later. Use Bash on Linux, macOS or Windows with WSL, in a new empty directory. Keep the same terminal open through the SDK lesson. If you’re new to Bash, run each block in order and stop if a command reports an error.</p>
<h3>Connect to your bucket</h3>
<p>Choose the service you set up. A <strong>profile</strong> is a local name for a set of credentials. Use fresh profile names for this exercise.</p>
<div class="provider-picker" role="group" aria-label="Storage provider">
<button type="button" data-provider="s3" aria-pressed="true" aria-controls="profile-steps">Amazon S3</button>
<button type="button" data-provider="r2" aria-pressed="false" aria-controls="profile-steps">Cloudflare R2</button>
</div>
<div id="profile-steps">${profileSteps.s3}</div>
<h3>Check access</h3>
<p>The helper below adds the selected profile, Region and optional endpoint to each request. Run the entire block. It prints the number of matching keys on the first page of results.</p>
${snippet('Bash · both providers', `gallery_api() {
  local options=(--profile "$GALLERY_PROFILE" --region "$GALLERY_REGION")
  if [[ -n "$GALLERY_ENDPOINT" ]]; then
    options+=(--endpoint-url "$GALLERY_ENDPOINT")
  fi
  aws --no-cli-pager "\${options[@]}" s3api "$@"
}

gallery_api list-objects-v2 --bucket "$GALLERY_BUCKET" \\
  --prefix practice/42/ --no-paginate --query KeyCount --output json`)}
<p>A fresh bucket should return <code>0</code>. That means the request worked and there were no matching objects. If you see an error, resolve it before continuing.</p>
<h3>Upload the caption</h3>
<p>The final newline counts as one byte. The <code>--if-none-match '*'</code> condition protects an existing caption from being overwritten.</p>
${snippet('Bash · write one object', String.raw`export GALLERY_KEY=practice/42/caption.txt
printf '%s\n' 'Sunset over the bay.' > caption.txt

gallery_api put-object --bucket "$GALLERY_BUCKET" \
  --key "$GALLERY_KEY" --body caption.txt \
  --content-type text/plain --if-none-match '*'`)}
<p>Once the upload succeeds, read the metadata and download a second copy. The <code>cmp</code> command compares the two files byte for byte.</p>
${snippet('Bash · verify the upload', String.raw`gallery_api head-object --bucket "$GALLERY_BUCKET" \
  --key "$GALLERY_KEY" --query '[ContentLength, ContentType]' \
  --output text

gallery_api get-object --bucket "$GALLERY_BUCKET" \
  --key "$GALLERY_KEY" downloaded.txt &&
  cmp caption.txt downloaded.txt && echo 'Files match'`)}
<p>Look for <code>21</code> and <code>text/plain</code> in the first response. The final line should read <strong>Files match</strong>. Keep the object in place for the SDK exercise.</p>
<details><summary>What if my command fails?</summary>
<dl><dt>AccessDenied</dt><dd>Check the selected profile, bucket name and permissions for the operation that failed. For R2, check the token’s bucket scope. Keep public access off.</dd>
<dt>Wrong endpoint</dt><dd>For S3, compare the Region with the bucket details. For R2, compare the entire address with the dashboard’s S3 API endpoint.</dd>
<dt>412 on upload</dt><dd>The key already exists. Change <code>GALLERY_KEY</code> to a fresh name under <code>practice/42/</code> and repeat the upload with that key. Leave the existing object alone.</dd></dl></details>`,

`<p>Let’s read the caption from a small program. If you’re using <a href="#3-5">local RustFS</a>, create the project and source file below, then return to the local exercise to run them. Use the <strong>Java / Kotlin</strong> switch in the header to choose the examples you see throughout the guide. Both versions use the synchronous <a href="https://docs.aws.amazon.com/java/api/latest/software/amazon/awssdk/services/s3/S3Client.html">AWS SDK for Java v2</a>. Kotlin calls the same client directly.</p>
<h3>Set up one project for all the exercises</h3>
<p>Use JDK 17 and <a href="https://gradle.org/releases/">Gradle 8.14.3</a>. Create a project directory called <code>gallery</code> and switch into it. If you chose S3 or R2, keep using the terminal where you uploaded the caption. Add a <code>settings.gradle.kts</code> file containing <code>rootProject.name = "gallery"</code>. Save the following as <code>build.gradle.kts</code> alongside it.</p>
${snippet('Gradle · build.gradle.kts', galleryBuild)}
<p>This build supports both languages. Gradle’s <code>entry</code> property selects the program to run. The <a href="https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/credentials-temporary.html">sign-in and SSO modules</a> let the SDK use your CLI profile. The SQLite driver is for Chapter 5.</p>
<h3>Read the caption</h3>
<p>Create <code>${sourcePath('ReadCaption')}</code> under <code>gallery</code>, including any missing directories. Keep the file in the default package. The client reads your existing <code>GALLERY_</code> settings. Your access keys stay outside the source code.</p>
${s3Program('ReadCaption',
`String key = System.getenv("GALLERY_KEY");
var request = GetObjectRequest.builder()
    .bucket(bucket).key(key).build();
System.out.print(storage.getObjectAsBytes(request).asUtf8String());`,
`val key = requireNotNull(System.getenv("GALLERY_KEY"))
val request = GetObjectRequest.builder()
    .bucket(bucket).key(key).build()
print(storage.getObjectAsBytes(request).asUtf8String())`)}
<p>For S3 or R2, run <code>${runGallery('ReadCaption')}</code> from the project directory. For RustFS, use the <a href="#3-5">local script</a> to start the server and run the program together. Look for <strong>Sunset over the bay.</strong> The caption fits comfortably in memory and contains UTF-8 text. Keep JPEG data as bytes.</p>
<p>For Amazon S3, leaving the endpoint empty lets the SDK use the configured Region. For R2 we set the endpoint, use path-style requests and <a href="https://developers.cloudflare.com/r2/examples/aws/aws-sdk-java/">disable chunked encoding</a> so the same client can upload files in Chapter 4.</p>
<p><strong>Try it yourself.</strong> How could you print the size of the caption without downloading it?</p>
<details><summary>See the metadata request</summary><p>Keep the line that defines <code>key</code>. Replace the request and print statements that follow it with these lines.</p>
${jvmSnippet('Metadata only',
`var info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build());
System.out.println(info.contentLength());`,
`val info = storage.headObject(HeadObjectRequest.builder()
    .bucket(bucket).key(key).build())
println(info.contentLength())`)}
<p>Run the same command again. The result should be <code>21</code>, the number of bytes in the caption including its newline.</p></details>
<h3>Clean up the S3 or R2 practice object</h3>
<p>Only run this after your own successful upload. Check the printed bucket and key before confirming. This deletes the practice object and leaves the bucket in place.</p>
${snippet('Bash · remove the test caption', String.raw`printf 'Bucket: %s\nKey: %s\n' "$GALLERY_BUCKET" "$GALLERY_KEY"
if read -r -p 'Delete this test caption? Type yes: ' answer && [[ "$answer" == yes ]]; then
  gallery_api delete-object --bucket "$GALLERY_BUCKET" --key "$GALLERY_KEY"
fi`)}
<p>If you’re continuing to Chapter 4, keep the bucket and profile. Otherwise, remove the empty practice bucket in the provider’s console. Revoke the R2 practice token and remove its saved profile entries, or end an AWS console login with <code>aws logout --profile gallery-aws</code>.</p>`,

`<p>You can try the gallery on your computer without creating an AWS or Cloudflare account. <a href="https://docs.rustfs.com/en/installation/container/docker">RustFS</a> runs an S3-compatible server in Docker. The AWS CLI will write a caption to that server, download it and compare the two files byte for byte.</p>
<h3>Run the local exercise</h3>
<ol>
<li>Start a local <a href="https://docs.docker.com/engine/network/port-publishing/">Docker Engine 28 or newer</a>. You’ll also need Bash, OpenSSL, <code>cmp</code> and the <a href="https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html">AWS CLI v2</a>. Leave port <code>9000</code> free.</li>
<li>Save the script below as <code>gallery-local.sh</code>. If you already created the <code>gallery</code> project, put it next to <code>build.gradle.kts</code>.</li>
<li>In the same directory, run <code>bash gallery-local.sh</code>. Docker downloads the image on the first run. The last line should say <strong>Sunset over the bay.</strong></li>
</ol>
${snippet('Bash · gallery-local.sh', rustfsLocalScript)}
<h3>What just happened?</h3>
<p>The script created a temporary bucket named <code>gallery-local</code> and uploaded <code>practice/42/caption.txt</code>. The caption is 21 bytes including the final newline. The script prints the downloaded caption only after <code>cmp</code> confirms every byte matches.</p>
<dl><dt>Endpoint</dt><dd>The script sends S3 requests to <code>http://127.0.0.1:9000</code> on this computer. It leaves the management console off.</dd>
<dt>Credentials</dt><dd>Each run generates fresh local keys and a <a href="https://docs.aws.amazon.com/sdkref/latest/guide/file-location.html">temporary profile</a> called <code>gallery-rustfs</code>. Your existing AWS profiles stay untouched.</dd>
<dt>Cleanup</dt><dd>On exit the script stops its container. Docker removes the container and its temporary data volume, and the script removes the profile and test files. Each run starts with an empty store.</dd></dl>
<h3>Read the caption with ${alternatives('Java', 'Kotlin')}</h3>
<p>For this optional step, follow <a href="#3-4">SDK configuration</a> to create the Gradle project and save <code>${sourcePath('ReadCaption')}</code>. Skip the cloud upload and cleanup commands. From the project root, run <code>${alternatives('bash gallery-local.sh ReadCaption', 'bash gallery-local.sh ReadCaptionKt')}</code>.</p>
<p>The script uploads a fresh caption, then starts your program while RustFS is running. Look for <strong>Sunset over the bay.</strong> in the Gradle output. The same client works because it reads the local endpoint and temporary profile from the script. It uses <a href="https://docs.rustfs.com/en/developer/sdk/java">path-style requests</a> and signs them with <code>us-east-1</code>.</p>
<details><summary>What if the container fails to start or stop?</summary><p>Check that Docker is running and port 9000 is available. If cleanup reports a failure, use <code>docker ps</code> to identify the lab container and stop it by its ID. Run the script again once the port is free.</p></details>
<p>Use these temporary administrator keys and the <code>latest</code> image only for this disposable exercise. Try <a href="#10-9-rustfs">querying Parquet on RustFS with DuckDB</a> in Chapter 10, or test metadata and conditional reads in <a href="#12-8">Chapter 12</a>. Before deploying to a cloud bucket, test that provider’s permissions and settings separately.</p>
<p><strong>Where does SlateDB fit?</strong> RustFS serves the objects in this lab. An application can also use object storage to persist a database. See <a href="#10-8">the SlateDB preview index in Chapter 10</a> for a separate example that maps a photo ID to its latest preview.</p>`
]

let activeProvider = 's3'
function setupGettingStarted() {
  const root = document.querySelector('article')
  const controls = root.querySelectorAll('[data-provider]')
  function selectProvider(provider) {
    activeProvider = provider
    for (const control of controls) {
      control.setAttribute('aria-pressed', String(control.dataset.provider === provider))
    }
    root.querySelector('#profile-steps').innerHTML = profileSteps[provider]
  }
  for (const control of controls) control.onclick = () => selectProvider(control.dataset.provider)
  selectProvider(activeProvider)
}

document.querySelector('article').addEventListener('click', async event => {
  const button = event.target.closest('.snippet-bar button')
  if (!button) return
  const code = button.closest('.snippet').querySelector('code')
  try {
    await navigator.clipboard.writeText(code.textContent)
    button.textContent = 'Copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(code)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    button.textContent = 'Selected'
  }
  setTimeout(() => { button.textContent = 'Copy' }, 1800)
})
