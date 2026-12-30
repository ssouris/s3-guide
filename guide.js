const chapters=`Introduction|What is object storage?|Object vs. file vs. block storage|What is Amazon S3?|The S3-compatible ecosystem|Amazon S3 vs. Cloudflare R2
Core Concepts|Buckets|Objects|Keys and prefixes|Metadata and tags|Regions and endpoints|Consistency model|Durability and availability
Getting Started|Setting up S3|Setting up R2|AWS CLI|SDK configuration|Local development with RustFS
Basic Operations|Creating buckets|Uploading objects|Downloading objects|Listing objects|Copying and moving objects|Deleting objects|Retrieving metadata
Data Organization|Object key design|Prefixes and delimiters|Virtual directories|Naming conventions|Multi-tenant storage|Partitioning strategies|Storing metadata in a database
Access Control|Private and public buckets|IAM policies|Bucket policies|Presigned URLs|CORS|Encryption
Advanced Operations|Multipart uploads|Resumable uploads|Streaming|Range requests|Conditional requests|Checksums and integrity|Batch operations
Data Management|Versioning|Lifecycle policies|Storage classes|Replication|Object Lock|Backup and recovery
Performance and Scalability|Request throughput|Parallelization|Connection pooling|Caching|CDN integration|Retries and backoff|Handling large numbers of small objects
Application Design Patterns|Direct browser uploads|Image and video hosting|User-generated content|Static website hosting|Private file sharing|Event-driven processing|Content-addressable storage|Using S3 alongside a database|Building a data lake with Parquet and DuckDB
Pricing and Optimization|Storage costs|Request costs|Egress costs|Hidden costs|S3 vs. R2 cost comparison|Cost optimization strategies
S3-Compatible Storage|Cloudflare R2|Backblaze B2|MinIO|DigitalOcean Spaces|API compatibility differences|Provider-independent application design|Migrating between providers|RustFS
Reference|API cheat sheet|HTTP headers|Common error codes|Service limits|Troubleshooting|Best practices checklist`.split('\n').map(s=>s.split('|'))
const lessons = {1: introduction, 2: coreConcepts, 3: gettingStarted, 4: basicOperations, 5: dataOrganization, 6: accessControl, 7: advancedOperations, 8: dataManagement, 9: performanceLessons, 10: applicationPatterns, 11: pricingLessons, 12: compatibleStorage, 13: referenceLessons}
const $=s=>document.querySelector(s),side=$('aside'),modal=$('dialog'),input=$('dialog input'),num=n=>String(n).padStart(2,'0')
chapters.forEach((chapter,i) => chapter.push('Experiment · ' + rustfsExperiments[i].title))
chapters.forEach((_,i) => lessons[i+1].push(renderExperiment(i+1)))
languageControls()
function render(){
let [n,j]=location.hash.slice(1).split('-').map(Number)
if(!chapters[n-1])n=1
const [title,...topics]=chapters[n-1]
$('#language-picker').hidden = false
document.title=title+' · S3 Guide'
$('nav').innerHTML=chapters.map(([name,...list],i)=>`<a href="#${i+1}" class="${i+1===n?'active':''}"><span>${num(i+1)}</span>${name}<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m4 2 4 4-4 4"/></svg></a>`+(i+1===n?'<div class="sub">'+list.map((t,k)=>`<a href="#${n}-${k+1}">${t}</a>`).join('')+'</div>':'')).join('')
$('article').innerHTML=`<div class="hero"><small>Chapter ${num(n)} / 13</small><h1>${title}</h1><div class="meta"><svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1 3Q6 2 9 5Q12 2 17 3V15Q12 14 9 16Q6 14 1 15ZM9 5V16"/></svg>${topics.length - 1} lessons<a class="jump-lab" href="${experimentLink(n)}">RustFS experiment <span aria-hidden="true">↓</span></a></div>${$('#picture').innerHTML}</div>`+topics.map((t,i)=>`<section${i === topics.length - 1 ? ' class="local-experiment"' : ''}><h2>${t}</h2>${lessons[n][i]}</section>`).join('')+`<footer>${n>1?'<a href="#'+(n-1)+'"><small>Previous</small>'+chapters[n-2][0]+'</a>':'<div></div>'}${n<13?'<a style="text-align:right" href="#'+(n+1)+'"><small>Next</small>'+chapters[n][0]+'</a>':''}</footer>`
if(n===2) setupPrefixDemo()
if(n===3) setupGettingStarted()
if(n===5) setupKeyBrowser()
if(n===7) setupResumeDemo()
if(n===9) setupTrafficLab()
if(n===10){ setupPreviewDemo(); setupLakeReport() }
if(n===11) setupCostWorksheet()
if(n===12) setupMigrationQuiz()
if(n===13) setupReference()
setupExperiment(n)
side.classList.remove('open')
if($('.active').getBoundingClientRect().bottom>innerHeight-60||$('.active').getBoundingClientRect().top<74)side.scrollTop=$('.active').offsetTop-60
const lakeAnchor = {'#10-9-rustfs':'#lake-rustfs', '#10-9-rustfs-write':'#lake-rustfs-write'}[location.hash]
const target=lakeAnchor ? $(lakeAnchor) : document.querySelectorAll('section')[j-1]
if(target)target.scrollIntoView();else scrollTo(0,0)
highlight()
}
function highlight(){
let k=0
document.querySelectorAll('section').forEach((el,i)=>{if(el.getBoundingClientRect().top<125)k=i})
if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)k=$('.sub').children.length-1
document.querySelectorAll('.sub a').forEach((a,i)=>a.classList.toggle('current',i===k))
}
window.onhashchange=render
window.onscroll=highlight
$('#menu').onclick=()=>side.classList.toggle('open')
$('main').onclick=()=>side.classList.remove('open')
$('#theme').onclick=()=>document.body.classList.toggle('dark')
function results(){
const query = input.value.trim().toLowerCase()
function matches(title, i, k) {
  return title.toLowerCase().includes(query) ||
    (i===9 && k===8 && 'slatedb preview index'.includes(query)) ||
    (i===9 && k===9 && 'hive partitioning csv analytics jdbc read_parquet'.includes(query)) ||
    (k===chapters[i].length-1 && query.split(/\s+/).every(word =>
      ('local rustfs experiment lab runnable java kotlin docker ' + chapters[i][0] + ' ' + title + ' ' +
       rustfsExperiments[i].question + ' ' + rustfsExperiments[i].steps).toLowerCase().includes(word))) ||
    (i===12 && k>0 && referenceIndex[k-1]?.includes(query))
}
const lakeWords = 'query parquet files with duckdb using rustfs locally local s3'
const includeLake = query && query.split(/\s+/).every(word => lakeWords.includes(word)) && /rustfs|duckdb|parquet/.test(query)
const writeWords = 'write writing direct directly parquet files to rustfs locally local s3 with duckdb copy csv partitioned'
const includeWrite = query && query.split(/\s+/).every(word => writeWords.includes(word)) && /rustfs|duckdb|parquet|writ|direct|copy/.test(query)
const writeResult = includeWrite ? '<a href="#10-9-rustfs-write"><small>10 · Application Design Patterns</small>Write Parquet directly to RustFS with DuckDB</a>' : ''
const localResult = includeLake ? '<a href="#10-9-rustfs"><small>10 · Application Design Patterns</small>Query Parquet on local RustFS with DuckDB</a>' : ''
$('#results').innerHTML=chapters.flatMap((c,i)=>c.map((t,k)=>matches(t,i,k)?`<a href="#${i+1}${k?'-'+k:''}"><small>${num(i+1)} · ${k?c[0]:'Chapter'}</small>${t}</a>`:'')).join('')+localResult+writeResult||'<p>No results found</p>'
}
input.oninput=results
$('form').onsubmit=e=>{if(!e.submitter||e.submitter!==document.activeElement){e.preventDefault();$('#results a')?.click()}}
$('#search').onclick=()=>{input.value='';results();modal.showModal();input.focus()}
document.onclick=e=>{const a=e.target.closest('a');if(a){modal.close();side.classList.remove('open');if(a.hash===location.hash)render()}}
document.onkeydown=e=>{if(e.key==='/'&&!modal.open&&e.target.tagName!=='INPUT'){e.preventDefault();$('#search').click()}if(e.key==='Escape')side.classList.remove('open')}
render()
