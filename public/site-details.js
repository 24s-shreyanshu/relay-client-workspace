// Fill these in before you publish. Anything left empty stays hidden on the site.
const siteDetails = {
  madeBy: '', // Your name or company. Shown in the footer.
  email: '',  // Where people can write to you. Shown in the footer, on Privacy and on Terms.
  price: '',  // One or two sentences. Shown as the answer to “How much does it cost?”
};

(() => {
  const each = (selector, change) => document.querySelectorAll(selector).forEach(change);
  const { madeBy, email, price } = siteDetails;
  if (madeBy) each('[data-site-by]', item => { item.textContent = 'Made by ' + madeBy; item.hidden = false; });
  if (email) {
    each('[data-site-email]', item => { item.href = 'mailto:' + email; if ('showAddress' in item.dataset) item.textContent = email; item.hidden = false; });
    each('[data-site-email-row]', item => { item.hidden = false; });
  }
  if (price) { each('[data-site-price]', item => { item.textContent = price; }); each('[data-site-price-row]', item => { item.hidden = false; }); }
})();
