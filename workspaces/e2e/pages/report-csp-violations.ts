// tests/fixtures.ts fails the test on these messages
document.addEventListener("securitypolicyviolation", (event) => {
  const element = event.target instanceof Element ? event.target.cloneNode() : undefined;
  const target = element instanceof Element ? ` on ${element.outerHTML}` : "";
  console.error(`CSP violation: ${event.effectiveDirective} blocked "${event.sample}"${target}`);
});
