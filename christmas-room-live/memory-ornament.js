(function () {
  const PHOTO_SOURCE = /^\/photos\/[a-f0-9]{16}\.(jpg|png|webp|gif)$/;
  const AUDIO_SOURCE = /^\/memory-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/;

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function createMemoryOrnament(settings = {}) {
    const section = makeElement("section", "memory-ornament");
    const trigger = makeElement("button", "memory-ornament-trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-label", "Open the memory ornament");

    const bauble = makeElement("span", "memory-ornament-bauble");
    bauble.setAttribute("aria-hidden", "true");
    bauble.append(makeElement("span", "memory-ornament-snowflake", "❄"));
    trigger.append(bauble, makeElement("span", "memory-ornament-caption", "Open a memory"));

    const dialog = makeElement("dialog", "memory-ornament-dialog");
    const keepsake = makeElement("div", "memory-ornament-keepsake");
    const close = makeElement("button", "memory-ornament-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close memory");
    close.autofocus = true;
    close.addEventListener("click", () => dialog.close());
    keepsake.append(close, makeElement("h2", "memory-ornament-title", "A memory to keep"));

    const photoIsSaved = Array.isArray(settings.photos) &&
      settings.photos.some(photo => photo && photo.src === settings.memoryPhotoSrc);
    if (photoIsSaved && PHOTO_SOURCE.test(settings.memoryPhotoSrc)) {
      const photo = document.createElement("img");
      photo.className = "memory-ornament-photo";
      photo.src = settings.memoryPhotoSrc;
      photo.alt = "A photo tucked inside the memory ornament";
      photo.addEventListener("error", () => photo.remove(), { once: true });
      keepsake.append(photo);
    }

    const note = typeof settings.memoryNote === "string" ? settings.memoryNote.trim() : "";
    keepsake.append(makeElement("p", "memory-ornament-note", note || "A little memory is waiting inside."));

    if (typeof settings.voiceMessageSrc === "string" && AUDIO_SOURCE.test(settings.voiceMessageSrc)) {
      const audio = document.createElement("audio");
      audio.className = "memory-ornament-audio";
      audio.controls = true;
      audio.preload = "none";
      audio.src = settings.voiceMessageSrc;
      audio.setAttribute("aria-label", "Voice message");
      keepsake.append(audio);
      dialog.addEventListener("close", () => audio.pause());
    }

    dialog.append(keepsake);
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
    trigger.addEventListener("click", () => dialog.showModal());
    section.append(trigger, dialog);
    return section;
  }

  window.createMemoryOrnament = createMemoryOrnament;
})();
