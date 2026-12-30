function setupResumeDemo() {
  const meter = document.querySelector('#upload-meter')
  const state = document.querySelector('#resume-state')
  const third = document.querySelector('#part-three')
  const fourth = document.querySelector('#part-four')
  const finish = document.querySelector('#finish-upload')
  const reset = document.querySelector('#upload-reset')
  function refresh() {
    const total = 16 + (third.disabled ? 8 : 0) + (fourth.disabled ? 2 : 0)
    meter.value = total
    finish.disabled = total !== 26
    third.textContent = third.disabled ? 'Saved' : 'Retry part 3'
    fourth.textContent = fourth.disabled ? 'Saved' : 'Send part 4'
    finish.textContent = 'Complete upload'
    state.textContent = total + ' of 26 MiB saved. ' + (total === 26
      ? 'All four parts are ready. Complete the upload to assemble the video.'
      : (26 - total) + ' MiB left to send.')
  }
  for (const button of [third, fourth]) {
    button.onclick = () => {
      button.disabled = true
      refresh()
      if (!third.disabled) third.focus()
      else if (!fourth.disabled) fourth.focus()
      else finish.focus()
    }
  }
  finish.onclick = () => {
    if (finish.disabled) return
    finish.disabled = true
    finish.textContent = 'Upload complete'
    state.textContent = '26 MiB assembled in order (1, 2, 3, 4). You sent 10 MiB after reconnecting and reused 16 MiB.'
    reset.focus()
  }
  reset.onclick = () => {
    third.disabled = fourth.disabled = false
    refresh()
    third.focus()
  }
  refresh()
}

const trafficFields = [
  ['requests', 'Image requests per second', 1000, 10000000],
  ['kilobytes', 'Image size (KB)', 30, 1000000],
  ['millis', 'Average read time (ms)', 100, 60000],
  ['hits', 'Cache hit rate (%)', 0, 100]
]
const trafficLab = `<div class="lab" id="traffic-lab">
<div class="lab-heading"><strong>Estimate storage traffic</strong><button class="lab-reset" type="button" id="traffic-reset">Reset</button></div>
<div class="traffic-fields">${trafficFields.map(([id,label,value,max]) =>
  `<label for="load-${id}">${label}<input type="number" id="load-${id}" inputmode="decimal" min="0" max="${max}" step="any" value="${value}" required></label>`).join('')}</div>
<output class="load-results" id="traffic-results" aria-live="polite"></output>
<p>Try a 90% hit rate. Assume each miss needs one full image from storage. These estimates exclude retries, revalidation and network overhead.</p></div>`

function trafficFor(rate, size, duration, percent) {
  const reads = rate * (100 - percent) / 100
  return [reads, reads * size * 8 / 1000, reads * duration / 1000]
}
function setupTrafficLab() {
  const output = document.querySelector('#traffic-results')
  const inputs = trafficFields.map(([id]) => document.querySelector('#load-' + id))
  const format = new Intl.NumberFormat('en-US', {maximumFractionDigits:2})
  const labels = ['Reads per second', 'Bandwidth (Mbps)', 'Average reads in flight']
  function recalculate() {
    const amounts = inputs.map(el => Number(el.value))
    const invalid = amounts.findIndex((v,i) => inputs[i].value === '' ||
      !Number.isFinite(v) || v < 0 || v > trafficFields[i][3])
    if (invalid !== -1) {
      const field = trafficFields[invalid]
      output.textContent = field[1] + ' must be between 0 and ' + format.format(field[3]) + '.'
      return
    }
    output.innerHTML = trafficFor(...amounts).map((v,i) =>
      `<span><strong>${v > 0 && v < 0.01 ? '&lt;0.01' : format.format(v)}</strong>${labels[i]}</span>`).join('')
  }
  for (const input of inputs) input.oninput = recalculate
  document.querySelector('#traffic-reset').onclick = () => {
    inputs.forEach((el,i) => { el.value = String(trafficFields[i][2]) })
    recalculate()
  }
  recalculate()
}
