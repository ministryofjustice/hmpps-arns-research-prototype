// Keep section navigation local: the GOV.UK launchpad tabs own the URL fragment.
const tablist = document.querySelector('.launchpad-research__tabs')
if (tablist) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')]
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')))
  const select = index => {
    tabs.forEach((tab, i) => {
      const selected = i === index
      tab.tabIndex = selected ? 0 : -1
      tab.setAttribute('aria-selected', String(selected))
      panels[i].hidden = !selected
    })
  }

  tabs.forEach((tab, i) => {
    panels[i].setAttribute('role', 'tabpanel')
    panels[i].setAttribute('aria-labelledby', tab.id)
    panels[i].tabIndex = 0
    tab.addEventListener('click', () => select(i))
    tab.addEventListener('keydown', event => {
      let next
      switch (event.key) {
        case 'ArrowRight': next = (i + 1) % tabs.length; break
        case 'ArrowLeft': next = (i + tabs.length - 1) % tabs.length; break
        case 'Home': next = 0; break
        case 'End': next = tabs.length - 1; break
        default: return
      }
      event.preventDefault()
      select(next)
      tabs[next].focus()
    })
  })
  select(0)
  tablist.hidden = false
}
