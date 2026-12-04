(() => {
  const imageSource = "/media/starbucks-gift-card.webp";

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function createGiftCardPreview(code) {
    if (typeof code !== "string" || !code.trim()) return null;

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

  function createGiftCard(code) {
    if (typeof code !== "string" || !code.trim()) return null;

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
    const scratchArea = makeElement("div", "gift-card-scratch-area");
    const characters = Array.from(code.trim());
    const charactersPerLine = Math.ceil(characters.length / 3);
    const codeLines = [];
    for (let index = 0; index < characters.length; index += charactersPerLine) {
      codeLines.push(characters.slice(index, index + charactersPerLine).join(""));
    }
    const codeOutput = makeElement("output", "gift-card-code", codeLines.join("\n"));
    codeOutput.setAttribute("aria-hidden", "true");
    const scratchCanvas = makeElement("canvas", "gift-card-scratch");
    scratchCanvas.setAttribute("role", "img");
    scratchCanvas.setAttribute("aria-label", "Gift-card code is underneath. Rub away all of the silver foil to read it.");
    scratchArea.append(codeOutput, scratchCanvas);
    back.append(scratchArea);
    back.append(makeElement("span", "gift-card-back-footnote", "A little holiday coffee break"));
    flipper.append(front, back);
    stage.append(flipper);

    const instruction = makeElement("p", "gift-card-instruction", "Drag the card sideways to turn it over.");
    const status = makeElement("p", "gift-card-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    dialog.append(closeButton, title, stage, instruction, status);
    section.append(openButton, dialog);

    const context = scratchCanvas.getContext("2d", { willReadFrequently: true });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scratchComplete = false;
    let scratching = false;
    let scratchChecks = 0;
    let lastScratchPoint = null;
    let foilReady = false;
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
      const bounds = scratchArea.getBoundingClientRect();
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

    function announceCodeReveal() {
      if (scratchComplete) return;
      scratchComplete = true;
      codeOutput.removeAttribute("aria-hidden");
      instruction.textContent = "The code is showing. Rub away any silver still covering it.";
      status.textContent = "Most of the scratch coating is cleared.";
      snowBurst();
    }

    function drawFoil() {
      const bounds = scratchCanvas.getBoundingClientRect();
      if (!context || !bounds.width || !bounds.height) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      scratchCanvas.width = Math.round(bounds.width * pixelRatio);
      scratchCanvas.height = Math.round(bounds.height * pixelRatio);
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
      foilReady = true;
    }

    function eraseAt(event) {
      if (!context || !foilReady) return;
      const bounds = scratchCanvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      context.globalCompositeOperation = "destination-out";
      context.globalAlpha = 1;
      context.fillStyle = "#000";
      context.strokeStyle = "#000";
      if (lastScratchPoint) {
        context.beginPath();
        context.moveTo(lastScratchPoint.x, lastScratchPoint.y);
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
      lastScratchPoint = { x, y };
      scratchChecks += 1;
      if (scratchChecks % 8 === 0) checkScratchProgress();
    }

    function checkScratchProgress() {
      if (!context || !foilReady || scratchComplete) return;
      const pixels = context.getImageData(0, 0, scratchCanvas.width, scratchCanvas.height).data;
      let erased = 0;
      let sampled = 0;
      const stride = 4 * 16;
      for (let index = 3; index < pixels.length; index += stride) {
        if (pixels[index] < 32) erased += 1;
        sampled += 1;
      }
      if (sampled && erased / sampled >= 0.98) announceCodeReveal();
    }

    function setFlipped(flipped) {
      stage.classList.toggle("is-flipped", flipped);
      front.setAttribute("aria-hidden", String(flipped));
      back.setAttribute("aria-hidden", String(!flipped));
      stage.setAttribute("aria-label", `Gift card, ${flipped ? "back" : "front"} side. Drag sideways or press an arrow key to turn it over.`);
      instruction.textContent = scratchComplete
        ? "The code is showing. Rub away any silver still covering it."
        : flipped
          ? "Rub away all of the silver foil to read the code underneath."
          : "Drag the card sideways to turn it over.";
      if (flipped && !foilReady) window.requestAnimationFrame(drawFoil);
    }

    stage.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !dialog.open || scratchArea.contains(event.target)) return;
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
      window.requestAnimationFrame(drawFoil);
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

    scratchCanvas.addEventListener("pointerdown", event => {
      if (!stage.classList.contains("is-flipped") || !foilReady) return;
      event.preventDefault();
      scratching = true;
      lastScratchPoint = null;
      scratchCanvas.setPointerCapture(event.pointerId);
      eraseAt(event);
    });
    scratchCanvas.addEventListener("pointermove", event => {
      if (scratching) eraseAt(event);
    });
    const endScratch = () => {
      if (!scratching) return;
      scratching = false;
      lastScratchPoint = null;
      checkScratchProgress();
    };
    scratchCanvas.addEventListener("pointerup", endScratch);
    scratchCanvas.addEventListener("pointercancel", endScratch);

    return section;
  }

  window.createGiftCard = createGiftCard;
  window.createGiftCardPreview = createGiftCardPreview;
})();
