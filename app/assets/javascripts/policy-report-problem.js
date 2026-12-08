const copyReport = document.getElementById('policy-copy-report')
const copyReportStatus = document.getElementById('policy-copy-report-status')

copyReport.hidden = false
copyReport.addEventListener('click', async () => {
  copyReportStatus.textContent = ''
  try {
    await navigator.clipboard.writeText(document.getElementById('policy-report-details').textContent)
    copyReportStatus.textContent = 'Request details copied.'
  } catch (error) {
    console.error('Report a problem: could not copy request details.', error)
    copyReportStatus.textContent = 'Could not copy the request details. Select and copy them manually.'
  }
})
