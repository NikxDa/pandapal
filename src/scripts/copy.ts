async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value);
  }

  // Safari can omit the Clipboard API on local HTTP. Copy during the tap.
  const previousFocus = document.activeElement;
  const field = document.createElement("textarea");
  field.value = value;
  field.readOnly = true;
  field.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0;font-size:16px";
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, value.length);
    if (!document.execCommand("copy")) throw new Error("Copy unavailable");
  } finally {
    field.remove();
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  }
}

function enableCopyButtons() {
  document
    .querySelectorAll<HTMLButtonElement>("[data-copy][hidden]")
    .forEach((button) => {
      const copyLabel = button.querySelector("[aria-live]") ?? button;
      const initialLabel = copyLabel.textContent;
      let resetTimer: number | undefined;
      button.hidden = false;
      button.onclick = async () => {
        try {
          await copyText(button.dataset.copy!);
          button.dataset.feedback = "success";
          copyLabel.textContent = "Kopiert";
        } catch {
          button.dataset.feedback = "error";
          copyLabel.textContent = "Bitte markieren";
        }
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          button.removeAttribute("data-feedback");
          copyLabel.textContent = initialLabel;
        }, 1800);
      };
    });
}

enableCopyButtons();
document.addEventListener("astro:page-load", enableCopyButtons);
