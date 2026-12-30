const billFields = [
  ['stored', 'Storage (GB-months)', 200, 50000, 0.01],
  ['transfer', 'Direct internet transfer (GB)', 600, 10000, 0.01],
  ['writes', 'PUT and LIST requests', 100000, 1000000000, 1],
  ['reads', 'GET requests', 2000000, 1000000000, 1]
]

const costWorksheet = `<div class="lab costs">
<div class="lab-heading"><strong>Monthly estimate in USD</strong><button class="lab-reset" type="button" id="bill-reset">Reset</button></div>
<div class="traffic-fields">${billFields.map(([id,label,value,max,step]) =>
 `<label for="bill-${id}">${label}<input id="bill-${id}" type="number" inputmode="${step===1?'numeric':'decimal'}" min="0" max="${max}" step="${step}" value="${value}" required></label>`).join('')}</div>
<label class="cost-option"><input id="bill-free" type="checkbox" checked>Apply the full monthly allowances</label>
<label class="cost-option"><input id="bill-rate" type="checkbox">Use the 2027 R2 rate of $0.0185 per GB-month</label>
<div class="bill-output" id="bill-output" aria-live="polite"></div>
<p class="bill-note">Try 100 GB of transfer, then 600 GB. Which line changes? Reset to return to the wedding gallery.</p></div>`

function estimateGallery(stored, transfer, writes, reads, free, newRate) {
  // Compute in ten-millionths of a dollar. This keeps fractional request
  // prices exact when the UI accepts up to two decimals for volumes.
  const stored100 = Math.round(stored * 100)
  const out100 = Math.round(transfer * 100)
  const s3 = [
    stored100 * 2300,
    writes * 50,
    reads * 4,
    Math.max(0, out100 - (free ? 10000 : 0)) * 9000
  ]
  const r2 = [
    Math.max(0, Math.ceil(stored100 / 100) - (free ? 10 : 0)) * (newRate ? 185000 : 150000),
    Math.max(0, Math.ceil(writes / 1000000) - (free ? 1 : 0)) * 45000000,
    Math.max(0, Math.ceil(reads / 1000000) - (free ? 10 : 0)) * 3600000,
    0
  ]
  for (const costs of [s3, r2]) costs.push(costs.reduce((sum,cost) => sum + cost, 0))
  return {s3, r2}
}

function setupCostWorksheet() {
  const inputs = billFields.map(([id]) => document.querySelector('#bill-' + id))
  const free = document.querySelector('#bill-free')
  const rate = document.querySelector('#bill-rate')
  const output = document.querySelector('#bill-output')
  const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})
  const money = n => n > 0 && n < 100000 ? '&lt;$0.01' : usd.format(Math.round(n / 100000) / 100)
  function calculate() {
    const values = inputs.map(el => Number(el.value))
    const invalid = values.findIndex((v,i) => {
      const field = billFields[i]
      return inputs[i].value === '' || !Number.isFinite(v) || v < 0 || v > field[3] ||
        (field[4]===1 ? !Number.isInteger(v) : Math.abs(Math.round(100*v)-100*v)>1e-7)
    })
    if (invalid >= 0) {
      const field = billFields[invalid]
      output.textContent = field[1] + ' must be between 0 and ' + field[3].toLocaleString('en-US') +
        (field[4]===1 ? ' in whole requests.' : ' with up to two decimal places.')
      return
    }
    const {s3,r2} = estimateGallery(...values,free.checked,rate.checked)
    const labels = ['Storage', 'PUT / LIST', 'GET', 'Internet transfer', 'Monthly total']
    output.innerHTML = `<table aria-label="Estimated storage service costs in US dollars"><thead><tr><th scope="col">Charge</th><th scope="col">Amazon S3</th><th scope="col">Cloudflare R2</th></tr></thead><tbody>${labels.map((label,i)=>
      `<tr><th scope="row">${label}</th><td>${money(s3[i])}</td><td>${money(r2[i])}</td></tr>`).join('')}</tbody></table>`
  }
  for (const el of [...inputs,free,rate]) el.oninput = calculate
  document.querySelector('#bill-reset').onclick = () => {
    inputs.forEach((el,i) => {el.value=String(billFields[i][2])})
    free.checked=true
    rate.checked=false
    calculate()
  }
  calculate()
}

