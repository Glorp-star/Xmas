(() => {
  const imageSource = "/media/starbucks-gift-card.webp";

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function cleanSecret(value) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, "") : "";
  }

  function formatCardNumber(value) {
    const number = cleanSecret(value);
    return /^\d+$/.test(number) ? number.replace(/(\d{4})(?=\d)/g, "$1 ") : number;
  }

  function createGiftCardPreview(code, pin) {
    if (!cleanSecret(code) && !cleanSecret(pin)) return null;

    const section = makeElement("section", "gift-present gift-present-preview");
    section.append(makeElement("h3", "gift-present-title", "A little treat for you"));
    section.append(makeElement("p", "gift-present-note", "A Starbucks gift is waiting."));

    const card = makeElement("div", "gift-card-teaser");
    const image = makeElement("img", "gift-card-teaser-image");
    image.src = imageSource;
    image.alt = "Starbucks $25 gift card";
    card.append(image, makeElement("span", "gift-card-teaser-caption", "Open your gift card"));
    section.append(card);
    return section;
  }

  function createGiftCard(code, pin) {
    const secrets = [
      { id: "number", label: "Card number", value: formatCardNumber(code) },
      { id: "pin", label: "PIN", value: cleanSecret(pin) }
    ].filter(secret => secret.value);
    if (!secrets.length) return null;

    const section = makeElement("section", "gift-present");
    section.append(makeElement("h3", "gift-present-title", "A little treat for you"));
    section.append(makeElement("p", "gift-present-note", "There’s one more little surprise."));

    const openButton = makeElement("button", "gift-card-teaser");
    openButton.type = "button";
    openButton.setAttribute("aria-label", "Open your Starbucks gift card");
    const teaserImage = makeElement("img", "gift-card-teaser-image");
    teaserImage.src = imageSource;
    teaserImage.alt = "Starbucks $25 gift card";
    openButton.append(teaserImage, makeElement("span", "gift-card-teaser-caption", "Open your gift card"));

    const dialog = makeElement("dialog", "gift-card-dialog");
    dialog.setAttribute("aria-labelledby", "gift-card-dialog-title");
    const closeButton = makeElement("button", "gift-card-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close gift card");
    const title = makeElement("h2", "gift-card-dialog-title", "A Starbucks gift for you");

    const stage = makeElement("div", "gift-card-stage");
    stage.setAttribute("role", "group");
    stage.setAttribute("tabindex", "0");
    stage.setAttribute("aria-label", "Gift card, front side. Drag sideways or press an arrow key to turn it over.");
    stage.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight");
    const flipper = makeElement("div", "gift-card-flipper");
    const front = makeElement("div", "gift-card-face gift-card-front");
    front.setAttribute("aria-hidden", "false");
    const frontImage = makeElement("img");
    frontImage.src = imageSource;
    frontImage.alt = "Starbucks $25 gift card";
    front.append(frontImage);

    const back = makeElement("div", "gift-card-face gift-card-back");
    back.setAttribute("aria-hidden", "true");
    back.append(makeElement("span", "gift-card-back-brand", "STARBUCKS"));
    back.append(makeElement("span", "gift-card-back-message", "A warm little treat"));
    const scratchFieldsContainer = makeElement("div", "gift-card-scratch-fields");
    const scratchFields = secrets.map(secret => {
      const field = makeElement("div", `gift-card-secret gift-card-secret-${secret.id}`);
      field.append(makeElement("span", "gift-card-secret-label", secret.label));
      const area = makeElement("div", "gift-card-scratch-area");
      const output = makeElement("output", `gift-card-code gift-card-code-${secret.id}`, secret.value);
      output.setAttribute("aria-hidden", "true");
      const canvas = makeElement("canvas", "gift-card-scratch");
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `${secret.label} is underneath. Rub away the silver foil to read it.`);
      area.append(output, canvas);
      field.append(area);
      scratchFieldsContainer.append(field);
      return {
        label: secret.label,
        area,
        output,
        canvas,
        context: canvas.getContext("2d", { willReadFrequently: true }),
        complete: false,
        scratching: false,
        scratchChecks: 0,
        lastScratchPoint: null,
        foilReady: false
      };
    });
    back.append(scratchFieldsContainer);
    back.append(makeElement("span", "gift-card-back-footnote", "A little holiday coffee break"));
    flipper.append(front, back);
    stage.append(flipper);

    const instruction = makeElement("p", "gift-card-instruction", "Drag the card sideways to turn it over.");
    const status = makeElement("p", "gift-card-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    dialog.append(closeButton, title, stage, instruction, status);
    section.append(openButton, dialog);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scratchComplete = false;
    let openingAnimation = null;
    let closing = false;
    let turnPointerId = null;
    let turnStartX = 0;
    let turnStartAngle = 0;
    let turnStartFlipped = false;
    let turnWidth = 0;
    let turnDistance = 0;

    function animateCard(element, from, to, reverse = false) {
      if (reducedMotion.matches || typeof element.animate !== "function" || !from.width || !from.height || !to.width || !to.height) return null;
      const startTransform = reverse
        ? "translate(0, 0) scale(1, 1)"
        : `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
      const endTransform = reverse
        ? `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`
        : "translate(0, 0) scale(1, 1)";
      return element.animate([
        { transformOrigin: "top left", transform: startTransform },
        { transformOrigin: "top left", transform: endTransform }
      ], { duration: 380, easing: "cubic-bezier(.2, .8, .2, 1)", fill: "both" });
    }

    function snowBurst() {
      if (reducedMotion.matches) return;
      const bounds = scratchFieldsContainer.getBoundingClientRect();
      const burst = makeElement("div", "gift-card-snow-burst");
      burst.setAttribute("aria-hidden", "true");
      for (let index = 0; index < 32; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 28 + Math.random() * 90;
        const flake = makeElement("span", "gift-card-snowflake", "❄");
        flake.style.left = `${bounds.left + bounds.width / 2}px`;
        flake.style.top = `${bounds.top + bounds.height / 2}px`;
        flake.style.setProperty("--snow-x", `${Math.cos(angle) * distance}px`);
        flake.style.setProperty("--snow-y", `${Math.sin(angle) * distance - 10}px`);
        flake.style.setProperty("--snow-delay", `${Math.random() * 100}ms`);
        burst.append(flake);
      }
      dialog.append(burst);
      window.setTimeout(() => burst.remove(), 1500);
    }

    async function closeDialog() {
      if (!dialog.open || closing) return;
      closing = true;
      openingAnimation?.cancel();
      openingAnimation = null;
      const animation = animateCard(stage, stage.getBoundingClientRect(), teaserImage.getBoundingClientRect(), true);
      if (animation) {
        try {
          await animation.finished;
        } catch {
          // The animation may be cancelled if the page is dismissed.
        }
        animation.cancel();
      }
      if (dialog.open) dialog.close();
      closing = false;
    }

    function revealedMessage() {
      const details = scratchFields.map(secret => secret.label.toLowerCase()).join(" and ");
      return `The ${details} ${scratchFields.length === 1 ? "is" : "are"} showing. Enjoy your treat.`;
    }

    function announceCodeReveal(field) {
      if (!field || field.complete) return;
      field.complete = true;
      field.output.removeAttribute("aria-hidden");
      const unrevealed = scratchFields.filter(secret => !secret.complete);
      if (unrevealed.length) {
        instruction.textContent = `${field.label} revealed. Scratch the ${unrevealed.map(secret => secret.label.toLowerCase()).join(" and ")} to reveal it.`;
        status.textContent = `${field.label} revealed.`;
        return;
      }
      scratchComplete = true;
      const revealed = scratchFields.map(secret => secret.label.toLowerCase()).join(" and ");
      instruction.textContent = revealedMessage();
      status.textContent = `${revealed} revealed.`;
      snowBurst();
    }

    function drawFoil(field) {
      const bounds = field.canvas.getBoundingClientRect();
      const context = field.context;
      if (!context || !bounds.width || !bounds.height || field.complete) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      field.canvas.width = Math.round(bounds.width * pixelRatio);
      field.canvas.height = Math.round(bounds.height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      const gradient = context.createLinearGradient(0, 0, bounds.width, bounds.height);
      gradient.addColorStop(0, "#f5f6f3");
      gradient.addColorStop(0.28, "#aeb6b2");
      gradient.addColorStop(0.55, "#e8ebe7");
      gradient.addColorStop(1, "#a4ada8");
      context.globalCompositeOperation = "source-over";
      context.fillStyle = gradient;
      context.fillRect(0, 0, bounds.width, bounds.height);
      context.strokeStyle = "rgba(255,255,255,.38)";
      context.lineWidth = 0.7;
      for (let x = -bounds.height; x < bounds.width; x += 9) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x + bounds.height, bounds.height);
        context.stroke();
      }
      for (let index = 0; index < 110; index += 1) {
        const x = (index * 67 % 997) / 997 * bounds.width;
        const y = (index * 137 % 991) / 991 * bounds.height;
        context.fillStyle = index % 2 ? "rgba(255,255,255,.34)" : "rgba(72,82,76,.12)";
        context.fillRect(x, y, 1, 1);
      }
      context.fillStyle = "#34483e";
      context.font = "600 12px Trebuchet MS, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("RUB TO REVEAL", bounds.width / 2, bounds.height / 2);
      field.foilReady = true;
    }

    function eraseAt(field, event) {
      const context = field.context;
      if (!context || !field.foilReady || field.complete) return;
      const bounds = field.canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      context.globalCompositeOperation = "destination-out";
      context.globalAlpha = 1;
      context.fillStyle = "#000";
      context.strokeStyle = "#000";
      if (field.lastScratchPoint) {
        context.beginPath();
        context.moveTo(field.lastScratchPoint.x, field.lastScratchPoint.y);
        context.lineTo(x, y);
        context.lineWidth = 16;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.stroke();
      } else {
        context.beginPath();
        context.arc(x, y, 7, 0, Math.PI * 2);
        context.fill();
      }
      field.lastScratchPoint = { x, y };
      field.scratchChecks += 1;
      if (field.scratchChecks % 8 === 0) checkScratchProgress(field);
    }

    function checkScratchProgress(field) {
      const context = field.context;
      if (!context || !field.foilReady || field.complete) return;
      const pixels = context.getImageData(0, 0, field.canvas.width, field.canvas.height).data;
      let erased = 0;
      let sampled = 0;
      const stride = 4 * 16;
      for (let index = 3; index < pixels.length; index += stride) {
        if (pixels[index] < 32) erased += 1;
        sampled += 1;
      }
      if (sampled && erased / sampled >= 0.98) announceCodeReveal(field);
    }

    function setFlipped(flipped) {
      stage.classList.toggle("is-flipped", flipped);
      front.setAttribute("aria-hidden", String(flipped));
      back.setAttribute("aria-hidden", String(!flipped));
      stage.setAttribute("aria-label", `Gift card, ${flipped ? "back" : "front"} side. Drag sideways or press an arrow key to turn it over.`);
      const unrevealed = scratchFields.filter(secret => !secret.complete);
      instruction.textContent = scratchComplete
        ? revealedMessage()
        : flipped
          ? unrevealed.length
            ? `Rub away the silver foil to reveal the ${unrevealed.map(secret => secret.label.toLowerCase()).join(" and ")}.`
            : "Your gift-card details are showing."
          : "Drag the card sideways to turn it over.";
      if (flipped) {
        window.requestAnimationFrame(() => scratchFields.forEach(field => {
          if (!field.foilReady) drawFoil(field);
        }));
      }
    }

    stage.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !dialog.open || scratchFieldsContainer.contains(event.target)) return;
      turnPointerId = event.pointerId;
      turnStartX = event.clientX;
      turnStartFlipped = stage.classList.contains("is-flipped");
      turnStartAngle = turnStartFlipped ? 180 : 0;
      turnWidth = stage.getBoundingClientRect().width;
      turnDistance = 0;
      stage.classList.add("is-turning");
      stage.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    stage.addEventListener("pointermove", event => {
      if (event.pointerId !== turnPointerId || !turnWidth) return;
      turnDistance = event.clientX - turnStartX;
      flipper.style.transform = `rotateY(${turnStartAngle + turnDistance / turnWidth * 180}deg)`;
    });

    function finishTurn(event, cancelled = false) {
      if (event.pointerId !== turnPointerId) return;
      const shouldFlip = !cancelled && Math.abs(turnDistance) >= turnWidth * 0.4;
      stage.classList.remove("is-turning");
      flipper.style.removeProperty("transform");
      turnPointerId = null;
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      setFlipped(shouldFlip ? !turnStartFlipped : turnStartFlipped);
    }

    stage.addEventListener("pointerup", finishTurn);
    stage.addEventListener("pointercancel", event => finishTurn(event, true));
    stage.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      setFlipped(!stage.classList.contains("is-flipped"));
    });

    openButton.addEventListener("click", () => {
      if (dialog.open || closing) return;
      setFlipped(false);
      const start = teaserImage.getBoundingClientRect();
      dialog.showModal();
      window.requestAnimationFrame(() => scratchFields.forEach(drawFoil));
      window.requestAnimationFrame(() => {
        if (!dialog.open || closing) return;
        const animation = animateCard(stage, start, stage.getBoundingClientRect());
        if (!animation) return;
        openingAnimation = animation;
        animation.finished.then(() => {
          if (openingAnimation === animation) {
            animation.cancel();
            openingAnimation = null;
          }
        }, () => {});
      });
      closeButton.focus({ preventScroll: true });
    });
    closeButton.addEventListener("click", closeDialog);
    dialog.addEventListener("click", event => {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      closeDialog();
    });
    dialog.addEventListener("close", () => setFlipped(false));

    for (const field of scratchFields) {
      field.canvas.addEventListener("pointerdown", event => {
        if (!stage.classList.contains("is-flipped") || !field.foilReady || field.complete) return;
        event.preventDefault();
        field.scratching = true;
        field.lastScratchPoint = null;
        field.canvas.setPointerCapture(event.pointerId);
        eraseAt(field, event);
      });
      field.canvas.addEventListener("pointermove", event => {
        if (field.scratching) eraseAt(field, event);
      });
      const endScratch = () => {
        if (!field.scratching) return;
        field.scratching = false;
        field.lastScratchPoint = null;
        checkScratchProgress(field);
      };
      field.canvas.addEventListener("pointerup", endScratch);
      field.canvas.addEventListener("pointercancel", endScratch);
    }

    return section;
  }

  window.createGiftCard = createGiftCard;
  window.createGiftCardPreview = createGiftCardPreview;
})();
