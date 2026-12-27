// The question on the ranking pages answers itself as soon as a choice changes.
for (const form of document.querySelectorAll('form[data-auto]')) {
  form.classList.add('auto');
  form.addEventListener('change', () => form.requestSubmit());
}
for (const form of document.querySelectorAll('form[data-confirm]')) {
  form.addEventListener('submit', (e) => { if (!confirm(form.dataset.confirm)) e.preventDefault(); });
}
// Stop double posting while photos upload.
for (const form of document.querySelectorAll('form[enctype]')) {
  form.addEventListener('submit', () => {
    const button = form.querySelector('button');
    button.disabled = true;
    button.textContent = form.dataset.busy;
  });
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