const priceProgram = () => jvmSnippet('GalleryCosts',
`import java.math.BigDecimal;
import java.math.RoundingMode;

public class GalleryCosts {
    static BigDecimal charge(long units, String price) {
        return BigDecimal.valueOf(units).multiply(new BigDecimal(price));
    }

    static long paidMillions(long requests, long includedMillions) {
        return Math.max(0L, (requests + 999_999L) / 1_000_000L - includedMillions);
    }

    public static void main(String[] args) {
        long storage = 200, transfer = 600;
        long writes = 100_000, reads = 2_000_000;

        var s3 = charge(storage, "0.023")
            .add(charge(writes, "0.000005"))
            .add(charge(reads, "0.0000004"))
            .add(charge(Math.max(0L, transfer - 100), "0.09"));

        var r2 = charge(Math.max(0L, storage - 10), "0.015")
            .add(charge(paidMillions(writes, 1), "4.50"))
            .add(charge(paidMillions(reads, 10), "0.36"));

        System.out.println("S3 USD " + s3.setScale(2, RoundingMode.HALF_UP));
        System.out.println("R2 USD " + r2.setScale(2, RoundingMode.HALF_UP));
    }
}`,
`import java.math.BigDecimal
import java.math.RoundingMode

fun main() {
    fun charge(units: Long, price: String): BigDecimal =
        BigDecimal.valueOf(units).multiply(BigDecimal(price))

    fun paidMillions(requests: Long, includedMillions: Long): Long =
        ((requests + 999_999L) / 1_000_000L - includedMillions).coerceAtLeast(0L)

    val storage = 200L
    val transfer = 600L
    val writes = 100_000L
    val reads = 2_000_000L

    val s3 = charge(storage, "0.023")
        .add(charge(writes, "0.000005"))
        .add(charge(reads, "0.0000004"))
        .add(charge((transfer - 100L).coerceAtLeast(0L), "0.09"))

    val r2 = charge((storage - 10L).coerceAtLeast(0L), "0.015")
        .add(charge(paidMillions(writes, 1L), "4.50"))
        .add(charge(paidMillions(reads, 10L), "0.36"))

    println("S3 USD " + s3.setScale(2, RoundingMode.HALF_UP))
    println("R2 USD " + r2.setScale(2, RoundingMode.HALF_UP))
}`)

