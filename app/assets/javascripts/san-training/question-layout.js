const setHeadingLevel = (heading, level) => {
  if (!(heading instanceof HTMLElement) || heading.localName === level) return heading
  const next = document.createElement(level)
  next.className = heading.className
  next.append(...heading.childNodes)
  heading.replaceWith(next)
  return next
}

export const setSectionHeadingLayout = (header, single) => {
  const title = setHeadingLevel(header?.querySelector('.san-content-header__row > :first-child'), single ? 'p' : 'h1')
  title?.classList.toggle('govuk-caption-l', single)
  title?.classList.toggle('govuk-heading-l', !single)
  header?.classList.toggle('san-content-header--caption', single)
  header?.classList.toggle('san-content-header--heading', !single)
}

export const setQuestionHeadingLayout = (block, single) => {
  const legend = block?.querySelector('.govuk-fieldset__legend')
  legend?.classList.toggle('govuk-fieldset__legend--l', single)
  legend?.classList.toggle('govuk-fieldset__legend--m', !single)
  setHeadingLevel(legend?.querySelector('.govuk-fieldset__heading'), single ? 'h1' : 'h2')
}
