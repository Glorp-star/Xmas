(() => {
  const imageSource = "/media/present-snapchat.webp";

  function makePresent(text, preview = false) {
    const section = document.createElement("section");
    section.className = preview ? "present-picture present-picture-preview" : "present-picture";

    const image = document.createElement("img");
    image.className = "present-picture-image";
    image.src = imageSource;
    image.alt = "Snapchat+ logo";
    image.loading = "lazy";
    section.append(image);

    if (typeof text === "string" && text.trim()) {
      const message = document.createElement("p");
      message.className = "present-picture-text";
      message.textContent = text.trim();
      section.append(message);
    }

    return section;
  }

  window.createPresent = text => makePresent(text);
  window.createPresentPreview = text => makePresent(text, true);
})();