const pricingLessons = [
`<p>The studio keeps 200 GB of wedding photos online. One month the gallery is quiet. The next month a couple shares the link with hundreds of guests. The studio stores the same photos both months. Why might the second bill be much higher?</p>
<p>Separate the bill into <strong>storage</strong>, <strong>requests</strong> and <strong>data transfer</strong>. We’ll work through one gallery’s month and then change the numbers in a <a href="#11-5">cost calculator</a>.</p>
<h3>Count how long each copy stays</h3>
<p>A GB-month measures the space occupied over time. Keeping 200 GB for a whole month uses 200 GB-months. Keeping an extra 60 GB of exports for 15 days of a 30-day month adds about 30 GB-months. Include any retained originals, thumbnails and older versions.</p>
<p>For the examples below, use December 2026 public rates for S3 Standard in US East (N. Virginia) and R2 Standard. In the first S3 storage tier, 200 GB-months at $0.023 costs <strong>$4.60</strong>. R2 Standard at $0.015 costs <strong>$2.85</strong> if the full 10 GB-month allowance is available.</p>
<p>AWS reports S3 storage in binary gigabytes, each equal to 1,073,741,824 bytes. R2 averages the daily storage peaks over its billing period. Use the provider’s usage report for precise inputs. A short-lived export can affect the daily peak even if you delete it that evening.</p>`,

`<p>One upload in the browser can produce several billable requests. A worker might save an original, check its metadata and write two thumbnails. That’s three writes and one metadata read, before any guest views a photo.</p>
<dl><dt>Writes and lists</dt><dd>In our S3 example, 100,000 PUT or LIST requests at $0.005 per 1,000 cost $0.50. R2 groups these as Class A operations, priced at $4.50 per million after the first million per month.</dd>
<dt>Reads</dt><dd>Two million S3 GET requests at $0.0004 per 1,000 cost $0.80. R2 counts GET and HEAD as Class B operations. The first ten million are included each month, then each additional million costs $0.36.</dd></dl>
<p>R2 rounds up to whole billing units. With the full allowance available, 10,000,001 Class B operations cost $0.36. The next 999,999 calls fit into that same paid block. Other buckets in the account may already have used the allowance.</p>
<details><summary>How many requests does a four-part upload make?</summary><p>One request starts it, four send the parts and one completes it. That’s six successful operations before any verification. On R2 these are all Class A operations. Retrying one part adds another request.</p></details>`,

`<p><strong>Egress</strong> is data leaving a service. A guest downloading a 1 GB ZIP three times can cause 3 GB of outbound traffic, even though the bucket holds only one ZIP.</p>
<p>Suppose the studio sends 600 GB directly to the internet from S3. AWS provides <a href="https://aws.amazon.com/ec2/pricing/on-demand/">100 GB of monthly internet transfer</a> shared across eligible services and Regions, excluding China and GovCloud. If the gallery can use all of it, the first paid tier in our example costs <strong>500 × $0.09 = $45</strong>. If other services used it first, that same traffic costs $54 at this rate.</p>
<p>R2 charges no direct internet egress fee. Other services on the delivery path can still charge for their work. With CloudFront in front of S3, AWS waives the S3 transfer charge to CloudFront, and CloudFront has its own delivery pricing. Follow the actual route before applying a rate.</p>
<p>A cache hit reduces origin reads. The guest still receives bytes from the cache. Use the <a href="#9-1">traffic calculator</a> to estimate how much data reaches storage and check delivery costs separately.</p>`,

`<p>The studio’s photo count stays flat, but its storage bill grows every week. Before moving the gallery, compare the live photo count with everything the bucket stores.</p>
<dl><dt>Older versions</dt><dd>A 20 MB original with four previous versions of the same size occupies about 100 MB. Check noncurrent versions and agree on a recovery window before expiring any of them.</dd>
<dt>Unfinished uploads</dt><dd>A canceled video can leave paid parts behind. Review the multipart upload list and set a <a href="#8-2">cleanup window</a> that still lets editors resume interrupted transfers.</dd>
<dt>Small files</dt><dd>S3 Standard-IA bills at least 128 KB per object. A 20 KB thumbnail can therefore cost more to keep there than its size suggests. Compare the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html">storage class minimums</a>.</dd>
<dt>Retrieval and retention</dt><dd>Infrequent Access classes can charge for reading bytes and for deleting data before the minimum billing period. A seven-day ZIP export is a poor match for a 30-day minimum.</dd></dl>
<p>Also check replication, encryption key requests, monitoring and any server that resizes images. These can appear outside the main object storage line on the invoice.</p>`,

`<p>Compare the same monthly usage under two Standard storage plans. The default gallery stores 200 GB-months, makes 100,000 writes or lists and two million GETs, and sends 600 GB directly to the internet. That gives <strong>$50.90 on S3</strong> and <strong>$2.85 on R2</strong> under the December 2026 assumptions.</p>
${costWorksheet}
<details><summary>Rates, allowances and limits</summary>
<p>The calculator uses <a href="https://aws.amazon.com/s3/pricing/">S3 Standard pricing</a> for US East (N. Virginia) and <a href="https://developers.cloudflare.com/r2/pricing/">R2 Standard pricing</a>. It compares the same number of billing units, so differences in byte accounting or daily peaks can change a real bill.</p>
<p>Storage is capped at 50,000 GB-months and internet transfer at 10,000 GB to stay within the first paid S3 tiers. With allowances on, the S3 estimate subtracts 100 GB of internet transfer. The R2 estimate subtracts 10 GB-months, one million Class A requests and ten million Class B requests. With allowances off, it starts at the first paid unit. It rounds R2 usage up to whole GB-months and million-request blocks.</p>
<p>Cloudflare announced $0.0185 per GB-month for new or reactivated pay-as-you-go R2 subscriptions starting January 1, 2027. Earlier subscriptions retain $0.015 until March 15, 2027. The switch applies the selected rate to a full month. It doesn’t prorate a transition month.</p>
<p>Totals use unrounded line items. The estimate excludes taxes, promotional credits, negotiated discounts, CDN charges and the additional services discussed above. Verify the rates and remaining allowances on your account before budgeting.</p></details>
<details><summary>Run the same calculation in your project</summary>
<p>Save <code>${sourcePath('GalleryCosts')}</code> in the <a href="#3-4">Chapter 3 project</a> and run <code>${runGallery('GalleryCosts')}</code>. This local example uses whole GB units, the December rates and the full allowances. It needs no cloud credentials.</p>
${priceProgram()}
<p>Change the reads to <code>10_000_001</code> and check when the first paid R2 read block appears. The program rounds the currency total at the end.</p></details>`,

`<p>For our example, storage costs $4.60 on S3 and outbound transfer costs $45. Cutting storage in half would save $2.30. Cutting direct transfer from 600 GB to 300 GB would save $27 if the same free allowance applies. That tells the studio which change to test first.</p>
<ol><li><strong>Measure one normal week.</strong> Check storage, requests and bytes served in <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/metrics-dimensions.html">S3 metrics</a> or <a href="https://developers.cloudflare.com/r2/platform/metrics-analytics/">R2 analytics</a>. Account for monitoring charges before enabling extra metrics.</li>
<li><strong>Reduce the largest cost.</strong> Serve right-sized previews in the gallery grid. Reserve full-resolution originals for explicit downloads. Confirm print customers can still get the originals.</li>
<li><strong>Compare like with like.</strong> Track cost per 1,000 gallery views before and after the change. Check load time, error rate and image quality alongside the bill.</li></ol>
<details><summary>Would you make the same change for R2?</summary><p>Smaller previews can make the gallery faster, but direct R2 egress is already free. If Class B requests dominate, investigate cache misses and unnecessary metadata reads. If storage dominates, look for duplicate exports and old revisions first.</p></details>`
]
